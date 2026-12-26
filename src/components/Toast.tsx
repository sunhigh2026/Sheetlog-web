export interface ToastMessage {
  id: number
  text: string
  actionLabel?: string
  onAction?: () => void
}

interface ToastProps {
  toast: ToastMessage | null
  onDismiss: () => void
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="popover-enter fixed bottom-[72px] left-1/2 z-[70] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-[#232220] px-4 py-2.5 text-[13px] text-[#F7F6F2] shadow-[0_8px_24px_rgba(35,34,32,0.22)] lg:bottom-6"
    >
      <span className="truncate">{toast.text}</span>
      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          onClick={() => {
            toast.onAction?.()
            onDismiss()
          }}
          className="shrink-0 rounded-full bg-[#3A3834] px-2.5 py-0.5 text-[12px] font-medium text-[#C8DBD3] transition-colors hover:bg-[#494641] focus:outline-none"
        >
          {toast.actionLabel}
        </button>
      )}
    </div>
  )
}
