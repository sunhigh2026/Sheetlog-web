declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

const GA_SCRIPT_ID = 'logpia-ga4-script'
const GA_ID_PATTERN = /^G-[A-Z0-9]+$/i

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
  return getMeasurementId() !== null
}

/**
 * Dynamically load and initialize GA4 (gtag.js) only in non-local production builds
 * when VITE_GA_MEASUREMENT_ID is configured. Never injects inline script tags so strict CSP stays intact.
 */
export function initAnalytics(): void {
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
