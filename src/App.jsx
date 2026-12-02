import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { BrowserRouter } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import RouteLoader from './components/RouteLoader'
import { AuthProvider } from './context/AuthContext'

const Alertas = lazy(() => import('./pages/Alertas'))
const Avales = lazy(() => import('./pages/Avales'))
const Clientes = lazy(() => import('./pages/Clientes'))
const Configuracion = lazy(() => import('./pages/Configuracion'))
const ContratoPagare = lazy(() => import('./pages/ContratoPagare'))
const Cuotas = lazy(() => import('./pages/Cuotas'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Login = lazy(() => import('./pages/Login'))
const Pagos = lazy(() => import('./pages/Pagos'))
const Prestamos = lazy(() => import('./pages/Prestamos'))

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<RouteLoader fullScreen />}>
          <Routes>
            <Route element={<Login />} path="/login" />
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route element={<Dashboard />} index />
              <Route element={<Clientes />} path="/clientes" />
              <Route element={<Avales />} path="/avales" />
              <Route element={<Prestamos />} path="/prestamos" />
              <Route element={<Cuotas />} path="/cuotas" />
              <Route element={<Pagos />} path="/pagos" />
              <Route element={<Alertas />} path="/alertas" />
              <Route element={<Configuracion />} path="/configuracion" />
              <Route element={<ContratoPagare />} path="/contrato-pagare" />
            </Route>
            <Route element={<Navigate replace to="/" />} path="*" />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
