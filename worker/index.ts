import {
  type Env,
  handleCallback,
  handleLogin,
  handleLogout,
  handleMe,
  isSameOrigin,
  jsonResponse,
  resolveValidSession,
} from './auth'
import { SheetsApiError, pullYear, pushBatchAndPull, type SyncRecord } from './sheets'

export type { Env }

function parseYearParam(raw: string | null): number {
  const n = Number(raw)
  if (Number.isInteger(n) && n >= 1970 && n <= 2999) {
    return n
  }
  return new Date().getFullYear()
}

function handleSheetsError(err: unknown, extraHeaders?: Headers): Response {
  const headers = extraHeaders ? new Headers(extraHeaders) : new Headers()
  if (err instanceof SheetsApiError) {
    return jsonResponse({ error: err.code, message: err.message }, err.status, headers)
  }
  return jsonResponse(
    { error: 'network', message: '同期中に一時的なエラーが発生しました。' },
    502,
    headers,
  )
}

async function handleSyncPull(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const year = parseYearParam(url.searchParams.get('year'))

  const sessionRes = await resolveValidSession(request, env)
  if (!sessionRes.ok) {
    const headers = new Headers()
    if (sessionRes.clearCookie) headers.append('Set-Cookie', sessionRes.clearCookie)
    const status = sessionRes.reason === 'unconfigured' ? 503 : sessionRes.reason === 'refresh_failed' ? 502 : 401
    return jsonResponse({ error: sessionRes.reason }, status, headers)
  }

  const headers = new Headers()
  if (sessionRes.setCookie) {
    headers.append('Set-Cookie', sessionRes.setCookie)
  }

  try {
    const data = await pullYear(sessionRes.session.accessToken, year)
    return jsonResponse(data, 200, headers)
  } catch (err) {
    return handleSheetsError(err, headers)
  }
}

async function handleSyncPush(request: Request, env: Env): Promise<Response> {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: 'forbidden_origin' }, 403)
  }

  const sessionRes = await resolveValidSession(request, env)
  if (!sessionRes.ok) {
    const headers = new Headers()
    if (sessionRes.clearCookie) headers.append('Set-Cookie', sessionRes.clearCookie)
    const status = sessionRes.reason === 'unconfigured' ? 503 : sessionRes.reason === 'refresh_failed' ? 502 : 401
    return jsonResponse({ error: sessionRes.reason }, status, headers)
  }

  const headers = new Headers()
  if (sessionRes.setCookie) {
    headers.append('Set-Cookie', sessionRes.setCookie)
  }

  let body: { year?: number; changes?: SyncRecord[] }
  try {
    body = (await request.json()) as { year?: number; changes?: SyncRecord[] }
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400, headers)
  }

  const year = parseYearParam(body.year !== undefined ? String(body.year) : null)
  const changes = Array.isArray(body.changes) ? body.changes : []

  try {
    const data = await pushBatchAndPull(sessionRes.session.accessToken, year, changes)
    return jsonResponse(data, 200, headers)
  } catch (err) {
    return handleSheetsError(err, headers)
  }
}

export default {
  async fetch(request, env, _ctx): Promise<Response> {
    const { pathname } = new URL(request.url)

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
      return handleLogout(request, env)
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
    return env.ASSETS.fetch(request)
  },
} satisfies ExportedHandler<Env>
