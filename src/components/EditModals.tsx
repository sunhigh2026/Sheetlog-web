import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/I18nContext'
import {
  MOOD_LIST,
  type DiaryEntry,
  type MoodLevel,
  type TodoItem,
  type TodoPriority,
  type TodoRepeat,
} from '../types/sheetlog'
import { formatSlashDate } from '../utils/date'
import { DateTimePopover } from './DateTimePopover'
import { MoodIcon } from './MoodIcons'
import { DueDateChip, PriorityChip, RepeatChip } from './TodoMetaChips'

interface EditDiaryModalProps {
  entry: DiaryEntry
  today: string
  availableTags: string[]
  onSave: (patch: {
    date: string
    time: string
    mood: MoodLevel | null
    tags: string[]
    body: string
    dateUnknown?: boolean
  }) => Promise<void>
  onDelete: (id: string) => void
  onConvertToTodo: (entry: DiaryEntry) => Promise<void>
  onClose: () => void
}

export function EditDiaryModal({
  entry,
  today,
  availableTags,
  onSave,
  onDelete,
  onConvertToTodo,
  onClose,
}: EditDiaryModalProps) {
  const { lang, t } = useI18n()
  const [dateUnknown, setDateUnknown] = useState(Boolean(entry.dateUnknown || !entry.date))
  const [date, setDate] = useState(entry.date || today)
  const [time, setTime] = useState(entry.time || '09:00')
  const [datePopoverOpen, setDatePopoverOpen] = useState(false)
  const dateTriggerRef = useRef<HTMLButtonElement | null>(null)
  const [mood, setMood] = useState<MoodLevel | null>(entry.mood ?? null)
  const [tags, setTags] = useState<string[]>(entry.tags)
  const [body, setBody] = useState(entry.body)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Bubble-phase Escape closes modal; inner popovers intercept Escape in capture phase first
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  const toggleTag = (tag: string) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))
  }

  const handleSave = async () => {
    if (!body.trim() || saving) return
    setSaving(true)
    try {
      await onSave({
        date: dateUnknown ? '' : date,
        time: dateUnknown ? '' : time,
        dateUnknown,
        mood,
        tags,
        body: body.trim(),
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const handleConvert = async () => {
    if (saving) return
    setSaving(true)
    try {
      await onConvertToTodo({
        ...entry,
        date: dateUnknown ? '' : date,
        time: dateUnknown ? '' : time,
        dateUnknown: dateUnknown || undefined,
        mood,
        tags,
        body: body.trim() || entry.body,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const tagPool = Array.from(new Set([...availableTags, ...tags]))

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-[#232220]/30 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.edit.editDiaryTitle}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="paper-card popover-enter w-full max-w-[520px] rounded-t-[24px] rounded-b-none p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:my-auto sm:rounded-[18px] sm:pb-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-medium text-[#232220]">{t.edit.editDiaryTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#A5A29A] hover:bg-[#F4F3EE] hover:text-[#232220]"
            aria-label={t.common.close}
          >
            ✕
          </button>
        </div>

        <div className="relative mt-3 inline-block">
          <button
            ref={dateTriggerRef}
            type="button"
            onClick={() => setDatePopoverOpen((v) => !v)}
            aria-expanded={datePopoverOpen}
            aria-haspopup="dialog"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3DA] bg-[#FAF9F5] px-2.5 py-1.5 text-[13px] font-medium text-[#5B5852] transition-colors hover:border-[#CFCBC1] hover:text-[#232220]"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-[#8A877F]">
              <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
              <path d="M8 3.5V6.5M16 3.5V6.5M3.5 10h17" />
            </svg>
            <span className="tabular-nums">
              {dateUnknown
                ? lang === 'en'
                  ? 'No date (tap to set)'
                  : '日付未設定（タップして日時を設定）'
                : `${formatSlashDate(date)} ${time}`}
            </span>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={`text-[#A5A29A] transition-transform ${datePopoverOpen ? 'rotate-180' : ''}`}>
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
              setDateUnknown(false)
              setDate(nextDate)
            }}
            onChangeTime={(nextTime) => {
              setDateUnknown(false)
              setTime(nextTime)
            }}
            onConfirm={(confirmedDate, confirmedTime) => {
              setDateUnknown(false)
              setDate(confirmedDate)
              setTime(confirmedTime)
            }}
            onClose={() => setDatePopoverOpen(false)}
          />
        </div>

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
          maxLength={10000}
          className="mt-3 w-full resize-y rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] p-3 text-[14.5px] leading-[1.7] text-[#232220] focus:border-[#5B7B6F] focus:bg-white focus:outline-none"
        />

        <div className="mt-3">
          <p className="mb-1.5 text-[11px] text-[#8A877F]">{t.moodOptionalLabel}</p>
          <div className="grid grid-cols-5 gap-1" role="group" aria-label={t.moodOptionalLabel}>
          {MOOD_LIST.map((m) => {
            const selected = mood === m.level
            return (
              <button
                key={m.level}
                type="button"
                aria-pressed={selected}
                onClick={() => setMood(selected ? null : m.level)}
                className={`flex flex-col items-center gap-1 rounded-2xl py-2 text-[10.5px] transition-colors ${
                  selected
                    ? m.level === 5
                      ? 'bg-[#FDF0E6] font-medium text-[#B66843]'
                      : 'bg-[#F3F1EB] font-medium text-[#232220]'
                    : 'bg-transparent text-[#A5A29A] hover:bg-[#FAF9F5]'
                }`}
              >
                <MoodIcon level={m.level} size={20} active={selected} />
                <span>{t.moods[m.level]}</span>
              </button>
            )
          })}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {tagPool.map((tag) => {
            const active = tags.includes(tag)
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`inline-flex h-7 items-center rounded-full border px-2.5 text-[11.5px] transition-colors ${
                  active
                    ? 'border-[#5B7B6F]/60 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                    : 'border-[#E6E3DA] bg-white text-[#78756E]'
                }`}
              >
                #{tag}
              </button>
            )
          })}
        </div>

        {confirmDelete ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECD7C9] bg-[#FDF6F0] px-3.5 py-2.5 text-[12.5px] text-[#8E5332]">
            <span>{lang === 'en' ? 'Delete this entry?' : 'この日記を削除しますか？'}</span>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg px-2.5 py-1 text-[12px] text-[#78756E] hover:bg-white/80"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(entry.id)
                  onClose()
                }}
                className="rounded-lg bg-[#B85D4B] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#A04E3E]"
              >
                {t.common.delete}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0EEE7] pt-3.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleConvert()}
                disabled={saving}
                className="rounded-lg border border-[#E6E3DA] bg-white px-2.5 py-1.5 text-[12px] text-[#5B5852] transition-colors hover:bg-[#FAF9F5] hover:text-[#232220]"
              >
                {t.diary.convertToTodo}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="rounded-lg px-2.5 py-1.5 text-[12px] text-[#B85D4B] transition-colors hover:bg-[#FDF6F3]"
              >
                {t.common.delete}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E6E3DA] px-3.5 py-2 text-[13px] text-[#78756E] hover:bg-[#FAF9F5]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!body.trim() || saving}
                className="rounded-xl bg-[#232220] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#353431] disabled:bg-[#C9C6BE]"
              >
                {saving ? (lang === 'en' ? 'Saving…' : '保存中…') : t.common.save}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

interface EditTodoModalProps {
  item: TodoItem
  today: string
  availableTags: string[]
  onSave: (patch: {
    content: string
    priority: TodoPriority | null
    dueDate: string | null
    repeat: TodoRepeat | null
    tags: string[]
  }) => Promise<void>
  onDelete: (id: string) => void
  onConvertToDiary: (item: TodoItem) => Promise<void>
  onClose: () => void
}

export function EditTodoModal({
  item,
  today,
  availableTags,
  onSave,
  onDelete,
  onConvertToDiary,
  onClose,
}: EditTodoModalProps) {
  const { lang, t } = useI18n()
  const [content, setContent] = useState(item.content)
  const [priority, setPriority] = useState<TodoPriority | null>(item.priority ?? null)
  const [dueDate, setDueDate] = useState<string | null>(item.dueDate ?? null)
  const [repeat, setRepeat] = useState<TodoRepeat | null>(item.repeat ?? null)
  const [tags, setTags] = useState<string[]>(item.tags)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Bubble-phase Escape closes modal; inner popovers intercept Escape in capture phase first
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  const toggleTag = (tag: string) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))
  }

  const handleSave = async () => {
    if (!content.trim() || saving) return
    setSaving(true)
    try {
      await onSave({
        content: content.trim(),
        priority,
        dueDate,
        repeat,
        tags,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const handleConvert = async () => {
    if (saving) return
    setSaving(true)
    try {
      await onConvertToDiary({
        ...item,
        content: content.trim() || item.content,
        priority,
        dueDate,
        repeat,
        tags,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const tagPool = Array.from(new Set([...availableTags, ...tags]))

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-[#232220]/30 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.edit.editTodoTitle}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="paper-card popover-enter w-full max-w-[480px] rounded-t-[24px] rounded-b-none p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:my-auto sm:rounded-[18px] sm:pb-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-medium text-[#232220]">{t.edit.editTodoTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#A5A29A] hover:bg-[#F4F3EE] hover:text-[#232220]"
            aria-label={t.common.close}
          >
            ✕
          </button>
        </div>

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={3}
          maxLength={10000}
          className="mt-3 w-full resize-none rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] p-3 text-[14.5px] leading-[1.6] text-[#232220] focus:border-[#5B7B6F] focus:bg-white focus:outline-none"
        />

        <div className="mt-3 space-y-2">
          <DueDateChip value={dueDate} onChange={setDueDate} today={today} popoverDirection="up" />
          <PriorityChip value={priority} onChange={setPriority} />
          <RepeatChip value={repeat} onChange={setRepeat} />
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {tagPool.map((tag) => {
            const active = tags.includes(tag)
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`inline-flex h-7 items-center rounded-full border px-2.5 text-[11.5px] transition-colors ${
                  active
                    ? 'border-[#5B7B6F]/60 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                    : 'border-[#E6E3DA] bg-white text-[#78756E]'
                }`}
              >
                #{tag}
              </button>
            )
          })}
        </div>

        {confirmDelete ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECD7C9] bg-[#FDF6F0] px-3.5 py-2.5 text-[12.5px] text-[#8E5332]">
            <span>{lang === 'en' ? 'Delete this ToDo?' : 'このToDoを削除しますか？'}</span>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg px-2.5 py-1 text-[12px] text-[#78756E] hover:bg-white/80"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(item.id)
                  onClose()
                }}
                className="rounded-lg bg-[#B85D4B] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#A04E3E]"
              >
                {t.common.delete}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0EEE7] pt-3.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleConvert()}
                disabled={saving}
                className="rounded-lg border border-[#E6E3DA] bg-white px-2.5 py-1.5 text-[12px] text-[#5B5852] transition-colors hover:bg-[#FAF9F5] hover:text-[#232220]"
              >
                {t.todo.convertToDiary}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="rounded-lg px-2.5 py-1.5 text-[12px] text-[#B85D4B] transition-colors hover:bg-[#FDF6F3]"
              >
                {t.common.delete}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E6E3DA] px-3.5 py-2 text-[13px] text-[#78756E] hover:bg-[#FAF9F5]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!content.trim() || saving}
                className="rounded-xl bg-[#232220] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#353431] disabled:bg-[#C9C6BE]"
              >
                {saving ? (lang === 'en' ? 'Saving…' : '保存中…') : t.common.save}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
