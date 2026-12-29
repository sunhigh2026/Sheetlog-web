import { useState } from 'react'
import { useI18n } from '../i18n/I18nContext'
import { cleanTagName } from '../utils/tags'

interface TagManagerCardProps {
  tags: string[]
  topTags: string[]
  usageCounts: Record<string, number>
  onAddTag: (tag: string) => boolean
  onRenameTag: (oldTag: string, newTag: string) => boolean
  onReorderTags: (nextOrder: string[]) => void
  onDeleteTag: (tag: string) => void
}

export function TagManagerCard({
  tags,
  topTags,
  usageCounts,
  onAddTag,
  onRenameTag,
  onReorderTags,
  onDeleteTag,
}: TagManagerCardProps) {
  const { lang, t } = useI18n()
  const [newTag, setNewTag] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [editingTag, setEditingTag] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [deletingTag, setDeletingTag] = useState<string | null>(null)
  const [draggingTag, setDraggingTag] = useState<string | null>(null)
  const [dragOverTag, setDragOverTag] = useState<string | null>(null)

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const cleaned = cleanTagName(newTag)
    if (!cleaned) return
    const added = onAddTag(cleaned)
    if (!added) {
      setAddError(
        lang === 'en' ? `"#${cleaned}" already exists` : `「#${cleaned}」はすでに登録されています`,
      )
      return
    }
    setAddError(null)
    setNewTag('')
  }

  const startEdit = (tag: string) => {
    setDeletingTag(null)
    setEditingTag(tag)
    setEditDraft(tag)
  }

  const commitEdit = () => {
    if (!editingTag) return
    const cleaned = cleanTagName(editDraft)
    if (cleaned && cleaned !== editingTag) {
      onRenameTag(editingTag, cleaned)
    }
    setEditingTag(null)
    setEditDraft('')
  }

  const moveTag = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta
    if (targetIndex < 0 || targetIndex >= tags.length) return
    const next = [...tags]
    const [moved] = next.splice(index, 1)
    next.splice(targetIndex, 0, moved)
    onReorderTags(next)
  }

  const handleDropOn = (targetTag: string) => {
    if (!draggingTag || draggingTag === targetTag) {
      setDraggingTag(null)
      setDragOverTag(null)
      return
    }
    const fromIdx = tags.indexOf(draggingTag)
    const toIdx = tags.indexOf(targetTag)
    if (fromIdx !== -1 && toIdx !== -1) {
      const next = [...tags]
      const [moved] = next.splice(fromIdx, 1)
      next.splice(toIdx, 0, moved)
      onReorderTags(next)
    }
    setDraggingTag(null)
    setDragOverTag(null)
  }

  const topSet = new Set(topTags)

  return (
    <section className="paper-card px-5 py-5" aria-label={t.tags.title}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-medium text-[#232220]">{t.tags.title}</h2>
        <span className="text-[11.5px] tabular-nums text-[#A5A29A]">
          {lang === 'en' ? `${tags.length}` : `${tags.length}件`}
        </span>
      </div>
      <p className="mt-1.5 text-[12px] leading-[1.65] text-[#8A877F]">
        {lang === 'en'
          ? 'Your top 5 most-used tags appear as quick buttons on Home (ties use this order). Other tags appear as suggestions when typing.'
          : 'トップ画面にはよく使う上位5件がボタンで表示され、同率の場合はここで設定した並び順が優先されます。その他のタグは入力時に候補として提案されます。'}
      </p>

      {/* Add new tag */}
      <form onSubmit={handleAdd} className="mt-3.5 flex items-center gap-2">
        <div className="relative flex-1">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[12.5px] text-[#A5A29A]"
          >
            #
          </span>
          <input
            type="text"
            value={newTag}
            onChange={(e) => {
              setNewTag(e.target.value)
              if (addError) setAddError(null)
            }}
            maxLength={20}
            placeholder={t.tags.placeholder}
            aria-label={t.tags.placeholder}
            aria-invalid={Boolean(addError)}
            className="h-9 w-full rounded-[10px] border border-[#E6E3DA] bg-[#FAF9F5] pr-3 pl-6 text-[13px] text-[#232220] placeholder:text-[#B0ADA5] transition-colors focus:border-[#5B7B6F] focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={!cleanTagName(newTag)}
          className="h-9 shrink-0 rounded-[10px] bg-[#232220] px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#353431] disabled:bg-[#E9E7E0] disabled:text-[#ABA8A0]"
        >
          {t.tags.add}
        </button>
      </form>
      {addError && (
        <p role="status" className="mt-1.5 px-1 text-[11.5px] text-[#8E5332]">
          {addError}
        </p>
      )}

      {/* Managed tag list */}
      {tags.length === 0 ? (
        <p className="mt-4 py-4 text-center text-[12.5px] text-[#9A978F]">{t.tags.empty}</p>
      ) : (
        <ul className="mt-3.5 divide-y divide-[#F0EEE7] border-t border-[#F0EEE7]">
          {tags.map((tag, idx) => {
            const count = usageCounts[tag] ?? 0
            const isEditing = editingTag === tag
            const isDeleting = deletingTag === tag
            const isTop = topSet.has(tag)
            const isDragOver = dragOverTag === tag && draggingTag !== tag
            const cleanedEditDraft = isEditing ? cleanTagName(editDraft) : ''
            const willMerge = Boolean(
              isEditing &&
                cleanedEditDraft &&
                cleanedEditDraft !== tag &&
                tags.includes(cleanedEditDraft),
            )

            return (
              <li
                key={tag}
                draggable={!isEditing && !isDeleting}
                onDragStart={() => setDraggingTag(tag)}
                onDragOver={(e) => {
                  if (!draggingTag || draggingTag === tag) return
                  e.preventDefault()
                  setDragOverTag(tag)
                }}
                onDragLeave={() => {
                  if (dragOverTag === tag) setDragOverTag(null)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  handleDropOn(tag)
                }}
                onDragEnd={() => {
                  setDraggingTag(null)
                  setDragOverTag(null)
                }}
                className={`py-2.5 transition-colors ${
                  isDragOver ? 'rounded-lg bg-[#EEF3F1]/70 px-1.5' : ''
                } ${draggingTag === tag ? 'opacity-50' : ''}`}
              >
                {isEditing ? (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="relative min-w-[140px] flex-1">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[12px] text-[#A5A29A]"
                        >
                          #
                        </span>
                        <input
                          type="text"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing || e.keyCode === 229) return
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              commitEdit()
                            } else if (e.key === 'Escape') {
                              setEditingTag(null)
                            }
                          }}
                          maxLength={20}
                          aria-label={lang === 'en' ? `New name for ${tag}` : `${tag} の新しいタグ名`}
                          autoFocus
                          className="h-8 w-full rounded-lg border border-[#5B7B6F] bg-white pr-2.5 pl-5.5 text-[13px] text-[#232220] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={commitEdit}
                        disabled={!cleanedEditDraft}
                        className="h-8 rounded-lg bg-[#232220] px-2.5 text-[12px] font-medium text-white hover:bg-[#353431] disabled:bg-[#C9C6BE]"
                      >
                        {willMerge ? (lang === 'en' ? 'Merge' : '統合') : t.common.save}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTag(null)}
                        className="h-8 rounded-lg px-2 text-[12px] text-[#78756E] hover:bg-[#F4F2EC]"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                    {willMerge && (
                      <p className="px-0.5 text-[11.5px] text-[#8E5332]">
                        {lang === 'en'
                          ? `Will merge into existing #${cleanedEditDraft}`
                          : `既存の #${cleanedEditDraft} に統合されます`}
                      </p>
                    )}
                  </div>
                ) : isDeleting ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#ECD7C9] bg-[#FDF6F0] px-3 py-2 text-[12px] text-[#8E5332]">
                    <span>
                      {lang === 'en'
                        ? `Delete "#${tag}"?${count > 0 ? ` (Removes from ${count} loaded ${count === 1 ? 'entry' : 'entries'})` : ''}`
                        : `「#${tag}」を削除しますか？${count > 0 ? `（読み込み済みの${count}件の記録からも外れます）` : ''}`}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDeletingTag(null)}
                        className="rounded-md px-2 py-1 text-[#78756E] hover:bg-white/80"
                      >
                        {t.common.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteTag(tag)
                          setDeletingTag(null)
                        }}
                        className="rounded-md bg-[#B85D4B] px-2.5 py-1 font-medium text-white hover:bg-[#A04E3E]"
                      >
                        {t.common.delete}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {/* Subtle drag grip (desktop pointer only; mobile uses up/down buttons) */}
                      <span
                        className="hidden cursor-grab text-[#CFCBC1] active:cursor-grabbing sm:inline-flex"
                        title={
                          lang === 'en'
                            ? 'Drag or use arrow buttons to reorder'
                            : 'ドラッグまたは上下ボタンで並び替え'
                        }
                        aria-hidden="true"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                          <circle cx="9" cy="6" r="1.5" />
                          <circle cx="15" cy="6" r="1.5" />
                          <circle cx="9" cy="12" r="1.5" />
                          <circle cx="15" cy="12" r="1.5" />
                          <circle cx="9" cy="18" r="1.5" />
                          <circle cx="15" cy="18" r="1.5" />
                        </svg>
                      </span>

                      <span className="truncate text-[13.5px] text-[#232220]">#{tag}</span>

                      {count > 0 && (
                        <span className="shrink-0 text-[11px] tabular-nums text-[#A5A29A]">
                          {lang === 'en' ? count : `${count}件`}
                        </span>
                      )}

                      {isTop && (
                        <span className="shrink-0 rounded-full bg-[#EEF3F1] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#5B7B6F]">
                          {lang === 'en' ? 'Pinned' : '上位表示'}
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveTag(idx, -1)}
                        disabled={idx === 0}
                        aria-label={lang === 'en' ? `Move #${tag} up` : `#${tag} を上へ移動`}
                        title={lang === 'en' ? 'Move up' : '上へ移動'}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#8A877F] transition-colors hover:bg-[#F4F2EC] hover:text-[#232220] disabled:opacity-30 disabled:hover:bg-transparent"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m18 15-6-6-6 6" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTag(idx, 1)}
                        disabled={idx === tags.length - 1}
                        aria-label={lang === 'en' ? `Move #${tag} down` : `#${tag} を下へ移動`}
                        title={lang === 'en' ? 'Move down' : '下へ移動'}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#8A877F] transition-colors hover:bg-[#F4F2EC] hover:text-[#232220] disabled:opacity-30 disabled:hover:bg-transparent"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(tag)}
                        aria-label={lang === 'en' ? `Rename #${tag}` : `#${tag} の名前を編集`}
                        title={lang === 'en' ? 'Rename' : '名前を編集'}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#8A877F] transition-colors hover:bg-[#F4F2EC] hover:text-[#232220]"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTag(null)
                          setDeletingTag(tag)
                        }}
                        aria-label={t.tags.removeAria(`#${tag}`)}
                        title={t.common.delete}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#A5A29A] transition-colors hover:bg-[#FDF6F3] hover:text-[#B85D4B]"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 6h18" />
                          <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                          <path d="M19 6l-1 14a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20L5 6" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
