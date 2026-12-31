import { validateSyncRecord, type SyncRecord } from '../shared/sync'
import {
  type Env,
  handleCallback,
  handleLogin,
  handleLogout,
  handleMe,
  isSameOriginApiGet,
  isSameOriginMutation,
  isSecureRequest,
  jsonResponse,
  resolveValidSession,
} from './auth'
import { SheetsApiError, pullYear, pushBatchAndPull } from './sheets'

export type { Env }

const MAX_CHANGES_PER_PUSH = 500
const MAX_PUSH_BODY_BYTES = 1024 * 1024 // 1 MiB
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https://*.googleusercontent.com https://www.google-analytics.com https://*.googletagmanager.com; connect-src 'self' https://cloudflareinsights.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'none'; frame-ancestors 'none'"

const textDecoder = new TextDecoder()

export function withSecurityHeaders(request: Request, response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()')
  headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY)
  if (isSecureRequest(request)) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  if (new URL(request.url).hostname === 'dev.logpia.hidapia.com') {
    headers.set('X-Robots-Tag', 'noindex, nofollow')
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

function getCurrentJstYear(): number {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear()
}

function parseYearParam(raw: string | null): number {
  const n = Number(raw)
  if (Number.isInteger(n) && n >= 1970 && n <= 2999) {
    return n
  }
  return getCurrentJstYear()
}

function handleSheetsError(err: unknown, extraHeaders?: Headers): Response {
  const headers = extraHeaders ? new Headers(extraHeaders) : new Headers()
  if (err instanceof SheetsApiError) {
    return jsonResponse(
      {
        error: err.code,
        message: err.message,
        ...(err.details ?? {}),
      },
      err.status,
      headers,
    )
  }
  return jsonResponse(
    { error: 'network', message: '同期中に一時的なエラーが発生しました。' },
    502,
    headers,
  )
}

function appendCookies(headers: Headers, cookies?: string[]): void {
  for (const cookie of cookies ?? []) {
    headers.append('Set-Cookie', cookie)
  }
}

async function withAutoRefreshRetry<T>(
  request: Request,
  env: Env,
  action: (accessToken: string) => Promise<T>,
): Promise<Response> {
  const sessionRes = await resolveValidSession(request, env, false)
  if (!sessionRes.ok) {
    const headers = new Headers()
    appendCookies(headers, sessionRes.clearCookies)
    const status =
      sessionRes.reason === 'unconfigured' ? 503 : sessionRes.reason === 'refresh_failed' ? 502 : 401
    return jsonResponse({ error: sessionRes.reason }, status, headers)
  }

  const headers = new Headers()
  appendCookies(headers, sessionRes.setCookies)

  try {
    const data = await action(sessionRes.session.accessToken)
    return jsonResponse(data, 200, headers)
  } catch (err) {
    const alreadyRefreshed = Boolean(sessionRes.setCookies?.length)
    if (err instanceof SheetsApiError && err.code === 'auth_expired' && !alreadyRefreshed) {
      const refreshed = await resolveValidSession(request, env, true)
      if (!refreshed.ok) {
        const failHeaders = new Headers()
        appendCookies(failHeaders, refreshed.clearCookies)
        const status =
          refreshed.reason === 'unconfigured'
            ? 503
            : refreshed.reason === 'refresh_failed'
              ? 502
              : 401
        return jsonResponse({ error: refreshed.reason }, status, failHeaders)
      }

      const retryHeaders = new Headers()
      appendCookies(retryHeaders, refreshed.setCookies)
      try {
        const retryData = await action(refreshed.session.accessToken)
        return jsonResponse(retryData, 200, retryHeaders)
      } catch (retryErr) {
        return handleSheetsError(retryErr, retryHeaders)
      }
    }

    return handleSheetsError(err, headers)
  }
}

async function handleSyncPull(request: Request, env: Env): Promise<Response> {
  if (!isSameOriginApiGet(request)) {
    return jsonResponse({ error: 'forbidden_origin' }, 403)
  }

  const url = new URL(request.url)
  const year = parseYearParam(url.searchParams.get('year'))
  const rawInclude = url.searchParams.get('includePrevYearTodos')
  const includePrevYearTodos = rawInclude === '1' || rawInclude === 'true'
  return withAutoRefreshRetry(request, env, (accessToken) =>
    pullYear(accessToken, year, { includePrevYearTodos }),
  )
}

async function handleSyncPush(request: Request, env: Env): Promise<Response> {
  const contentType = request.headers.get('Content-Type') ?? ''
  if (!contentType.toLowerCase().includes('application/json')) {
    return jsonResponse({ error: 'unsupported_media_type' }, 415)
  }

  const contentLengthRaw = request.headers.get('Content-Length')
  if (contentLengthRaw !== null) {
    const contentLength = Number(contentLengthRaw)
    if (Number.isFinite(contentLength) && contentLength > MAX_PUSH_BODY_BYTES) {
      return jsonResponse(
        { error: 'payload_too_large', message: '送信データサイズが上限（1MB）を超えています。' },
        413,
      )
    }
  }

  let rawBytes: ArrayBuffer
  try {
    rawBytes = await request.arrayBuffer()
  } catch {
    return jsonResponse({ error: 'invalid_body' }, 400)
  }
  if (rawBytes.byteLength > MAX_PUSH_BODY_BYTES) {
    return jsonResponse(
      { error: 'payload_too_large', message: '送信データサイズが上限（1MB）を超えています。' },
      413,
    )
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(textDecoder.decode(rawBytes))
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400)
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return jsonResponse({ error: 'invalid_payload' }, 400)
  }

  const body = parsed as {
    year?: unknown
    changes?: unknown
    includePrevYearTodos?: unknown
    lang?: unknown
  }
  if (!Array.isArray(body.changes) || body.changes.length > MAX_CHANGES_PER_PUSH) {
    return jsonResponse({ error: 'invalid_payload' }, 400)
  }

  const validatedChanges: SyncRecord[] = []
  for (const item of body.changes) {
    const validated = validateSyncRecord(item)
    if (!validated) {
      return jsonResponse({ error: 'invalid_record' }, 400)
    }
    validatedChanges.push(validated)
  }

  const year = parseYearParam(body.year !== undefined ? String(body.year) : null)
  const includePrevYearTodos = body.includePrevYearTodos === true
  const lang = body.lang === 'en' ? 'en' : 'ja'
  return withAutoRefreshRetry(request, env, (accessToken) =>
    pushBatchAndPull(accessToken, year, validatedChanges, { includePrevYearTodos, lang }),
  )
}

