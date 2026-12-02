import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, Moon, Sun, X } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import Sidebar from './Sidebar'
import RouteLoader from './RouteLoader'
import { useAuth } from '../context/useAuth'
import { navigation } from '../lib/navigation'

const sidebarStorageKey = 'prestamos:sidebar-collapsed:v1'

function readSidebarCollapsed() {
  try {
    return localStorage.getItem(sidebarStorageKey) === 'true'
  } catch {
    return false
  }
}

export default function Layout() {
  const { supabase, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed)
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light')
  const currentPage = navigation.find(({ to }) =>
    to === '/' ? location.pathname === '/' : location.pathname.startsWith(to),
  )
  const mobileNavigation = [navigation[0], navigation[1], navigation[3], navigation[4], navigation[5]]
  const userInitial = user?.email?.charAt(0).toLocaleUpperCase('es-HN') || 'K'

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('theme', theme)
  }, [theme])

  async function handleLogout() {
    await supabase?.auth.signOut()
    navigate('/login', { replace: true })
  }

  function toggleSidebar() {
    setSidebarCollapsed((current) => {
      const next = !current
      try {
        localStorage.setItem(sidebarStorageKey, String(next))
      } catch {
        // La preferencia sigue funcionando durante la sesión actual.
      }
      return next
    })
  }

  return (
    <div className="app-frame flex min-h-svh text-slate-900 dark:text-slate-100">
      <Sidebar collapsed={sidebarCollapsed} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print topbar-shell sticky top-0 z-30">
          <div className="flex h-[68px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <button
              aria-label="Abrir menú"
              className="icon-btn mobile-menu-trigger"
              onClick={() => setMobileOpen(true)}
              type="button"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              aria-controls="desktop-sidebar"
              aria-expanded={!sidebarCollapsed}
              aria-label={sidebarCollapsed ? 'Mostrar menú lateral' : 'Ocultar menú lateral'}
              className="desktop-menu-trigger icon-btn"
              onClick={toggleSidebar}
              title={sidebarCollapsed ? 'Mostrar menú' : 'Ocultar menú'}
              type="button"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
                Cartera / {currentPage?.label || 'Inicio'}
              </p>
              <p className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-white">
                Gestión de préstamos personales
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                aria-label="Cambiar tema"
                className="icon-btn"
                onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
                type="button"
              >
                {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
              <div className="hidden items-center gap-3 border-l border-slate-200 pl-3 dark:border-slate-800 sm:flex">
                <span className="user-avatar">{userInitial}</span>
                <div className="hidden min-w-0 xl:block">
                  <p className="max-w-44 truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {user?.email || 'Sesión activa'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Administración</p>
                </div>
              </div>
              <button aria-label="Cerrar sesión" className="icon-btn" onClick={handleLogout} type="button">
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex flex-1 flex-col pb-20 lg:pb-0">
          <Suspense fallback={<RouteLoader />}>
            <Outlet />
          </Suspense>
        </main>

        <nav className="no-print mobile-nav fixed inset-x-0 bottom-0 z-30 lg:hidden">
          <div className="grid grid-cols-5 gap-1 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {mobileNavigation.map(({ icon: Icon, label, to }) => (
              <NavLink
                className={({ isActive }) => `mobile-nav-link ${isActive ? 'mobile-nav-link-active' : ''}`}
                key={to}
                to={to}
              >
                <Icon className="h-5 w-5" />
                <span className="w-full truncate text-center">{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </div>

      {mobileOpen ? (
        <div className="drawer-backdrop no-print fixed inset-0 z-50 lg:hidden">
          <div className="drawer-panel h-full w-80 max-w-[86vw] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="brand-mark h-9 w-9"><span className="text-sm font-black">K</span></span>
                <div>
                  <p className="text-sm font-bold text-slate-950 dark:text-white">Préstamos Keydi</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Menú principal</p>
                </div>
              </div>
              <button
                aria-label="Cerrar menú"
                className="icon-btn"
                onClick={() => setMobileOpen(false)}
                type="button"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 grid gap-1">
              {navigation.map(({ icon: Icon, label, to }) => (
                <button
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition-colors ${
                    currentPage?.to === to
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900'
                  }`}
                  key={to}
                  onClick={() => {
                    navigate(to)
                    setMobileOpen(false)
                  }}
                  type="button"
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
