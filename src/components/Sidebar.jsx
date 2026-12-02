import { NavLink } from 'react-router-dom'
import { ShieldCheck, Sparkles } from 'lucide-react'
import { navigation } from '../lib/navigation'

export default function Sidebar({ collapsed = false }) {
  const operationItems = navigation.slice(0, 8)
  const settingsItems = navigation.slice(8)

  function renderLink({ icon: Icon, label, to }) {
    return (
      <NavLink
        className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`}
        key={to}
        title={collapsed ? label : undefined}
        to={to}
      >
        <Icon className="h-[18px] w-[18px]" />
        <span className="sidebar-link-label">{label}</span>
        <span className="sidebar-link-dot" />
      </NavLink>
    )
  }

  return (
    <aside
      className={`no-print sidebar-shell hidden lg:flex ${collapsed ? 'sidebar-shell-collapsed' : ''}`}
      id="desktop-sidebar"
    >
      <div className="sidebar-brand flex items-center gap-3 px-2">
        <div className="brand-mark">
          <ShieldCheck className="h-5 w-5" strokeWidth={2.25} />
        </div>
        <div className="sidebar-brand-copy min-w-0">
          <h1 className="truncate text-[15px] font-bold tracking-tight text-slate-950 dark:text-white">
            Préstamos Keydi
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Control de cartera</p>
        </div>
      </div>

      <nav className="mt-8 flex-1">
        <p className="nav-section-label">Operación</p>
        <div className="mt-2 space-y-1">{operationItems.map(renderLink)}</div>

        <p className="nav-section-label mt-7">Sistema</p>
        <div className="sidebar-settings-group mt-2 space-y-1">{settingsItems.map(renderLink)}</div>
      </nav>

      <div className="sidebar-status" title={collapsed ? 'Operación segura' : undefined}>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="sidebar-status-copy min-w-0">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Operación segura</p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Datos vinculados a tu sesión</p>
        </div>
      </div>
    </aside>
  )
}