async function handleRequest(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const { pathname } = new URL(request.url)

  // Centralized CSRF origin validation for all mutating API routes
  if (
    (pathname === '/api' || pathname.startsWith('/api/')) &&
    MUTATING_METHODS.has(request.method) &&
    !isSameOriginMutation(request)
  ) {
    return jsonResponse({ error: 'forbidden_origin' }, 403)
  }

  // OAuth endpoints
  if (pathname === '/api/auth/login') {
    if (request.method !== 'GET') {
      return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET' })
    }
    return handleLogin(request, env)
  }

  if (pathname === '/api/auth/callback') {
    if (request.method !== 'GET') {
      return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET' })
    }
    return handleCallback(request, env)
  }

  if (pathname === '/api/auth/me') {
    if (request.method !== 'GET') {
      return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET' })
    }
    return handleMe(request, env)
  }

  if (pathname === '/api/auth/logout') {
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'POST' })
    }
    return handleLogout(request, env, ctx)
  }

  // Google Sheets sync endpoints
  if (pathname === '/api/sync/pull') {
    if (request.method !== 'GET') {
      return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET' })
    }
    return handleSyncPull(request, env)
  }

  if (pathname === '/api/sync/push') {
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'POST' })
    }
    return handleSyncPush(request, env)
  }

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return jsonResponse({ error: 'not_found' }, 404)
  }

  // Static Assets SPA fallback (/, /app, /privacy, /terms, etc.)
  const assetResponse = await env.ASSETS.fetch(request)
  const contentType = (assetResponse.headers.get('Content-Type') ?? '').toLowerCase()
  const isStaticFilePath =
    pathname.startsWith('/assets/') ||
    /\.(?:js|mjs|css|map|png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|otf|json|txt|xml)$/i.test(
      pathname,
    )

  if (isStaticFilePath && contentType.includes('text/html')) {
    return new Response('Not Found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  }

  if (pathname === '/sw.js' || contentType.includes('text/html')) {
    const headers = new Headers(assetResponse.headers)
    headers.set('Cache-Control', 'no-cache')
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    })
  }

  return assetResponse
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const response = await handleRequest(request, env, ctx)
    return withSecurityHeaders(request, response)
  },
} satisfies ExportedHandler<Env>
