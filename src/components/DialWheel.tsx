import { useCallback, useEffect, useRef, type ReactNode } from 'react'

export interface DialOption<T extends string | number> {
  value: T
  label: string
}

interface DialDrumFrameProps {
  children: ReactNode
}

/**
 * Shared drum frame with center selection band and subtle paper fade masks.
 */
export function DialDrumFrame({ children }: DialDrumFrameProps) {
  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 z-0 h-8 -translate-y-1/2 rounded-[9px] border border-[#E6E3DA]/90 bg-[#F5F3EE]/85"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-11 bg-gradient-to-b from-white via-white/80 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-11 bg-gradient-to-t from-white via-white/80 to-transparent"
      />
      <div className="relative z-10">{children}</div>
    </div>
  )
}

interface DialWheelProps<T extends string | number> {
  ariaLabel: string
  options: Array<DialOption<T>>
  value: T
  onChange: (next: T) => void
  className?: string
}

const ITEM_HEIGHT = 32
const VISIBLE_ROWS = 5
const PAD_HEIGHT = ((VISIBLE_ROWS - 1) / 2) * ITEM_HEIGHT // 64px
const INSTANT_JUMP_THRESHOLD_ROWS = 10

/**
 * Tactile scroll-snap drum wheel supporting touch flick, mouse wheel, click-to-center, and arrow keys.
 */
export function DialWheel<T extends string | number>({
  ariaLabel,
  options,
  value,
  onChange,
  className = '',
}: DialWheelProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const initializedRef = useRef(false)
  const isProgrammaticScrollRef = useRef(false)
  const programmaticTargetTopRef = useRef<number | null>(null)
  const idleTimerRef = useRef<number | null>(null)
  const capTimerRef = useRef<number | null>(null)
  const lastEmittedRef = useRef<T>(value)

  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value),
  )

  const clearProgrammaticTimers = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current)
      idleTimerRef.current = null
    }
    if (capTimerRef.current !== null) {
      window.clearTimeout(capTimerRef.current)
      capTimerRef.current = null
    }
  }, [])

  const finishProgrammaticScroll = useCallback(() => {
    isProgrammaticScrollRef.current = false
    programmaticTargetTopRef.current = null
    clearProgrammaticTimers()
  }, [clearProgrammaticTimers])

  const scrollToIndex = useCallback(
    (targetIdx: number, forceInstant = false) => {
      const el = listRef.current
      if (!el || options.length === 0) return
      const clamped = Math.max(0, Math.min(options.length - 1, targetIdx))
      const targetTop = clamped * ITEM_HEIGHT
      const rowDistance = Math.abs(el.scrollTop - targetTop) / ITEM_HEIGHT

      clearProgrammaticTimers()

      if (forceInstant || rowDistance > INSTANT_JUMP_THRESHOLD_ROWS) {
        isProgrammaticScrollRef.current = true
        programmaticTargetTopRef.current = targetTop
        el.scrollTop = targetTop
        capTimerRef.current = window.setTimeout(finishProgrammaticScroll, 80)
        return
      }

      if (Math.abs(el.scrollTop - targetTop) <= 1) {
        finishProgrammaticScroll()
        return
      }

      isProgrammaticScrollRef.current = true
      programmaticTargetTopRef.current = targetTop
      el.scrollTo({ top: targetTop, behavior: 'smooth' })
      idleTimerRef.current = window.setTimeout(finishProgrammaticScroll, 140)
      capTimerRef.current = window.setTimeout(finishProgrammaticScroll, 700)
    },
    [clearProgrammaticTimers, finishProgrammaticScroll, options.length],
  )

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    const handleScrollEnd = () => {
      if (isProgrammaticScrollRef.current) {
        finishProgrammaticScroll()
      }
    }
    el.addEventListener('scrollend', handleScrollEnd)
    return () => {
      el.removeEventListener('scrollend', handleScrollEnd)
      clearProgrammaticTimers()
    }
  }, [clearProgrammaticTimers, finishProgrammaticScroll])

  useEffect(() => {
    const isExternalChange = value !== lastEmittedRef.current
    if (!initializedRef.current) {
      initializedRef.current = true
      lastEmittedRef.current = value
      scrollToIndex(selectedIndex, true)
      return
    }

    // Never hijack scroll with el.scrollTo when the update originated from the user's own scroll
    if (!isExternalChange) return

    lastEmittedRef.current = value
    scrollToIndex(selectedIndex, false)
  }, [selectedIndex, options.length, value, scrollToIndex])

  const handleScroll = () => {
    const el = listRef.current
    if (!el || options.length === 0) return

    if (isProgrammaticScrollRef.current) {
      const targetTop = programmaticTargetTopRef.current
      if (targetTop !== null && Math.abs(el.scrollTop - targetTop) <= 1) {
        finishProgrammaticScroll()
        return
      }
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current)
      }
      idleTimerRef.current = window.setTimeout(finishProgrammaticScroll, 140)
      return
    }

    const idx = Math.max(0, Math.min(options.length - 1, Math.round(el.scrollTop / ITEM_HEIGHT)))
    const candidate = options[idx]
    if (candidate && candidate.value !== lastEmittedRef.current) {
      lastEmittedRef.current = candidate.value
      onChange(candidate.value)
    }
  }

  const selectIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(options.length - 1, idx))
    const option = options[clamped]
    if (!option) return
    scrollToIndex(clamped, false)
    if (option.value !== lastEmittedRef.current) {
      lastEmittedRef.current = option.value
      onChange(option.value)
    }
  }

  const handleUserInteract = () => {
    if (isProgrammaticScrollRef.current) {
      finishProgrammaticScroll()
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      selectIndex(selectedIndex - 1)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      selectIndex(selectedIndex + 1)
    }
  }

  return (
    <div
      ref={listRef}
      role="listbox"
      tabIndex={0}
      aria-label={ariaLabel}
      onScroll={handleScroll}
      onWheel={handleUserInteract}
      onTouchStart={handleUserInteract}
      onPointerDown={handleUserInteract}
      onKeyDown={handleKeyDown}
      style={{ height: `${ITEM_HEIGHT * VISIBLE_ROWS}px` }}
      className={`no-scrollbar relative snap-y snap-mandatory overflow-y-auto overscroll-contain focus:outline-none focus-visible:ring-1 focus-visible:ring-[#5B7B6F]/40 focus-visible:rounded-lg ${className}`}
    >
      <div style={{ height: `${PAD_HEIGHT}px` }} aria-hidden="true" />
      {options.map((opt, idx) => {
        const isSelected = idx === selectedIndex
        const distance = Math.abs(idx - selectedIndex)
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="option"
            aria-selected={isSelected}
            tabIndex={-1}
            onClick={() => selectIndex(idx)}
            style={{ height: `${ITEM_HEIGHT}px` }}
            className={`flex w-full snap-center items-center justify-center text-[13.5px] tabular-nums transition-colors select-none focus:outline-none ${
              isSelected
                ? 'font-semibold text-[#232220]'
                : distance === 1
                  ? 'text-[#78756E] hover:text-[#232220]'
                  : 'text-[#BDBAB2] hover:text-[#78756E]'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
      <div style={{ height: `${PAD_HEIGHT}px` }} aria-hidden="true" />
    </div>
  )
}
