import { useCallback, useEffect, useRef, useState } from 'react'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'
import {
  MOOD_LIST,
  type ComposeMode,
  type MoodLevel,
  type TodoPriority,
} from '../types/sheetlog'
import {
  addDays,
  formatDisplayDate,
  formatShortDate,
  getNowDateTime,
  getTodayDateString,
} from '../utils/date'
import { MoodIcon } from './MoodIcons'

interface ComposerCardProps {
  availableTags: string[]
  onAddCustomTag: (tag: string) => void
  onSubmitDiary: (data: {
    date: string
    time: string
    mood: MoodLevel
    tags: string[]
    body: string
  }) => Promise<void>
  onSubmitTodo: (data: {
    createdAt: string
    priority: TodoPriority
    dueDate: string
    tags: string[]
    content: string
  }) => Promise<void>
}

export function ComposerCard({
  availableTags,
  onAddCustomTag,
  onSubmitDiary,
  onSubmitTodo,
}: ComposerCardProps) {
  const [mode, setMode] = useState<ComposeMode>('diary')
  const [date, setDate] = useState<string>(() => getNowDateTime().date)
  const [time, setTime] = useState<string>(() => getNowDateTime().time)
  const [isManualTime, setIsManualTime] = useState(false)
  const [editingDateTime, setEditingDateTime] = useState(false)

  const [body, setBody] = useState('')
  const [mood, setMood] = useState<MoodLevel>(3)
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [addingTag, setAddingTag] = useState(false)
  const [newTagInput, setNewTagInput] = useState('')

  // ToDo mode fields
  const [priority, setPriority] = useState<TodoPriority>('Normal')
  const [dueDate, setDueDate] = useState<string>('') // '' means なし

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [justSavedLabel, setJustSavedLabel] = useState<string | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const newTagInputRef = useRef<HTMLInputElement | null>(null)
  const customDateInputRef = useRef<HTMLInputElement | null>(null)

  // Keep time gently ticking while user hasn't manually overridden it
  useEffect(() => {
    if (isManualTime) return
    const timer = window.setInterval(() => {
      const now = getNowDateTime()
      setDate(now.date)
      setTime(now.time)
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [isManualTime])

  // Auto-resize textarea directly on the white card surface
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 84), 260)}px`
  }, [body])

  useEffect(() => {
    if (addingTag) {
      newTagInputRef.current?.focus()
    }
  }, [addingTag])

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
    setEditingDateTime(false)
  }

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    )
  }

  const handleConfirmNewTag = () => {
    const cleaned = newTagInput.trim().replace(/,/g, '')
    if (cleaned) {
      onAddCustomTag(cleaned)
      setSelectedTags((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]))
    }
    setNewTagInput('')
    setAddingTag(false)
  }

  const handleOpenCustomDatePicker = () => {
    const el = customDateInputRef.current
    if (!el) return
    try {
      if ('showPicker' in el && typeof el.showPicker === 'function') {
        el.showPicker()
        return
      }
    } catch {
      // Fallback below for browsers without showPicker support
    }
    el.focus()
    el.click()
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
        setJustSavedLabel('記録しました')
      } else {
        await onSubmitTodo({
          createdAt: `${effective.date} ${effective.time}`,
          priority,
          dueDate: dueDate || 'なし',
          tags: selectedTags,
          content: trimmed,
        })
        setJustSavedLabel('ToDoを追加しました')
      }

      setBody('')
      setSelectedTags([])
      if (mode === 'todo') {
        setPriority('Normal')
        setDueDate('')
      } else {
        setMood(3)
      }
      resetToNow()
      window.setTimeout(() => setJustSavedLabel(null), 1800)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void handleSubmit()
    }
  }

  const todayStr = getTodayDateString()
  const tomorrowStr = addDays(todayStr, 1)
  const isCustomDateSelected = Boolean(dueDate && dueDate !== todayStr && dueDate !== tomorrowStr)
  const canSubmit = Boolean(body.trim()) && !isSubmitting

  return (
    <section aria-label="記録入力" className="paper-card px-5 pt-4 pb-5">
      {/* Top Meta Row: DateTime + Now reset */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setEditingDateTime((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md py-0.5 text-[12.5px] text-[#78756E] transition-colors hover:text-[#232220] focus:outline-none"
          title="タップして日時を変更"
        >
          <span className="tabular-nums">
            {formatDisplayDate(date)} {time}
          </span>
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`text-[#B0ADA5] transition-transform ${editingDateTime ? 'rotate-180' : ''}`}
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        <div className="flex items-center gap-2.5">
          {justSavedLabel && (
            <span className="text-[11.5px] text-[#5B7B6F]">{justSavedLabel}</span>
          )}
          <button
            type="button"
            onClick={resetToNow}
            className={`rounded-full px-2 py-0.5 text-[11.5px] transition-colors focus:outline-none ${
              isManualTime || editingDateTime
                ? 'bg-[#EEF3F1] font-medium text-[#5B7B6F]'
                : 'text-[#A5A29A] hover:bg-[#F4F2EC] hover:text-[#232220]'
            }`}
          >
            今
          </button>
        </div>
      </div>

      {/* Inline Date & Time editor (hairline divider, no nested box) */}
      {editingDateTime && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#F0EEE7] pt-2.5">
          <input
            type="date"
            value={date}
            onChange={(e) => {
              if (e.target.value) {
                setDate(e.target.value)
                setIsManualTime(true)
              }
            }}
            aria-label="日付"
            className="h-7 rounded-lg border border-[#E6E3DA] bg-white px-2 text-[12px] text-[#232220] focus:border-[#5B7B6F] focus:outline-none"
          />
          <input
            type="time"
            value={time}
            onChange={(e) => {
              if (e.target.value) {
                setTime(e.target.value)
                setIsManualTime(true)
              }
            }}
            aria-label="時刻"
            className="h-7 rounded-lg border border-[#E6E3DA] bg-white px-2 text-[12px] text-[#232220] focus:border-[#5B7B6F] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setEditingDateTime(false)}
            className="ml-auto text-[12px] font-medium text-[#5B7B6F] hover:opacity-80"
          >
            閉じる
          </button>
        </div>
      )}

      {/* Direct-on-paper writing surface (no beige box) */}
      <div className="relative mt-2.5">
        <textarea
          ref={textareaRef}
          id="sheetlog-composer-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={3}
          placeholder={
            mode === 'diary'
              ? 'いまの気持ちや出来事を、ひとこと書き留める…'
              : 'やることを書き留める…'
          }
          className="w-full resize-none border-0 bg-transparent px-0 py-1 pr-8 text-[15px] leading-[1.75] text-[#232220] placeholder:text-[#B0ADA5] focus:outline-none"
        />

        {speech.isSupported && (
          <button
            type="button"
            onClick={speech.toggle}
            aria-label={speech.isListening ? '音声入力を停止' : '音声で入力する'}
            title={speech.isListening ? '音声入力中（タップで停止）' : '音声入力'}
            className={`absolute right-0 bottom-1.5 flex h-7 w-7 items-center justify-center rounded-full transition-colors focus:outline-none ${
              speech.isListening
                ? 'voice-pulse bg-[#5B7B6F] text-white'
                : 'text-[#B0ADA5] hover:bg-[#F4F2EC] hover:text-[#232220]'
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

      {/* Hairline divider before mode & tag controls */}
      <div className="mt-2 border-t border-[#F0EEE7] pt-3.5">
        {/* Slim 36px Segmented Switch: 日記 | ToDo */}
        <div
          role="tablist"
          aria-label="記録モード切替"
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
            日記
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
            ToDo
          </button>
        </div>

        {/* Single-line horizontal scrollable tag strip (h-7 = 28px, delicate 12px text) */}
        <div className="no-scrollbar mt-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5">
          {availableTags.map((tag) => {
            const active = selectedTags.includes(tag)
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[12px] leading-none transition-colors focus:outline-none ${
                  active
                    ? 'border-[#5B7B6F]/60 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                    : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1] hover:text-[#232220]'
                }`}
              >
                #{tag}
              </button>
            )
          })}

          {addingTag ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleConfirmNewTag()
              }}
              className="inline-flex shrink-0 items-center"
            >
              <input
                ref={newTagInputRef}
                type="text"
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onBlur={handleConfirmNewTag}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setNewTagInput('')
                    setAddingTag(false)
                  }
                }}
                placeholder="タグ名"
                maxLength={20}
                className="h-7 w-24 rounded-full border border-[#5B7B6F] bg-white px-2.5 text-[12px] text-[#232220] placeholder:text-[#B0ADA5] focus:outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingTag(true)}
              className="inline-flex h-7 shrink-0 items-center rounded-full border border-dashed border-[#D6D3C9] px-2.5 text-[12px] leading-none text-[#8A877F] transition-colors hover:border-[#5B7B6F] hover:text-[#5B7B6F] focus:outline-none"
            >
              + タグ
            </button>
          )}
        </div>
      </div>

      {/* Hairline divider before Mood or ToDo options */}
      <div className="mt-3 border-t border-[#F0EEE7] pt-3.5">
        {mode === 'diary' ? (
          /* Clean 5-stage Mood Selector (transparent idle, subtle paper tint on active) */
          <div role="radiogroup" aria-label="気分を選択" className="grid grid-cols-5 gap-1">
            {MOOD_LIST.map((m) => {
              const selected = mood === m.level
              const isBest = m.level === 5
              return (
                <button
                  key={m.level}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setMood(m.level)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-[10px] border py-2 transition-colors focus:outline-none ${
                    selected
                      ? isBest
                        ? 'border-[#F1D8C5] bg-[#FDF0E6] text-[#B66843]'
                        : 'border-[#E3E0D6] bg-[#F3F1EB] text-[#232220]'
                      : 'border-transparent bg-transparent text-[#A5A29A] hover:bg-[#FAF9F5] hover:text-[#78756E]'
                  }`}
                >
                  <MoodIcon level={m.level} size={22} active={selected} />
                  <span
                    className={`text-[11px] leading-none ${
                      selected ? 'font-medium' : 'font-normal'
                    }`}
                  >
                    {m.label}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          /* Flat 2-row ToDo options directly on paper (no inner box, no native date input chrome) */
          <div className="space-y-2.5">
            {/* Row 1: Priority */}
            <div className="flex items-center gap-3">
              <span className="w-8 shrink-0 text-[11.5px] text-[#8A877F]">優先</span>
              <div className="flex items-center gap-1.5">
                {(['Normal', 'Must'] as const).map((p) => {
                  const active = priority === p
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`inline-flex h-7 items-center rounded-full border px-3 text-[12px] transition-colors focus:outline-none ${
                        active
                          ? p === 'Must'
                            ? 'border-[#E9CFC2] bg-[#FBF1EC] font-medium text-[#B26045]'
                            : 'border-[#DEDAD0] bg-[#F3F1EB] font-medium text-[#232220]'
                          : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
                      }`}
                    >
                      {p}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Row 2: Due date with custom '日付を選ぶ' chip */}
            <div className="flex items-center gap-3">
              <span className="w-8 shrink-0 text-[11.5px] text-[#8A877F]">期限</span>
              <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setDueDate('')}
                  className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[12px] transition-colors focus:outline-none ${
                    dueDate === ''
                      ? 'border-[#DEDAD0] bg-[#F3F1EB] font-medium text-[#232220]'
                      : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
                  }`}
                >
                  なし
                </button>
                <button
                  type="button"
                  onClick={() => setDueDate(todayStr)}
                  className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[12px] transition-colors focus:outline-none ${
                    dueDate === todayStr
                      ? 'border-[#5B7B6F]/55 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                      : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
                  }`}
                >
                  今日
                </button>
                <button
                  type="button"
                  onClick={() => setDueDate(tomorrowStr)}
                  className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[12px] transition-colors focus:outline-none ${
                    dueDate === tomorrowStr
                      ? 'border-[#5B7B6F]/55 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                      : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
                  }`}
                >
                  明日
                </button>

                {/* Custom chip button replacing raw native <input type="date"> */}
                <div className="relative inline-flex shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenCustomDatePicker}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] transition-colors focus:outline-none ${
                      isCustomDateSelected
                        ? 'border-[#5B7B6F]/55 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                        : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1] hover:text-[#232220]'
                    }`}
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
                      <path d="M8 3.5V6.5M16 3.5V6.5M3.5 10h17" />
                    </svg>
                    <span className="tabular-nums">
                      {isCustomDateSelected ? formatShortDate(dueDate) : '日付を選ぶ'}
                    </span>
                  </button>
                  <input
                    ref={customDateInputRef}
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    aria-label="期限の日付を選ぶ"
                    tabIndex={-1}
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Full-width 44px Submit Bar */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={!canSubmit}
          className={`flex h-11 w-full items-center justify-center gap-2 rounded-[12px] text-[13.5px] font-medium transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/40 ${
            canSubmit
              ? 'bg-[#232220] text-[#FFFFFF] hover:bg-[#353431] active:bg-[#1A1918]'
              : 'cursor-not-allowed bg-[#E9E7E0] text-[#ABA8A0]'
          }`}
        >
          <span>{isSubmitting ? '記録中…' : '記録する'}</span>
          {canSubmit && (
            <kbd className="hidden rounded border border-white/20 px-1.5 py-0.5 font-sans text-[10px] font-normal text-white/70 sm:inline">
              ⌘↵
            </kbd>
          )}
        </button>
      </div>
    </section>
  )
}
