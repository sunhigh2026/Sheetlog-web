import { useCallback, useEffect, useRef, useState } from 'react'
import { getCurrentLang } from '../i18n/I18nContext'

interface SpeechRecognitionResultItem {
  transcript: string
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean
  readonly 0: SpeechRecognitionResultItem
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number
  readonly results: ArrayLike<SpeechRecognitionResult>
}

interface SpeechRecognitionErrorEventLike {
  readonly error?: string
}

interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike

const FATAL_SPEECH_ERRORS = new Set([
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
  'aborted',
])

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function useSpeechRecognition(onFinalTranscript: (text: string) => void) {
  const [isSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()))
  const [isListening, setIsListening] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const callbackRef = useRef(onFinalTranscript)
  const shouldKeepListeningRef = useRef(false)
  const lastRestartAtRef = useRef(0)

  useEffect(() => {
    callbackRef.current = onFinalTranscript
  }, [onFinalTranscript])

  const stop = useCallback(() => {
    shouldKeepListeningRef.current = false
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // Ignore stop errors if already ended
      }
      recognitionRef.current = null
    }
    setIsListening(false)
  }, [])

  const startSession = useCallback(() => {
    const launch = () => {
      const Ctor = getSpeechRecognitionCtor()
      if (!Ctor) return

      const recognition = new Ctor()
      recognition.lang = getCurrentLang() === 'en' ? 'en-US' : 'ja-JP'
      recognition.continuous = true
      recognition.interimResults = false

      recognition.onresult = (event) => {
        let combined = ''
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i]
          if (result?.isFinal && result[0]?.transcript) {
            combined += result[0].transcript
          }
        }
        if (combined.trim()) {
          callbackRef.current(combined.trim())
        }
      }

      recognition.onerror = (event) => {
        const code = event?.error ?? ''
        if (FATAL_SPEECH_ERRORS.has(code)) {
          shouldKeepListeningRef.current = false
          setIsListening(false)
          recognitionRef.current = null
        }
      }

      recognition.onend = () => {
        recognitionRef.current = null
        if (!shouldKeepListeningRef.current) {
          setIsListening(false)
          return
        }
        // Prevent tight restart loops if the browser terminates immediately
        const now = Date.now()
        if (now - lastRestartAtRef.current < 300) {
          shouldKeepListeningRef.current = false
          setIsListening(false)
          return
        }
        lastRestartAtRef.current = now
        launch()
      }

      try {
        recognitionRef.current = recognition
        recognition.start()
        setIsListening(true)
      } catch {
        shouldKeepListeningRef.current = false
        recognitionRef.current = null
        setIsListening(false)
      }
    }

    launch()
  }, [])

  const toggle = useCallback(() => {
    if (isListening) {
      stop()
      return
    }
    shouldKeepListeningRef.current = true
    lastRestartAtRef.current = 0
    startSession()
  }, [isListening, startSession, stop])

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort()
        } catch {
          // Ignore
        }
      }
    }
  }, [])

  return { isSupported, isListening, toggle, stop }
}
