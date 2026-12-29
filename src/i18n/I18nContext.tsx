import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { AppLang } from '../../shared/sync'
import { appTranslations, type AppTranslation } from './appTranslations'

export type { AppLang }

const LANG_STORAGE_KEY = 'logpia_lang'

export function parseLangParam(raw: string | null | undefined): AppLang | null {
  if (!raw) return null
  const v = raw.trim().toLowerCase()
  if (v === 'ja' || v === 'en') return v
  return null
}

export function getStoredLang(): AppLang | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return parseLangParam(window.localStorage.getItem(LANG_STORAGE_KEY))
  } catch {
    return null
  }
}

export function saveStoredLang(lang: AppLang): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(LANG_STORAGE_KEY, lang)
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resolveInitialLang(): AppLang {
  if (typeof window === 'undefined') return 'ja'

  // 1. URL query parameter (?lang=en or ?lang=ja) takes highest priority and persists to localStorage
  try {
    const params = new URLSearchParams(window.location.search)
    const paramLang = parseLangParam(params.get('lang'))
    if (paramLang) {
      saveStoredLang(paramLang)
      return paramLang
    }
  } catch {
    // Ignore URL parsing issues
  }

  // 2. Saved user preference in localStorage
  const saved = getStoredLang()
  if (saved) return saved

  // 3. Browser language (ja* -> 'ja', otherwise 'en')
  try {
    const browserLang = (window.navigator?.language ?? '').trim().toLowerCase()
    if (browserLang.startsWith('ja')) return 'ja'
    if (browserLang) return 'en'
  } catch {
    // Ignore navigator issues
  }

  return 'ja'
}

export function getCurrentLang(): AppLang {
  return getStoredLang() ?? resolveInitialLang()
}

interface I18nContextValue {
  lang: AppLang
  setLang: (next: AppLang) => void
  t: AppTranslation
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => resolveInitialLang())

  const setLang = useCallback((next: AppLang) => {
    saveStoredLang(next)
    setLangState(next)
  }, [])

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang
      document.title = appTranslations[lang].meta.title
    }
  }, [lang])

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t: appTranslations[lang],
    }),
    [lang, setLang],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext)
  if (!ctx) {
    return {
      lang: 'ja',
      setLang: () => {},
      t: appTranslations.ja,
    }
  }
  return ctx
}
