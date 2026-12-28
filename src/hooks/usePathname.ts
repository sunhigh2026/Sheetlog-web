import { useCallback, useEffect, useState } from 'react'

export type AppRoute = '/' | '/app' | '/privacy' | '/terms'

function normalizePath(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/app') return '/app'
  if (clean === '/privacy') return '/privacy'
  if (clean === '/terms') return '/terms'
  return '/'
}

const ROUTE_TITLES: Record<AppRoute, string> = {
  '/': 'Logpia｜インストール不要でブラウザから使える、スプレッドシートに貯まる日記帳',
  '/app': 'Logpia',
  '/privacy': 'プライバシーポリシー｜Logpia',
  '/terms': '利用規約｜Logpia',
}

export function usePathname() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? normalizePath(window.location.pathname) : '/',
  )

  useEffect(() => {
    document.title = ROUTE_TITLES[route]
  }, [route])

  useEffect(() => {
    const handlePop = () => {
      setRoute(normalizePath(window.location.pathname))
    }
    window.addEventListener('popstate', handlePop)
    return () => window.removeEventListener('popstate', handlePop)
  }, [])

  const navigate = useCallback(
    (next: AppRoute, options?: { replace?: boolean; search?: string }) => {
      if (typeof window === 'undefined') return
      const search = options?.search ?? ''
      const targetUrl = `${next}${search}`
      const currentUrl = `${normalizePath(window.location.pathname)}${window.location.search}`
      if (currentUrl !== targetUrl) {
        if (options?.replace) {
          window.history.replaceState({}, '', targetUrl)
        } else {
          window.history.pushState({}, '', targetUrl)
        }
      }
      setRoute(next)
      window.scrollTo({ top: 0, behavior: 'auto' })
    },
    [],
  )

  return { route, navigate }
}
