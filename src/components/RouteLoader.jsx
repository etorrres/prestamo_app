import { Loader2 } from 'lucide-react'

export default function RouteLoader({ fullScreen = false }) {
  return (
    <div className={`${fullScreen ? 'min-h-svh' : 'min-h-[45vh]'} grid place-items-center`}>
      <div className="flex items-center gap-3 text-sm font-medium text-slate-500 dark:text-slate-400">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          <Loader2 className="h-4 w-4 animate-spin" />
        </span>
        Preparando vista
      </div>
    </div>
  )
}
