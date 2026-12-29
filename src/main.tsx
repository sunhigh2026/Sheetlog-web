import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'
import { I18nProvider } from './i18n/I18nContext'
import './index.css'
import { initAnalytics } from './utils/analytics'

const PRELOAD_RELOAD_KEY = 'logpia_preload_reload_at'
const PRELOAD_RELOAD_COOLDOWN_MS = 30_000

// Clean up cache-busting parameter if present from recovery reload
try {
  const currentUrl = new URL(window.location.href)
  if (currentUrl.searchParams.has('_r')) {
    currentUrl.searchParams.delete('_r')
    window.history.replaceState(null, '', currentUrl.toString())
  }
} catch {
  // Ignore URL cleanup errors
}

// Recover once from stale chunk preload errors after a new deployment
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  try {
    const raw = sessionStorage.getItem(PRELOAD_RELOAD_KEY)
    const lastReloadAt = raw ? Number(raw) : 0
    const now = Date.now()
    if (Number.isFinite(lastReloadAt) && now - lastReloadAt < PRELOAD_RELOAD_COOLDOWN_MS) {
      return
    }
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(now))
  } catch {
    // If sessionStorage is unavailable, avoid looping
    return
  }
  window.location.reload()
})

initAnalytics()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            registration.update().catch(() => {})
          }
        })
      })
      .catch(() => {
        // Service worker registration is optional enhancement
      })
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <I18nProvider>
        <App />
      </I18nProvider>
    </ErrorBoundary>
  </StrictMode>,
)
