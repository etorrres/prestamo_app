export default function StatCard({ detail, icon: Icon, label, tone = 'emerald', value }) {
  const tones = {
    amber: 'bg-amber-500',
    blue: 'bg-sky-500',
    emerald: 'bg-emerald-500',
    red: 'bg-red-500',
    slate: 'bg-slate-400',
  }

  return (
    <article className="metric-card">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`h-1.5 w-1.5 rounded-full ${tones[tone] || tones.emerald}`} />
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{label}</p>
          </div>
          <p className="metric-value mt-3 truncate">{value}</p>
          {detail ? <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{detail}</p> : null}
        </div>
        {Icon ? (
          <span className="metric-icon">
            <Icon className="h-[18px] w-[18px]" />
          </span>
        ) : null}
      </div>
    </article>
  )
}
