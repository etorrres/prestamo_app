import { X } from 'lucide-react'

export default function Modal({ children, onClose, open, title }) {
  if (!open) return null

  return (
    <div aria-modal="true" className="modal-backdrop fixed inset-0 z-50 flex min-h-svh items-end justify-center p-0 sm:items-center sm:p-4" role="dialog">
      <div className="modal-panel max-h-[94svh] w-full overflow-y-auto rounded-t-[20px] sm:max-w-3xl sm:rounded-[20px]">
        <div className="modal-heading sticky top-0 z-10 flex items-center justify-between px-4 py-4 sm:px-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400">Gestión de cartera</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-950 dark:text-white">{title}</h2>
          </div>
          <button aria-label="Cerrar" className="icon-btn" onClick={onClose} type="button">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 sm:p-6">{children}</div>
      </div>
    </div>
  )
}
