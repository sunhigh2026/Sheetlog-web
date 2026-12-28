import { afterEach, describe, expect, it, vi } from 'vitest'
import { isLocalhostHostname, trackEvent } from '../src/utils/analytics'

describe('analytics', () => {
  const originalWindow = globalThis.window

  afterEach(() => {
    vi.restoreAllMocks()
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    })
  })

  it('detects localhost hostnames accurately', () => {
    expect(isLocalhostHostname('localhost')).toBe(true)
    expect(isLocalhostHostname('127.0.0.1')).toBe(true)
    expect(isLocalhostHostname('[::1]')).toBe(true)
    expect(isLocalhostHostname('my-mac.local')).toBe(true)
    expect(isLocalhostHostname('logpia.hidapia.com')).toBe(false)
  })

  it('does not throw when window or gtag is unavailable', () => {
    expect(() => trackEvent('log_submit')).not.toThrow()

    Object.defineProperty(globalThis, 'window', {
      value: { location: { hostname: 'logpia.hidapia.com' } },
      configurable: true,
      writable: true,
    })
    expect(() => trackEvent('log_submit')).not.toThrow()
  })

  it('does not emit events on localhost even when gtag is defined', () => {
    const gtag = vi.fn()
    Object.defineProperty(globalThis, 'window', {
      value: { location: { hostname: 'localhost' }, gtag },
      configurable: true,
      writable: true,
    })
    trackEvent('ai_copy_click', { range: 'week' })
    expect(gtag).not.toHaveBeenCalled()
  })

  it('forwards event name and params on non-local hosts and swallows errors', () => {
    const gtag = vi.fn()
    Object.defineProperty(globalThis, 'window', {
      value: { location: { hostname: 'logpia.hidapia.com' }, gtag },
      configurable: true,
      writable: true,
    })

    trackEvent('log_submit')
    trackEvent('ai_copy_click', { range: 'month' })

    expect(gtag).toHaveBeenNthCalledWith(1, 'event', 'log_submit')
    expect(gtag).toHaveBeenNthCalledWith(2, 'event', 'ai_copy_click', { range: 'month' })

    gtag.mockImplementationOnce(() => {
      throw new Error('blocked')
    })
    expect(() => trackEvent('todo_create')).not.toThrow()
  })
})
