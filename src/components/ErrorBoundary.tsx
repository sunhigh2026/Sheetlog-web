import { Component, type ErrorInfo, type ReactNode } from 'react'
import { getCurrentLang } from '../i18n/I18nContext'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

export async function reloadBypassingCache(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key)))
    }
  } catch {
    // Cache cleanup is best-effort
  }

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations()
      await Promise.all(registrations.map((r) => r.update()))
    }
  } catch {
    // SW update is best-effort
  }

  const url = new URL(window.location.href)
  url.searchParams.set('_r', String(Date.now()))
  window.location.replace(url.toString())
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Intentionally omit error details/user content from console/telemetry
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    const isEn = getCurrentLang() === 'en'

    return (
      <div
        role="alert"
        className="flex min-h-dvh flex-col items-center justify-center bg-[#FAF9F5] px-6 text-center text-[#1F2421]"
      >
        <div className="w-full max-w-sm rounded-2xl border border-[#E6E2D8] bg-white px-6 py-8 shadow-sm">
          <p className="text-[15px] font-semibold tracking-tight text-[#1F2421]">
            {isEn ? 'Could not load this screen' : '画面の読み込みに失敗しました'}
          </p>
          <p className="mt-2.5 text-[13px] leading-relaxed text-[#5D645E]">
            {isEn
              ? 'Your entries remain safely stored. Please reload to load the latest version.'
              : '記録は安全に保存されています。再読み込みして最新バージョンを開いてください。'}
          </p>
          <button
            type="button"
            onClick={() => void reloadBypassingCache()}
            className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#1D6F42] px-4 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#165934]"
          >
            {isEn ? 'Reload' : '再読み込みする'}
          </button>
        </div>
      </div>
    )
  }
}
