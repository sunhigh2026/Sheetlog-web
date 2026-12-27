import { useCallback, useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  if (nav.standalone === true) return true
  return window.matchMedia?.('(display-mode: standalone)').matches ?? false
}

function detectIosInfo(): { isIos: boolean; isIosSafari: boolean } {
  if (typeof navigator === 'undefined') return { isIos: false, isIosSafari: false }
  const ua = navigator.userAgent
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isNonSafariIos = /CriOS|FxiOS|EdgiOS|OPiOS|Line\/|Twitter|FBAN|FBAV|Instagram/i.test(ua)
  const isSafari = /Safari/i.test(ua) && !isNonSafariIos
  return { isIos, isIosSafari: isIos && isSafari }
}

function detectDesktop(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(min-width: 1024px)').matches ?? false
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isStandalone] = useState<boolean>(() => detectStandalone())
  const [{ isIos, isIosSafari }] = useState<{ isIos: boolean; isIosSafari: boolean }>(() =>
    detectIosInfo(),
  )
  const [isDesktop, setIsDesktop] = useState<boolean>(() => detectDesktop())
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 1024px)')
    if (!mq) return
    const handleChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches)
    mq.addEventListener('change', handleChange)
    return () => mq.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    const handleAppInstalled = () => {
      setDeferredPrompt(null)
      setInstalled(true)
    }
    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const triggerInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable'
    try {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      setDeferredPrompt(null)
      if (choice.outcome === 'accepted') {
        setInstalled(true)
        return 'accepted'
      }
      return 'dismissed'
    } catch {
      return 'unavailable'
    }
  }, [deferredPrompt])

  return {
    isStandalone: isStandalone || installed,
    isIos,
    isIosSafari,
    isDesktop,
    canPromptInstall: Boolean(deferredPrompt),
    triggerInstall,
  }
}

export type PwaInstallState = ReturnType<typeof usePwaInstall>
