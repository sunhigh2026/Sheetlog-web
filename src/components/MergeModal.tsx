import type { PendingLocalMerge } from '../hooks/useSheetLog'

interface MergeModalProps {
  pending: PendingLocalMerge
  onResolve: (strategy: 'merge' | 'discard') => void
}

export function MergeModal({ pending, onResolve }: MergeModalProps) {
  const localDiaryCount = pending.localDiary.length
  const localTodoCount = pending.localTodos.length
  const remoteDiaryCount = pending.remoteDiary.length
  const remoteTodoCount = pending.remoteTodos.length

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#232220]/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="ローカル試用データの統合確認"
    >
      <div className="paper-card w-full max-w-[460px] rounded-2xl p-5 shadow-lg">
        <h2 className="text-[16px] font-semibold text-[#232220]">
          試用データをGoogleスプレッドシートへ統合しますか？
        </h2>
        <p className="mt-2 text-[13.5px] leading-[1.65] text-[#78756E]">
          ログイン前にこのブラウザへ保存された記録が見つかりました。Googleドライブの既存データは消去されません。
        </p>

        <div className="mt-4 space-y-2 rounded-xl border border-[#E6E4DD] bg-[#FAF9F6] p-3 text-[12.5px] text-[#232220]">
          <div className="flex justify-between">
            <span className="text-[#78756E]">このブラウザのローカル記録</span>
            <span className="font-medium">
              日記 {localDiaryCount}件 / ToDo {localTodoCount}件
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#78756E]">Googleドライブの既存記録</span>
            <span className="font-medium">
              日記 {remoteDiaryCount}件 / ToDo {remoteTodoCount}件
            </span>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onResolve('merge')}
            className="w-full rounded-xl bg-[#232220] px-4 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#363532]"
          >
            ドライブに追記して統合する
          </button>
          <button
            type="button"
            onClick={() => onResolve('discard')}
            className="w-full rounded-xl border border-[#E6E4DD] bg-white px-4 py-2.5 text-[13px] text-[#78756E] transition-colors hover:bg-[#FAF9F6] hover:text-[#232220]"
          >
            ローカル試用データを破棄してドライブのみ使う
          </button>
        </div>
      </div>
    </div>
  )
}
