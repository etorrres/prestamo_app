import { Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../context/useAuth'

export default function ProtectedRoute({ children }) {
  const { loading, session } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="login-page grid min-h-svh place-items-center text-slate-600 dark:text-slate-300">
        <div className="surface flex items-center gap-3 px-5 py-4 text-sm font-medium">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
            <Loader2 className="h-4 w-4 animate-spin" />
          </span>
          Verificando sesión
        </div>
      </div>
    )
  }

  if (!session) {
    return <Navigate replace state={{ from: location }} to="/login" />
  }

  return children
}
