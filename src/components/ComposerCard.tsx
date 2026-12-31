import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'
import { useI18n } from '../i18n/I18nContext'
import {
  MOOD_LIST,
  type ComposeMode,
  type MoodLevel,
  type TodoPriority,
  type TodoRepeat,
} from '../types/sheetlog'
import { formatSlashDate, getNowDateTime } from '../utils/date'
import { cleanTagName } from '../utils/tags'
import { DateTimePopover } from './DateTimePopover'
import { MoodIcon } from './MoodIcons'
import { DueDateChip, PriorityChip, RepeatChip } from './TodoMetaChips'

interface ComposerCardProps {
  today: string
  availableTags: string[]
  topTags: string[]
  initialDate?: string
  initialMode?: ComposeMode
  onResetDate?: () => void
  onAddCustomTag: (tag: string) => void | boolean
  onSubmitDiary: (data: {
    date: string
    time: string
    mood: MoodLevel | null
    tags: string[]
    body: string
  }) => Promise<void>
  onSubmitTodo: (data: {
    createdAt: string
    priority?: TodoPriority | null
    dueDate?: string | null
    repeat?: TodoRepeat | null
    tags: string[]
    content: string
  }) => Promise<void>
}

export function ComposerCard({
  today,
  availableTags,
  topTags,
  initialDate,
  initialMode = 'diary',
  onResetDate,
  onAddCustomTag,
  onSubmitDiary,
  onSubmitTodo,
}: ComposerCardProps) {
  const { lang, t } = useI18n()
  const tagListboxId = useId()
  const [mode, setMode] = useState<ComposeMode>(initialMode)
  const [date, setDate] = useState<string>(() => initialDate || getNowDateTime().date)
  const [time, setTime] = useState<string>(() => getNowDateTime().time)
  const [isManualTime, setIsManualTime] = useState<boolean>(() => Boolean(initialDate))
  const [datePopoverOpen, setDatePopoverOpen] = useState(false)

  const [body, setBody] = useState('')
  const [mood, setMood] = useState<MoodLevel | null>(null)
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [tagSuggestOpen, setTagSuggestOpen] = useState(false)
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(0)

  // ToDo 1-tap optional fields (hidden in diary mode)
  const [priority, setPriority] = useState<TodoPriority | null>(null)
  const [dueDate, setDueDate] = useState<string | null>(null)
  const [repeat, setRepeat] = useState<TodoRepeat | null>(null)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [justSavedLabel, setJustSavedLabel] = useState<string | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const dateTriggerRef = useRef<HTMLButtonElement | null>(null)
  const tagBoxRef = useRef<HTMLDivElement | null>(null)
  const tagInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (isManualTime) return
    const timer = window.setInterval(() => {
      const now = getNowDateTime()
      setDate(now.date)
      setTime(now.time)
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [isManualTime])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 92), 280)}px`
  }, [body])

  useEffect(() => {
    if (initialDate && typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches) {
      textareaRef.current?.focus()
    }
  }, [initialDate])

  useEffect(() => {
    if (!tagSuggestOpen) return
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (tagBoxRef.current?.contains(target)) return
      setTagSuggestOpen(false)
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
    }
  }, [tagSuggestOpen])

  const handleVoiceTranscript = useCallback((transcript: string) => {
    setBody((prev) => {
      if (!prev.trim()) return transcript
      const needsSpace = !prev.endsWith('\n') && !prev.endsWith(' ') && !prev.endsWith('　')
      return `${prev}${needsSpace ? ' ' : ''}${transcript}`
    })
  }, [])

  const speech = useSpeechRecognition(handleVoiceTranscript)

  const resetToNow = () => {
    const now = getNowDateTime()
    setDate(now.date)
    setTime(now.time)
    setIsManualTime(false)
    setDatePopoverOpen(false)
    onResetDate?.()
  }

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    )
  }

  const selectOrCreateTag = (raw: string) => {
    const cleaned = cleanTagName(raw)
    if (!cleaned) return
    if (!availableTags.includes(cleaned)) {
      onAddCustomTag(cleaned)
    }
    setSelectedTags((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]))
    setTagInput('')
    setActiveSuggestIdx(0)
  }

  const handlePickSuggestion = (tag: string) => {
    if (selectedTags.includes(tag)) {
      toggleTag(tag)
      setTagInput('')
      setActiveSuggestIdx(0)
    } else {
      selectOrCreateTag(tag)
    }
  }

  // Tags outside the top 5 that are currently selected
  const extraSelectedTags = useMemo(
    () => selectedTags.filter((tag) => !topTags.includes(tag)),
    [selectedTags, topTags],
  )

  const cleanedQuery = cleanTagName(tagInput)

  const tagSuggestions = useMemo(() => {
    const q = cleanedQuery.toLowerCase()
    if (!q) {
      // When focused with empty query, suggest all tags beyond the top 5 buttons
      return availableTags.filter((t) => !topTags.includes(t) && !selectedTags.includes(t))
    }
    const prefixMatches: string[] = []
    const substringMatches: string[] = []
    for (const tag of availableTags) {
      const lower = tag.toLowerCase()
      if (lower.startsWith(q)) {
        prefixMatches.push(tag)
      } else if (lower.includes(q)) {
        substringMatches.push(tag)
      }
    }
    return [...prefixMatches, ...substringMatches]
  }, [availableTags, topTags, selectedTags, cleanedQuery])

  const canCreateNewTag = Boolean(
    cleanedQuery &&
      !availableTags.some((t) => t.toLowerCase() === cleanedQuery.toLowerCase()),
  )

  const showSuggestDropdown = tagSuggestOpen && (tagSuggestions.length > 0 || canCreateNewTag)
  const totalSuggestOptions = tagSuggestions.length + (canCreateNewTag ? 1 : 0)
  const safeSuggestIdx = totalSuggestOptions > 0 ? Math.min(activeSuggestIdx, totalSuggestOptions - 1) : 0
  const activeOptionId =
    showSuggestDropdown && totalSuggestOptions > 0
      ? `${tagListboxId}-opt-${safeSuggestIdx}`
      : undefined

  const handleTagInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return

    if (e.key === 'Escape') {
      setTagSuggestOpen(false)
      tagInputRef.current?.blur()
      return
    }
    if (e.key === 'ArrowDown' && showSuggestDropdown && totalSuggestOptions > 0) {
      e.preventDefault()
      setActiveSuggestIdx((i) => (i + 1) % totalSuggestOptions)
      return
    }
    if (e.key === 'ArrowUp' && showSuggestDropdown && totalSuggestOptions > 0) {
      e.preventDefault()
      setActiveSuggestIdx((i) => (i - 1 + totalSuggestOptions) % totalSuggestOptions)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (showSuggestDropdown && safeSuggestIdx < tagSuggestions.length) {
        handlePickSuggestion(tagSuggestions[safeSuggestIdx])
        return
      }
      if (cleanedQuery) {
        selectOrCreateTag(cleanedQuery)
      }
    }
  }

  const handleSubmit = async () => {
    const trimmed = body.trim()
    if (!trimmed || isSubmitting) return

    if (speech.isListening) {
      speech.stop()
    }

    setIsSubmitting(true)
    try {
      const effective = isManualTime ? { date, time } : getNowDateTime()
      if (mode === 'diary') {
        await onSubmitDiary({
          date: effective.date,
          time: effective.time,
          mood,
          tags: selectedTags,
          body: trimmed,
        })
        setJustSavedLabel(t.home.savedDiary)
      } else {
        await onSubmitTodo({
          createdAt: `${effective.date} ${effective.time}`,
          priority,
          dueDate,
          repeat,
          tags: selectedTags,
          content: trimmed,
        })
        setJustSavedLabel(t.home.savedTodo)
      }

      setBody('')
      setSelectedTags([])
      setTagInput('')
      setTagSuggestOpen(false)
      if (mode === 'todo') {
        setPriority(null)
        setDueDate(null)
        setRepeat(null)
      } else {
        setMood(null)
      }
      resetToNow()
      window.setTimeout(() => setJustSavedLabel(null), 1800)

      if (typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches) {
        window.requestAnimationFrame(() => {
          textareaRef.current?.focus()
        })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      (e.metaKey || e.ctrlKey) &&
      e.key === 'Enter' &&
      !e.nativeEvent.isComposing &&
      e.keyCode !== 229
    ) {
      e.preventDefault()
      void handleSubmit()
    }
  }

  const canSubmit = Boolean(body.trim()) && !isSubmitting
  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent)

  return (
    <section aria-label={lang === 'en' ? 'Entry composer' : '記録入力'} className="paper-card px-5 pt-4 pb-5">
      {/* Top Row: Calendar + YYYY/MM/DD HH:mm ∨ (single-screen dial popover) + pill '今' button */}
      <div className="flex items-center justify-between gap-2 border-b border-[#F0EEE7] pb-3">
        <div className="relative">
          <button
            ref={dateTriggerRef}
            type="button"
            onClick={() => setDatePopoverOpen((v) => !v)}
            aria-expanded={datePopoverOpen}
            aria-haspopup="dialog"
            className="inline-flex items-center gap-1.5 rounded-lg py-0.5 text-[13.5px] font-medium text-[#5B5852] transition-colors hover:text-[#232220] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35"
            title={lang === 'en' ? 'Tap to change date & time' : 'タップして日時を変更'}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-[#8A877F]"
              aria-hidden="true"
            >
              <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
              <path d="M8 3.5V6.5M16 3.5V6.5M3.5 10h17" />
            </svg>
            <span className="tabular-nums">
              {formatSlashDate(date)} {time}
            </span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`text-[#A5A29A] transition-transform ${datePopoverOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          <DateTimePopover
            open={datePopoverOpen}
            date={date}
            time={time}
            today={today}
            triggerRef={dateTriggerRef}
            onChangeDate={(nextDate) => {
              setDate(nextDate)
              setIsManualTime(true)
            }}
            onChangeTime={(nextTime) => {
              setTime(nextTime)
              setIsManualTime(true)
            }}
            onClose={() => setDatePopoverOpen(false)}
          />
        </div>

        <div className="flex items-center gap-2.5">
          {justSavedLabel && (
            <span className="text-[11.5px] text-[#5B7B6F]">{justSavedLabel}</span>
          )}
          <button
            type="button"
            onClick={resetToNow}
            className={`rounded-full px-3 py-1 text-[12px] leading-none transition-colors focus:outline-none ${
              isManualTime
                ? 'bg-[#EEF3F1] font-medium text-[#5B7B6F] hover:bg-[#E1ECE8]'
                : 'bg-[#EFEDE7] text-[#78756E] hover:bg-[#E6E3DB] hover:text-[#232220]'
            }`}
          >
            {t.common.now}
          </button>
        </div>
      </div>

      {/* Direct-on-paper writing surface + soft warm circle mic button */}
      <div className="relative mt-3">
        <textarea
          ref={textareaRef}
          id="logpia-composer-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={3}
          maxLength={10000}
          placeholder={
            mode === 'diary' ? t.composer.diaryPlaceholder : t.composer.todoPlaceholder
          }
          className="w-full resize-none border-0 bg-transparent px-0 py-1 pr-10 text-[15px] leading-[1.75] text-[#232220] placeholder:text-[#B0ADA5] focus:outline-none"
        />

        {speech.isSupported && (
          <button
            type="button"
            onClick={speech.toggle}
            aria-label={speech.isListening ? t.composer.voiceStop : t.composer.voiceStart}
            title={speech.isListening ? t.composer.voiceListening : t.composer.voiceStart}
            className={`absolute right-0 bottom-1.5 flex h-8 w-8 items-center justify-center rounded-full transition-colors focus:outline-none ${
              speech.isListening
                ? 'voice-pulse bg-[#5B7B6F] text-white'
                : 'bg-[#F1EFE9] text-[#8A877F] hover:bg-[#E7E4DC] hover:text-[#232220]'
            }`}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0" />
              <path d="M12 18v3" />
            </svg>
          </button>
        )}
      </div>

      {/* Mode switch & smart tag row */}
      <div className="mt-2 border-t border-[#F0EEE7] pt-3.5">
        <div
          role="tablist"
          aria-label={lang === 'en' ? 'Entry mode' : '記録モード切替'}
          className="relative grid h-9 grid-cols-2 rounded-[10px] bg-[#F4F2EC] p-[3px]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] bottom-[3px] left-[3px] w-[calc(50%-3px)] rounded-[8px] bg-white shadow-[0_1px_2px_rgba(35,34,32,0.05)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: mode === 'diary' ? 'translateX(0%)' : 'translateX(100%)',
            }}
          />
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'diary'}
            onClick={() => setMode('diary')}
            className={`relative z-10 text-[12.5px] transition-colors focus:outline-none ${
              mode === 'diary' ? 'font-medium text-[#232220]' : 'text-[#8A877F] hover:text-[#232220]'
            }`}
          >
            {t.composer.modeDiary}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'todo'}
            onClick={() => setMode('todo')}
            className={`relative z-10 text-[12.5px] transition-colors focus:outline-none ${
              mode === 'todo' ? 'font-medium text-[#232220]' : 'text-[#8A877F] hover:text-[#232220]'
            }`}
          >
            {t.composer.modeTodo}
          </button>
        </div>

        {/* Tags: Top 5 most-used direct buttons + extra selected pills + inline type-to-suggest input */}
        <div ref={tagBoxRef} className="relative mt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {topTags.map((tag) => {
              const active = selectedTags.includes(tag)
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTag(tag)}
                  className={`inline-flex h-7 items-center rounded-full border px-2.5 text-[12px] leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35 ${
                    active
                      ? 'border-[#5B7B6F]/60 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                      : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1] hover:text-[#232220]'
                  }`}
                >
                  #{tag}
                </button>
              )
            })}

            {extraSelectedTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                title={lang === 'en' ? `Remove #${tag}` : `#${tag} を外す`}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-[#5B7B6F]/60 bg-[#EEF3F1] px-2.5 text-[12px] font-medium leading-none text-[#3F5C51] transition-colors hover:bg-[#E1ECE8] focus:outline-none"
              >
                <span>#{tag}</span>
                <span className="text-[11px] text-[#6F8E82]" aria-hidden="true">
                  ×
                </span>
              </button>
            ))}

            <div className="relative inline-flex items-center">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 text-[11.5px] text-[#B0ADA5]"
              >
                #
              </span>
              <input
                ref={tagInputRef}
                type="text"
                role="combobox"
                value={tagInput}
                onFocus={() => {
                  setTagSuggestOpen(true)
                  setActiveSuggestIdx(0)
                }}
                onChange={(e) => {
                  setTagInput(e.target.value)
                  setTagSuggestOpen(true)
                  setActiveSuggestIdx(0)
                }}
                onKeyDown={handleTagInputKeyDown}
                placeholder={lang === 'en' ? 'Add tag…' : 'タグを入力…'}
                maxLength={20}
                aria-label={lang === 'en' ? 'Type or search tags' : 'タグを入力または検索'}
                aria-expanded={showSuggestDropdown}
                aria-controls={tagListboxId}
                aria-activedescendant={activeOptionId}
                aria-autocomplete="list"
                className="h-7 w-[112px] rounded-full border border-[#E6E3DA] bg-[#FAF9F5] pr-2.5 pl-5 text-[12px] text-[#232220] placeholder:text-[#B0ADA5] transition-[width,border-color,background-color] duration-150 focus:w-[144px] focus:border-[#5B7B6F]/60 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {showSuggestDropdown && (
            <div
              id={tagListboxId}
              role="listbox"
              aria-label={lang === 'en' ? 'Tag suggestions' : 'タグ候補'}
              className="popover-enter absolute left-0 top-full z-40 mt-1.5 max-h-52 w-[240px] max-w-full overflow-y-auto rounded-[12px] border border-[#E6E3DA] bg-white py-1 shadow-[0_10px_28px_rgba(35,34,32,0.1)]"
            >
              {tagSuggestions.map((tag, idx) => {
                const alreadySelected = selectedTags.includes(tag)
                const highlighted = idx === safeSuggestIdx
                return (
                  <button
                    key={tag}
                    id={`${tagListboxId}-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={highlighted}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handlePickSuggestion(tag)}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[12.5px] transition-colors ${
                      highlighted
                        ? 'bg-[#F4F2EC] text-[#232220]'
                        : 'text-[#5B5852] hover:bg-[#FAF9F5]'
                    }`}
                  >
                    <span>#{tag}</span>
                    {alreadySelected && (
                      <span className="text-[11px] text-[#5B7B6F]">
                        {lang === 'en' ? 'Selected' : '選択中'}
                      </span>
                    )}
                  </button>
                )
              })}

              {canCreateNewTag && (
                <button
                  id={`${tagListboxId}-opt-${tagSuggestions.length}`}
                  type="button"
                  role="option"
                  aria-selected={safeSuggestIdx === tagSuggestions.length}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectOrCreateTag(cleanedQuery)}
                  className={`flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-[12.5px] font-medium text-[#5B7B6F] transition-colors ${
                    tagSuggestions.length > 0 ? 'border-t border-[#F0EEE7]' : ''
                  } ${
                    safeSuggestIdx === tagSuggestions.length
                      ? 'bg-[#EEF3F1]'
                      : 'hover:bg-[#FAF9F5]'
                  }`}
                >
                  <span>
                    {lang === 'en' ? `+ Add "#${cleanedQuery}"` : `+ 「#${cleanedQuery}」を追加`}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* ToDo mode: instant 1-tap Due Date, Priority, & Repeat rows */}
        {mode === 'todo' && (
          <div className="mt-3 space-y-2 border-t border-[#F0EEE7] pt-3">
            <DueDateChip value={dueDate} onChange={setDueDate} today={today} />
            <PriorityChip value={priority} onChange={setPriority} />
            <RepeatChip value={repeat} onChange={setRepeat} />
          </div>
        )}
      </div>

      {/* Mood selector (Diary mode only, optional toggle) */}
      {mode === 'diary' && (
        <div className="mt-3.5" role="group" aria-label={t.moodOptionalLabel}>
          <p className="mb-1.5 text-[11px] text-[#A5A29A]">{t.moodOptionalLabel}</p>
          <div className="grid grid-cols-5 gap-1">
            {MOOD_LIST.map((m) => {
              const selected = mood === m.level
              const isBest = m.level === 5
              return (
                <button
                  key={m.level}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setMood((prev) => (prev === m.level ? null : m.level))}
                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2.5 transition-all duration-150 focus:outline-none ${
                    selected
                      ? isBest
                        ? 'bg-[#FDF0E6] text-[#B66843] shadow-[0_1px_6px_rgba(208,122,84,0.12)]'
                        : 'bg-[#F3F1EB] text-[#232220] shadow-[0_1px_4px_rgba(35,34,32,0.05)]'
                      : 'bg-transparent text-[#A5A29A] hover:bg-[#FAF9F5] hover:text-[#78756E]'
                  }`}
                >
                  <MoodIcon level={m.level} size={22} active={selected} />
                  <span
                    className={`text-[11px] leading-none ${
                      selected ? 'font-medium' : 'font-normal'
                    }`}
                  >
                    {t.moods[m.level]}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Full-width 44px Submit Bar */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={!canSubmit}
          className={`flex h-11 w-full items-center justify-center rounded-[12px] text-[13.5px] font-medium transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/40 ${
            canSubmit
              ? 'bg-[#232220] text-[#FFFFFF] hover:bg-[#353431] active:bg-[#1A1918]'
              : 'cursor-not-allowed bg-[#E9E7E0] text-[#ABA8A0]'
          }`}
        >
          {isSubmitting
            ? lang === 'en'
              ? 'Saving…'
              : '記録中…'
            : mode === 'diary'
              ? t.composer.submitDiary
              : t.composer.submitTodo}
        </button>

        <p className="mt-1.5 hidden text-right text-[11px] text-[#B5B2AA] lg:block">
          {lang === 'en'
            ? `${isMac ? '⌘ + Enter' : 'Ctrl + Enter'} to save`
            : `${isMac ? '⌘ + Enter' : 'Ctrl + Enter'} で記録`}
        </p>
      </div>
    </section>
  )
}
