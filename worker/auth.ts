export interface Env {
  ASSETS: Fetcher
  GOOGLE_CLIENT_ID: string
  GOOGLE_CLIENT_SECRET: string
  COOKIE_SECRET: string
}

export interface SessionPayload {
  accessToken: string
  accessTokenExpiresAt: number
  refreshToken: string
  email: string
  name?: string
  picture?: string
}

interface OAuthStatePayload {
  state: string
  codeVerifier: string
  createdAt: number
}

interface GoogleTokenResponse {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

interface GoogleUserInfo {
  email?: string
  name?: string
  picture?: string
}

export const SESSION_COOKIE_NAME = 'logpia_session'
export const SESSION_HINT_COOKIE_NAME = 'logpia_auth_hint'
export const OAUTH_STATE_COOKIE_NAME = 'logpia_oauth_state'
export const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'openid',
  'email',
  'profile',
].join(' ')

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 180 // 180 days (>= 30 days for PWA persistence)
const STATE_MAX_AGE_MS = 10 * 60 * 1000 // 10 minutes
const TOKEN_REFRESH_BUFFER_MS = 60 * 1000 // Refresh 60s before expiry
const MAX_SESSION_COOKIE_BYTES = 3800 // Safe margin under 4096B browser cookie limit
export const MIN_COOKIE_SECRET_LENGTH = 32

export function isValidCookieSecret(secret: string | undefined): secret is string {
  return typeof secret === 'string' && secret.trim().length >= MIN_COOKIE_SECRET_LENGTH
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(secret))
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

export async function encryptJson<T>(secret: string, payload: T): Promise<string> {
  if (!isValidCookieSecret(secret)) {
    throw new Error(`COOKIE_SECRET must be at least ${MIN_COOKIE_SECRET_LENGTH} characters`)
  }
  const key = await deriveAesKey(secret)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plaintext = textEncoder.encode(JSON.stringify(payload))
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext),
  )
  return `${toBase64Url(iv)}.${toBase64Url(ciphertext)}`
}

export async function decryptJson<T>(secret: string, token: string): Promise<T | null> {
  if (!isValidCookieSecret(secret)) {
    return null
  }
  try {
    const parts = token.split('.')
    if (parts.length !== 2) return null
    const iv = fromBase64Url(parts[0])
    const ciphertext = fromBase64Url(parts[1])
    if (iv.length !== 12 || ciphertext.length === 0) return null
    const key = await deriveAesKey(secret)
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
    return JSON.parse(textDecoder.decode(decrypted)) as T
  } catch {
    return null
  }
}

function generateRandomToken(byteLength = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength))
  return toBase64Url(bytes)
}

async function createPkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(verifier))
  return toBase64Url(new Uint8Array(digest))
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const cookies: Record<string, string> = {}
  if (!cookieHeader) return cookies
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const val = part.slice(idx + 1).trim()
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val)
      } catch {
        cookies[key] = val
      }
    }
  }
  return cookies
}

export function isSecureRequest(request: Request): boolean {
  const url = new URL(request.url)
  if (url.protocol === 'https:') return true
  return url.hostname !== 'localhost' && url.hostname !== '127.0.0.1'
}

