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
  '/': 'SheetLog｜自分のGoogleスプレッドシートに自動で貯まる無料の日記・ToDoアプリ',
  '/app': 'SheetLog',
  '/privacy': 'プライバシーポリシー｜SheetLog',
  '/terms': '利用規約｜SheetLog',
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

  const navigate = useCallback((next: AppRoute, options?: { replace?: boolean }) => {
    if (typeof window === 'undefined') return
    const current = normalizePath(window.location.pathname)
    if (current !== next) {
      if (options?.replace) {
        window.history.replaceState({}, '', next)
      } else {
        window.history.pushState({}, '', next)
      }
    }
    setRoute(next)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  return { route, navigate }
}
