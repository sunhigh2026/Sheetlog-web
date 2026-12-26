import type { AuthUser } from '../types/sheetlog'

export interface TokenSession {
  accessToken: string
  expiresAt: number
  user: AuthUser
}

interface TokenEndpointResponse {
  accessToken?: string
  expiresIn?: number
  user?: AuthUser
  error?: string
}

export class AuthExpiredError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'AuthExpiredError'
    this.code = code
  }
}

let cachedSession: TokenSession | null = null
let inFlightRefresh: Promise<TokenSession | null> | null = null

export function getCachedUser(): AuthUser | null {
  return cachedSession?.user ?? null
}

export function clearMemoryToken(): void {
  cachedSession = null
}

async function fetchFreshToken(): Promise<TokenSession | null> {
  const res = await fetch('/api/auth/token', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
  })

  const contentType = res.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    // Local Vite dev without Cloudflare Pages Functions
    return null
  }

  const data = (await res.json().catch(() => ({}))) as TokenEndpointResponse

  if (res.status === 401) {
    cachedSession = null
    if (data.error === 'token_revoked' || data.error === 'invalid_session') {
      throw new AuthExpiredError(
        data.error,
        'Googleアカウントの認証期限が切れました。設定から再連携してください。',
      )
    }
    return null
  }

  if (res.status === 503 && data.error === 'auth_not_configured') {
    return null
  }

  if (!res.ok || !data.accessToken) {
    throw new Error(data.error ?? 'アクセストークンの取得に失敗しました')
  }

  const expiresInSec = data.expiresIn ?? 3500
  const session: TokenSession = {
    accessToken: data.accessToken,
    // Refresh 90s early to avoid mid-request expiry
    expiresAt: Date.now() + Math.max(60, expiresInSec - 90) * 1000,
    user: data.user ?? { email: '', name: '', picture: '' },
  }
  cachedSession = session
  return session
}

export async function getValidTokenSession(forceRefresh = false): Promise<TokenSession | null> {
  if (!forceRefresh && cachedSession && Date.now() < cachedSession.expiresAt) {
    return cachedSession
  }

  if (!inFlightRefresh) {
    inFlightRefresh = fetchFreshToken().finally(() => {
      inFlightRefresh = null
    })
  }
  return inFlightRefresh
}

export function startGoogleLogin(): void {
  window.location.assign('/api/auth/login')
}

export async function logoutGoogleSession(): Promise<void> {
  clearMemoryToken()
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    // Even if offline, clear local memory session
  }
}
