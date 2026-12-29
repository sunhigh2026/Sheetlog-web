import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  GA_EXCLUDE_STORAGE_KEY,
  applyAnalyticsExcludeParam,
  isAnalyticsExcluded,
  isLocalhostHostname,
  trackEvent,
} from '../src/utils/analytics'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v)
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
  }
}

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

  it('toggles logpia_exclude_ga via ?exclude_ga=1/0 and strips query param', () => {
    const localStorage = createMemoryStorage()
    const replaceState = vi.fn()

    Object.defineProperty(globalThis, 'window', {
      value: {
        location: { href: 'https://logpia.hidapia.com/app?exclude_ga=1&tab=home#top', hostname: 'logpia.hidapia.com' },
        localStorage,
        history: { replaceState },
      },
      configurable: true,
      writable: true,
    })

    expect(applyAnalyticsExcludeParam()).toBe('excluded')
    expect(localStorage.getItem(GA_EXCLUDE_STORAGE_KEY)).toBe('true')
    expect(isAnalyticsExcluded()).toBe(true)
    expect(replaceState).toHaveBeenCalledWith({}, '', '/app?tab=home#top')

    const gtag = vi.fn()
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: { href: 'https://logpia.hidapia.com/', hostname: 'logpia.hidapia.com' },
        localStorage,
        history: { replaceState },
        gtag,
      },
      configurable: true,
      writable: true,
    })
    trackEvent('log_submit')
    expect(gtag).not.toHaveBeenCalled()

    Object.defineProperty(globalThis, 'window', {
      value: {
        location: { href: 'https://logpia.hidapia.com/?exclude_ga=0', hostname: 'logpia.hidapia.com' },
        localStorage,
        history: { replaceState },
        gtag,
      },
      configurable: true,
      writable: true,
    })
    expect(applyAnalyticsExcludeParam()).toBe('resumed')
    expect(localStorage.getItem(GA_EXCLUDE_STORAGE_KEY)).toBeNull()
    expect(isAnalyticsExcluded()).toBe(false)
    expect(replaceState).toHaveBeenLastCalledWith({}, '', '/')

    trackEvent('log_submit')
    expect(gtag).toHaveBeenCalledWith('event', 'log_submit')
  })
})