export function serializeCookie(
  name: string,
  value: string,
  options: {
    maxAge: number
    secure: boolean
    path?: string
    sameSite?: 'Lax' | 'Strict' | 'None'
    httpOnly?: boolean
  },
): string {
  const segments = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path ?? '/'}`,
    `Max-Age=${options.maxAge}`,
  ]
  if (options.httpOnly !== false) {
    segments.push('HttpOnly')
  }
  segments.push(`SameSite=${options.sameSite ?? 'Lax'}`)
  if (options.secure) {
    segments.push('Secure')
  }
  return segments.join('; ')
}

export function serializeHintCookie(value: string, maxAge: number, secure: boolean): string {
  return serializeCookie(SESSION_HINT_COOKIE_NAME, value, {
    maxAge,
    secure,
    httpOnly: false,
  })
}

export async function serializeSessionCookie(
  secret: string,
  session: SessionPayload,
  secure: boolean,
): Promise<string> {
  const fullCookie = serializeCookie(SESSION_COOKIE_NAME, await encryptJson(secret, session), {
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure,
  })
  if (textEncoder.encode(fullCookie).length <= MAX_SESSION_COOKIE_BYTES) {
    return fullCookie
  }

  const withoutPicture: SessionPayload = {
    accessToken: session.accessToken,
    accessTokenExpiresAt: session.accessTokenExpiresAt,
    refreshToken: session.refreshToken,
    email: session.email,
    name: session.name,
  }
  const mediumCookie = serializeCookie(
    SESSION_COOKIE_NAME,
    await encryptJson(secret, withoutPicture),
    { maxAge: SESSION_MAX_AGE_SECONDS, secure },
  )
  if (textEncoder.encode(mediumCookie).length <= MAX_SESSION_COOKIE_BYTES) {
    return mediumCookie
  }

  const minimalSession: SessionPayload = {
    accessToken: session.accessToken,
    accessTokenExpiresAt: session.accessTokenExpiresAt,
    refreshToken: session.refreshToken,
    email: session.email,
  }
  return serializeCookie(SESSION_COOKIE_NAME, await encryptJson(secret, minimalSession), {
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure,
  })
}

export function clearCookieHeader(name: string, secure: boolean, httpOnly = true): string {
  return serializeCookie(name, '', { maxAge: 0, secure, httpOnly })
}

function clearSessionCookieHeaders(secure: boolean): string[] {
  return [
    clearCookieHeader(SESSION_COOKIE_NAME, secure, true),
    clearCookieHeader(SESSION_HINT_COOKIE_NAME, secure, false),
  ]
}

async function buildSessionSetCookies(
  secret: string,
  session: SessionPayload,
  secure: boolean,
): Promise<string[]> {
  return [
    await serializeSessionCookie(secret, session, secure),
    serializeHintCookie('1', SESSION_MAX_AGE_SECONDS, secure),
  ]
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

/**
 * Fail-closed same-origin check for state-changing endpoints (POST/PUT/PATCH/DELETE).
 * Checks Sec-Fetch-Site when present, and requires Origin or Referer to match the request origin.
 */
export function isSameOriginMutation(request: Request): boolean {
  const expectedOrigin = new URL(request.url).origin
  const secFetchSite = request.headers.get('Sec-Fetch-Site')
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return false
  }

  const origin = request.headers.get('Origin')
  if (origin) {
    return origin === expectedOrigin
  }

  const referer = request.headers.get('Referer')
  if (referer) {
    try {
      return new URL(referer).origin === expectedOrigin
    } catch {
      return false
    }
  }

  return false
}

/**
 * Same-origin check for authenticated GET API endpoints.
 * Blocks top-level cross-site navigations and mismatched Origin / Sec-Fetch-Site headers.
 */
export function isSameOriginApiGet(request: Request): boolean {
  const url = new URL(request.url)
  const secFetchMode = request.headers.get('Sec-Fetch-Mode')
  if (secFetchMode === 'navigate') {
    return false
  }
  const origin = request.headers.get('Origin')
  if (origin && origin !== url.origin) {
    return false
  }
  const secFetchSite = request.headers.get('Sec-Fetch-Site')
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return false
  }
  return true
}

export function setNoCacheHeaders(headers: Headers): void {
  headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  headers.set('Pragma', 'no-cache')
  headers.set('Vary', 'Cookie')
}

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: HeadersInit,
): Response {
  const headers = new Headers(extraHeaders)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  setNoCacheHeaders(headers)
  return new Response(JSON.stringify(body), { status, headers })
}

export function hasAuthConfig(env: Partial<Env>): env is Env {
  return Boolean(
    env.GOOGLE_CLIENT_ID?.trim() &&
      env.GOOGLE_CLIENT_SECRET?.trim() &&
      isValidCookieSecret(env.COOKIE_SECRET),
  )
}

export type SessionResolution =
  | { ok: true; session: SessionPayload; setCookies?: string[] }
  | {
      ok: false
      reason: 'unconfigured' | 'missing' | 'expired' | 'refresh_failed'
      clearCookies?: string[]
    }

export async function resolveValidSession(
  request: Request,
  env: Env,
  forceRefresh = false,
): Promise<SessionResolution> {
  if (!hasAuthConfig(env)) {
    return { ok: false, reason: 'unconfigured' }
  }

  const secure = isSecureRequest(request)
  const cookies = parseCookies(request.headers.get('Cookie'))
  const encryptedSession = cookies[SESSION_COOKIE_NAME]
  if (!encryptedSession) {
    return { ok: false, reason: 'missing' }
  }

  const session = await decryptJson<SessionPayload>(env.COOKIE_SECRET, encryptedSession)
  if (!session?.refreshToken) {
    return {
      ok: false,
      reason: 'expired',
      clearCookies: clearSessionCookieHeaders(secure),
    }
  }

  if (
    !forceRefresh &&
    session.accessToken &&
    typeof session.accessTokenExpiresAt === 'number' &&
    Date.now() < session.accessTokenExpiresAt - TOKEN_REFRESH_BUFFER_MS
  ) {
    return { ok: true, session }
  }

  // Refresh short-lived access token via Google OAuth token endpoint
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    refresh_token: session.refreshToken,
    grant_type: 'refresh_token',
  })

  let refreshRes: Response
  try {
    refreshRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    })
  } catch {
    return { ok: false, reason: 'refresh_failed' }
  }

  const data = (await refreshRes.json().catch(() => ({}))) as GoogleTokenResponse

  if (!refreshRes.ok || !data.access_token) {
    if (data.error === 'invalid_grant' || refreshRes.status === 400 || refreshRes.status === 401) {
      return {
        ok: false,
        reason: 'expired',
        clearCookies: clearSessionCookieHeaders(secure),
      }
    }
    return { ok: false, reason: 'refresh_failed' }
  }

  const updatedSession: SessionPayload = {
    accessToken: data.access_token,
    accessTokenExpiresAt: Date.now() + Math.max(60, data.expires_in ?? 3500) * 1000,
    refreshToken: data.refresh_token || session.refreshToken,
    email: session.email,
    name: session.name,
    picture: session.picture,
  }

  const setCookies = await buildSessionSetCookies(env.COOKIE_SECRET, updatedSession, secure)
  return { ok: true, session: updatedSession, setCookies }
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)

  if (!hasAuthConfig(env)) {
    const headers = new Headers()
    headers.set('Location', `${url.origin}/app?auth=misconfigured`)
    setNoCacheHeaders(headers)
    return new Response(null, { status: 302, headers })
  }

  const state = generateRandomToken(24)
  const codeVerifier = generateRandomToken(48)
  const codeChallenge = await createPkceChallenge(codeVerifier)

  const statePayload: OAuthStatePayload = {
    state,
    codeVerifier,
    createdAt: Date.now(),
  }

  const encryptedState = await encryptJson(env.COOKIE_SECRET, statePayload)
  const redirectUri = `${url.origin}/api/auth/callback`

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  authUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', GOOGLE_OAUTH_SCOPES)
  authUrl.searchParams.set('access_type', 'offline')
  authUrl.searchParams.set('prompt', 'consent')
  authUrl.searchParams.set('include_granted_scopes', 'true')
  authUrl.searchParams.set('state', state)
  authUrl.searchParams.set('code_challenge', codeChallenge)
  authUrl.searchParams.set('code_challenge_method', 'S256')

  const headers = new Headers()
  headers.set('Location', authUrl.toString())
  setNoCacheHeaders(headers)
  headers.append(
    'Set-Cookie',
    serializeCookie(OAUTH_STATE_COOKIE_NAME, encryptedState, {
      maxAge: 600,
      secure: isSecureRequest(request),
    }),
  )

  return new Response(null, { status: 302, headers })
}

export async function handleCallback(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const secure = isSecureRequest(request)

  const redirectWithCleanup = (status: string): Response => {
    const headers = new Headers()
    headers.set('Location', `${url.origin}/app?auth=${encodeURIComponent(status)}`)
    setNoCacheHeaders(headers)
    headers.append('Set-Cookie', clearCookieHeader(OAUTH_STATE_COOKIE_NAME, secure))
    return new Response(null, { status: 302, headers })
  }

  if (!hasAuthConfig(env)) {
    return redirectWithCleanup('misconfigured')
  }

  const oauthError = url.searchParams.get('error')
  if (oauthError) {
    return redirectWithCleanup(oauthError === 'access_denied' ? 'cancelled' : 'error')
  }

  const code = url.searchParams.get('code')
  const returnedState = url.searchParams.get('state')
  if (!code || !returnedState) {
    return redirectWithCleanup('invalid_callback')
  }

  const cookies = parseCookies(request.headers.get('Cookie'))
  const encryptedState = cookies[OAUTH_STATE_COOKIE_NAME]
  if (!encryptedState) {
    return redirectWithCleanup('state_missing')
  }

  const savedState = await decryptJson<OAuthStatePayload>(env.COOKIE_SECRET, encryptedState)
  if (
    !savedState ||
    !constantTimeEqual(savedState.state, returnedState) ||
    Date.now() - savedState.createdAt > STATE_MAX_AGE_MS
  ) {
    return redirectWithCleanup('state_mismatch')
  }

  const redirectUri = `${url.origin}/api/auth/callback`
  const tokenParams = new URLSearchParams({
    code,
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    code_verifier: savedState.codeVerifier,
  })

  let tokenRes: Response
  let tokenData: GoogleTokenResponse
  try {
    tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenParams.toString(),
    })
    if (!tokenRes.ok) {
      return redirectWithCleanup('token_exchange_failed')
    }
    tokenData = (await tokenRes.json()) as GoogleTokenResponse
  } catch {
    return redirectWithCleanup('token_exchange_failed')
  }

  if (!tokenData.access_token) {
    return redirectWithCleanup('token_exchange_failed')
  }

  // Fallback to existing refresh token if Google omitted it on re-consent
  let refreshToken = tokenData.refresh_token
  if (!refreshToken && cookies[SESSION_COOKIE_NAME]) {
    const existingSession = await decryptJson<SessionPayload>(
      env.COOKIE_SECRET,
      cookies[SESSION_COOKIE_NAME],
    )
    if (existingSession?.refreshToken) {
      refreshToken = existingSession.refreshToken
    }
  }

  if (!refreshToken) {
    return redirectWithCleanup('missing_refresh_token')
  }

  let userInfo: GoogleUserInfo = {}
  try {
    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    })
    if (profileRes.ok) {
      userInfo = (await profileRes.json()) as GoogleUserInfo
    }
  } catch {
    // Non-fatal: continue with empty profile metadata
  }

  const sessionPayload: SessionPayload = {
    accessToken: tokenData.access_token,
    accessTokenExpiresAt: Date.now() + Math.max(60, tokenData.expires_in ?? 3500) * 1000,
    refreshToken,
    email: userInfo.email ?? '',
    name: userInfo.name,
    picture: userInfo.picture,
  }

  const setCookies = await buildSessionSetCookies(env.COOKIE_SECRET, sessionPayload, secure)

  const headers = new Headers()
  headers.set('Location', `${url.origin}/app?auth=connected`)
  setNoCacheHeaders(headers)
  headers.append('Set-Cookie', clearCookieHeader(OAUTH_STATE_COOKIE_NAME, secure))
  for (const cookie of setCookies) {
    headers.append('Set-Cookie', cookie)
  }

  return new Response(null, { status: 302, headers })
}

export async function handleMe(request: Request, env: Env): Promise<Response> {
  const resolution = await resolveValidSession(request, env)
  if (!resolution.ok) {
    const headers = new Headers()
    for (const cookie of resolution.clearCookies ?? []) {
      headers.append('Set-Cookie', cookie)
    }
    return jsonResponse(
      {
        authenticated: false,
        configured: resolution.reason !== 'unconfigured',
        expired: resolution.reason === 'expired',
        user: null,
      },
      200,
      headers,
    )
  }

  const headers = new Headers()
  for (const cookie of resolution.setCookies ?? []) {
    headers.append('Set-Cookie', cookie)
  }

  return jsonResponse(
    {
      authenticated: true,
      configured: true,
      user: {
        email: resolution.session.email,
        name: resolution.session.name ?? '',
        picture: resolution.session.picture ?? '',
      },
    },
    200,
    headers,
  )
}

export async function handleLogout(
  request: Request,
  env: Env,
  ctx?: ExecutionContext,
): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return jsonResponse({ error: 'forbidden_origin' }, 403)
  }

  const secure = isSecureRequest(request)
  const cookies = parseCookies(request.headers.get('Cookie'))
  const encryptedSession = cookies[SESSION_COOKIE_NAME]

  if (encryptedSession && isValidCookieSecret(env.COOKIE_SECRET)) {
    const session = await decryptJson<SessionPayload>(env.COOKIE_SECRET, encryptedSession)
    const tokenToRevoke = session?.refreshToken || session?.accessToken
    if (tokenToRevoke) {
      const revokePromise = fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: tokenToRevoke }).toString(),
      }).catch(() => undefined)
      if (ctx) {
        ctx.waitUntil(revokePromise)
      } else {
        await revokePromise
      }
    }
  }

  const headers = new Headers()
  for (const cookie of clearSessionCookieHeaders(secure)) {
    headers.append('Set-Cookie', cookie)
  }
  headers.append('Set-Cookie', clearCookieHeader(OAUTH_STATE_COOKIE_NAME, secure))

  return jsonResponse({ ok: true }, 200, headers)
}
