declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

const GA_SCRIPT_ID = 'logpia-ga4-script'
const GA_NOTICE_ID = 'logpia-ga4-notice'
const GA_ID_PATTERN = /^G-[A-Z0-9]+$/i

export const GA_EXCLUDE_STORAGE_KEY = 'logpia_exclude_ga'

let initialized = false

export function isLocalhostHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase()
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '[::1]' ||
    normalized.endsWith('.local')
  )
}

export function isAnalyticsExcluded(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false
    return window.localStorage.getItem(GA_EXCLUDE_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function applyAnalyticsExcludeParam(): 'excluded' | 'resumed' | null {
  try {
    if (typeof window === 'undefined') return null
    const url = new URL(window.location.href)
    const param = url.searchParams.get('exclude_ga')
    if (param !== '1' && param !== '0') return null

    if (param === '1') {
      window.localStorage?.setItem(GA_EXCLUDE_STORAGE_KEY, 'true')
    } else {
      window.localStorage?.removeItem(GA_EXCLUDE_STORAGE_KEY)
    }

    url.searchParams.delete('exclude_ga')
    window.history?.replaceState({}, '', url.pathname + url.search + url.hash)

    return param === '1' ? 'excluded' : 'resumed'
  } catch {
    return null
  }
}

function showAnalyticsNotice(message: string): void {
  try {
    if (typeof document === 'undefined' || !document.body) return
    document.getElementById(GA_NOTICE_ID)?.remove()

    const el = document.createElement('div')
    el.id = GA_NOTICE_ID
    el.setAttribute('role', 'status')
    el.setAttribute('aria-live', 'polite')
    el.textContent = message
    el.className =
      'fixed bottom-5 left-1/2 z-[100] -translate-x-1/2 whitespace-nowrap rounded-full border border-[#3B443E] bg-[#1F2421] px-4 py-2 text-xs font-medium text-[#FAF9F5] shadow-lg transition-opacity duration-300'

    document.body.appendChild(el)

    window.setTimeout(() => {
      el.classList.add('opacity-0')
      window.setTimeout(() => {
        el.remove()
      }, 300)
    }, 3500)
  } catch {
    // Notice failures must never interrupt the app
  }
}

export function getMeasurementId(): string | null {
  const raw = import.meta.env.VITE_GA_MEASUREMENT_ID
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || !GA_ID_PATTERN.test(trimmed)) return null
  return trimmed
}

export function shouldEnableAnalytics(): boolean {
  if (import.meta.env.DEV) return false
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (isLocalhostHostname(window.location.hostname)) return false
  if (isAnalyticsExcluded()) return false
  return getMeasurementId() !== null
}

/**
 * Dynamically load and initialize GA4 (gtag.js) only in non-local production builds
 * when VITE_GA_MEASUREMENT_ID is configured and the device is not excluded.
 * Never injects inline script tags so strict CSP stays intact.
 */
export function initAnalytics(): void {
  const excludeAction = applyAnalyticsExcludeParam()
  if (excludeAction === 'excluded') {
    showAnalyticsNotice('GA4計測を除外しました（この端末）')
  } else if (excludeAction === 'resumed') {
    showAnalyticsNotice('GA4計測を再開しました')
  }

  if (initialized || !shouldEnableAnalytics()) return
  const measurementId = getMeasurementId()
  if (!measurementId) return

  try {
    window.dataLayer = window.dataLayer || []
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() {
        // GA4 gtag.js expects the Arguments object pushed to dataLayer
        window.dataLayer?.push(arguments)
      }
    }

    window.gtag('js', new Date())
    window.gtag('config', measurementId, { send_page_view: true })

    if (!document.getElementById(GA_SCRIPT_ID)) {
      const script = document.createElement('script')
      script.id = GA_SCRIPT_ID
      script.async = true
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`
      document.head.appendChild(script)
    }

    initialized = true
  } catch {
    // Analytics failures must never interrupt the app
  }
}

/**
 * Send a GA4 event safely when gtag is loaded.
 * Never pass diary text, ToDo content, tags, email addresses, or spreadsheet IDs in params.
 */
export function trackEvent(
  eventName: string,
  params?: Record<string, string | number>,
): void {
  try {
    if (typeof window === 'undefined') return
    if (isLocalhostHostname(window.location.hostname)) return
    if (isAnalyticsExcluded()) return
    if (typeof window.gtag !== 'function') return
    if (params) {
      window.gtag('event', eventName, params)
    } else {
      window.gtag('event', eventName)
    }
  } catch {
    // Analytics failures must never interrupt the app
  }
}
