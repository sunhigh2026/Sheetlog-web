import { describe, expect, it } from 'vitest'
import {
  GOOGLE_OAUTH_SCOPES,
  MIN_COOKIE_SECRET_LENGTH,
  decryptJson,
  encryptJson,
  hasAuthConfig,
  isSameOriginApiGet,
  isSameOriginMutation,
  isValidCookieSecret,
  serializeSessionCookie,
} from '../worker/auth'
import { CONTENT_SECURITY_POLICY, withSecurityHeaders } from '../worker/index'

const STRONG_SECRET = '0123456789abcdef0123456789abcdef'

describe('OAuth scopes and secrets', () => {
  it('requests only minimal drive.file + openid email profile scopes', () => {
    const scopes = GOOGLE_OAUTH_SCOPES.split(' ').sort()
    expect(scopes).toEqual([
      'email',
      'https://www.googleapis.com/auth/drive.file',
      'openid',
      'profile',
    ])
    expect(GOOGLE_OAUTH_SCOPES).not.toContain('auth/spreadsheets')
    expect(GOOGLE_OAUTH_SCOPES).not.toMatch(/auth\/drive(?!\.file)/)
  })

  it('rejects COOKIE_SECRET shorter than 32 chars', async () => {
    expect(MIN_COOKIE_SECRET_LENGTH).toBe(32)
    expect(isValidCookieSecret(undefined)).toBe(false)
    expect(isValidCookieSecret('short-secret')).toBe(false)
    expect(isValidCookieSecret(' '.repeat(40))).toBe(false)
    expect(isValidCookieSecret(STRONG_SECRET)).toBe(true)

    expect(
      hasAuthConfig({
        GOOGLE_CLIENT_ID: 'id',
        GOOGLE_CLIENT_SECRET: 'secret',
        COOKIE_SECRET: 'too-short',
      }),
    ).toBe(false)

    await expect(encryptJson('too-short', { a: 1 })).rejects.toThrow()
    expect(await decryptJson('too-short', 'iv.ct')).toBeNull()
  })

  it('encrypts and decrypts JSON payloads and rejects tampered tokens', async () => {
    const payload = { refreshToken: 'rt_123', email: 'test@example.com' }
    const token = await encryptJson(STRONG_SECRET, payload)
    expect(await decryptJson(STRONG_SECRET, token)).toEqual(payload)

    const tampered = `${token.slice(0, -2)}AA`
    expect(await decryptJson(STRONG_SECRET, tampered)).toBeNull()
    expect(await decryptJson('ffffffffffffffffffffffffffffffff', token)).toBeNull()
  })

  it('trims picture/name when encrypted session cookie exceeds budget', async () => {
    const hugeUrl = `https://example.com/${'a'.repeat(3500)}`
    const cookie = await serializeSessionCookie(
      STRONG_SECRET,
      {
        accessToken: 'at_123',
        accessTokenExpiresAt: Date.now() + 3600_000,
        refreshToken: 'rt_123',
        email: 'user@example.com',
        name: 'User',
        picture: hugeUrl,
      },
      true,
    )
    expect(new TextEncoder().encode(cookie).length).toBeLessThanOrEqual(3800)
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Lax')
    expect(cookie).toContain('Secure')
  })
})

describe('CSRF and origin checks', () => {
  it('enforces strict same-origin matching with Referer fallback and fail-closed default', () => {
    const makeReq = (headers: Record<string, string>) =>
      new Request('https://sheetlog.example.com/api/sync/push', {
        method: 'POST',
        headers,
      })

    expect(isSameOriginMutation(makeReq({}))).toBe(false)
    expect(isSameOriginMutation(makeReq({ Origin: 'https://sheetlog.example.com' }))).toBe(true)
    expect(isSameOriginMutation(makeReq({ Origin: 'https://evil.example.com' }))).toBe(false)
    expect(
      isSameOriginMutation(makeReq({ Referer: 'https://sheetlog.example.com/app' })),
    ).toBe(true)
    expect(isSameOriginMutation(makeReq({ Referer: 'https://evil.example.com/app' }))).toBe(false)
    expect(isSameOriginMutation(makeReq({ Referer: 'not-a-valid-url' }))).toBe(false)
    expect(
      isSameOriginMutation(
        makeReq({
          Origin: 'https://sheetlog.example.com',
          'Sec-Fetch-Site': 'cross-site',
        }),
      ),
    ).toBe(false)
  })

  it('blocks navigate mode and cross-site GET API calls', () => {
    expect(
      isSameOriginApiGet(
        new Request('https://sheetlog.example.com/api/sync/pull?year=2026', {
          headers: { 'Sec-Fetch-Mode': 'navigate' },
        }),
      ),
    ).toBe(false)
    expect(
      isSameOriginApiGet(
        new Request('https://sheetlog.example.com/api/sync/pull?year=2026', {
          headers: { 'Sec-Fetch-Site': 'cross-site' },
        }),
      ),
    ).toBe(false)
    expect(
      isSameOriginApiGet(
        new Request('https://sheetlog.example.com/api/sync/pull?year=2026', {
          headers: { 'Sec-Fetch-Site': 'same-origin' },
        }),
      ),
    ).toBe(true)
  })
})

describe('withSecurityHeaders middleware', () => {
  it('sets all required security headers on HTTPS and preserves Set-Cookie', () => {
    const baseHeaders = new Headers()
    baseHeaders.append('Set-Cookie', 'a=1; Path=/; HttpOnly')
    baseHeaders.append('Set-Cookie', 'b=2; Path=/')
    const base = new Response('ok', { status: 200, headers: baseHeaders })
    const secured = withSecurityHeaders(new Request('https://sheetlog.example.com/app'), base)

    expect(secured.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(secured.headers.get('X-Frame-Options')).toBe('DENY')
    expect(secured.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(secured.headers.get('Permissions-Policy')).toBe(
      'camera=(), microphone=(self), geolocation=()',
    )
    expect(secured.headers.get('Strict-Transport-Security')).toBe(
      'max-age=31536000; includeSubDomains',
    )
    expect(secured.headers.get('Content-Security-Policy')).toBe(CONTENT_SECURITY_POLICY)
    expect(secured.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
    expect(secured.headers.getSetCookie()).toEqual(['a=1; Path=/; HttpOnly', 'b=2; Path=/'])
  })

  it('omits HSTS on plain http://localhost', () => {
    const secured = withSecurityHeaders(
      new Request('http://localhost:8787/api/auth/me'),
      new Response('{}', { status: 200 }),
    )
    expect(secured.headers.get('Strict-Transport-Security')).toBeNull()
  })
})
