import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, Loader2, RefreshCw, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { friendlyError, selectUserRows } from '../lib/db'
import { rankCustomersByPunctuality } from '../utils/customerRanking'
import { inputDate, money } from '../utils/formatters'
import { getInstallmentVisualState } from '../utils/loanCalculator'
import { installmentBalance, recoveryPercentage } from '../utils/paymentCalculator'
import { portfolioRows } from '../utils/portfolio'

function ratingClass(rating) {
  if (rating === 'Excelente') return 'reputation-excellent'
  if (rating === 'Bueno') return 'reputation-good'
  if (rating === 'Regular') return 'reputation-regular'
  if (rating === 'En riesgo') return 'reputation-risk'
  return 'reputation-empty'
}

export default function Dashboard() {
  const { supabase, user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [prestamos, setPrestamos] = useState([])
  const [cuotas, setCuotas] = useState([])
  const [pagos, setPagos] = useState([])
  const [clientes, setClientes] = useState([])

  const load = useCallback(async () => {
    const [loanResult, installmentResult, paymentResult, clientResult] = await Promise.all([
      selectUserRows(supabase, 'prestamos', user?.id),
      selectUserRows(supabase, 'cuotas', user?.id, { order: 'fecha_vencimiento', ascending: true }),
      selectUserRows(supabase, 'pagos', user?.id, { order: 'fecha', ascending: false }),
      selectUserRows(supabase, 'clientes', user?.id),
    ])
    const loadError = loanResult.error || installmentResult.error || paymentResult.error || clientResult.error
    setError(loadError ? friendlyError(loadError) : '')
    const portfolio = portfolioRows(loanResult.data || [], installmentResult.data || [], paymentResult.data || [])
    setPrestamos(portfolio.loans)
    setCuotas(portfolio.installments)
    setPagos(portfolio.payments)
    setClientes(clientResult.data || [])
    setLoading(false)
  }, [supabase, user?.id])

  const refresh = useCallback(async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }, [load])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) load()
    })
    window.addEventListener('focus', refresh)
    return () => {
      cancelled = true
      window.removeEventListener('focus', refresh)
    }
  }, [load, refresh])

  const today = inputDate()

  const stats = useMemo(() => {
    let totalRecuperado = 0
    let totalPendiente = 0
    let totalPrestado = 0
    let cobrosHoy = 0
    let vencidas = 0

    for (const loan of prestamos) {
      totalPrestado += Math.round(Number(loan.monto || 0) * 100)
    }

    for (const payment of pagos) {
      if ((payment.estado || 'APLICADO') === 'APLICADO') {
        totalRecuperado += Math.round(Number(payment.monto || 0) * 100)
      }
    }

    for (const installment of cuotas) {
      const balance = installmentBalance(installment)
      if (balance <= 0) continue
      totalPendiente += Math.round(balance * 100)
      const visualState = getInstallmentVisualState(installment)
      if (installment.fecha_vencimiento === today) cobrosHoy += 1
      if (visualState === 'VENCIDA') vencidas += 1
    }

    const activos = prestamos.filter((loan) => !['CANCELADO', 'CERRADO', 'PAGADO'].includes(loan.estado)).length

    return {
      activos,
      cobrosHoy,
      totalPendiente: totalPendiente / 100,
      totalPrestado: totalPrestado / 100,
      totalRecuperado: totalRecuperado / 100,
      vencidas,
    }
  }, [cuotas, pagos, prestamos, today])

  const customerRanking = useMemo(
    () => rankCustomersByPunctuality({ clients: clientes, installments: cuotas, loans: prestamos, today }),
    [clientes, cuotas, prestamos, today],
  )

  const recoveryRate = recoveryPercentage(stats.totalRecuperado, stats.totalPendiente)

  return (
    <section className="page-shell">
      <div className="page-header">
        <div>
          <p className="eyebrow">Centro de cartera</p>
          <h1 className="page-title mt-2">Resumen de hoy</h1>
          <p className="page-subtitle">Saldo, cobros que requieren atención y comportamiento de pago de tus clientes.</p>
        </div>
        <button
          className="btn-secondary"
          disabled={loading || refreshing}
          onClick={refresh}
          type="button"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="surface grid place-items-center p-10 text-sm text-slate-500">
          <Loader2 className="mb-2 h-5 w-5 animate-spin" />
          Calculando cartera
        </div>
      ) : error ? null : (
        <>
          <div className="portfolio-hero">
            <div className="portfolio-hero-main">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300">
                  Saldo por recuperar
                </p>
                <span className="portfolio-status"><span /> Datos actualizados</span>
              </div>
              <p className="portfolio-amount">{money(stats.totalPendiente)}</p>

              <div className="mt-7">
                <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Recuperación de cartera</span>
                  <span className="tabular-nums text-slate-800 dark:text-slate-200">{recoveryRate}%</span>
                </div>
                <div className="portfolio-progress" aria-label={`${recoveryRate}% de cartera recuperada`}>
                  <span style={{ width: `${recoveryRate}%` }} />
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link className="btn-primary" to="/pagos">Registrar pago <ArrowRight className="h-4 w-4" /></Link>
                <Link className="btn-secondary" to="/alertas">Revisar alertas</Link>
              </div>
            </div>

            <div className="portfolio-hero-side">
              <div className="money-flow-item">
                <p className="hero-side-label">Total prestado</p>
                <p className="money-flow-value">{money(stats.totalPrestado)}</p>
                <p className="hero-side-detail">capital colocado históricamente</p>
              </div>
              <div className="hero-side-divider" />
              <div className="money-flow-item money-flow-recovered">
                <p className="hero-side-label">Total recuperado</p>
                <p className="money-flow-value">{money(stats.totalRecuperado)}</p>
                <p className="hero-side-detail">{recoveryRate}% de la cartera registrada</p>
              </div>
            </div>
          </div>

          <div className="dashboard-ledger-strip surface" aria-label="Indicadores secundarios de cartera">
            <div>
              <p>Préstamos activos</p>
              <strong>{stats.activos}</strong>
              <span>Con saldo pendiente</span>
            </div>
            <div>
              <p>Cobros de hoy</p>
              <strong>{stats.cobrosHoy}</strong>
              <span>Cuotas para seguimiento</span>
            </div>
            <div>
              <p>Cuotas vencidas</p>
              <strong className={stats.vencidas ? 'ledger-value-danger' : ''}>{stats.vencidas}</strong>
              <span>Fuera de fecha</span>
            </div>
          </div>

          <section className="surface overflow-hidden" aria-labelledby="customer-ranking-title">
            <div className="px-5 py-5">
              <p className="eyebrow">Reputación de pago</p>
              <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-950 dark:text-white" id="customer-ranking-title">
                Mejores a peores clientes
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Según cuotas pagadas completamente en o antes de su vencimiento.
              </p>
            </div>

              {customerRanking.length ? (
                <ol className="reputation-list">
                  {customerRanking.map((customer, index) => (
                    <li className={`reputation-row ${index === 0 && customer.puntualidad !== null ? 'reputation-leader' : ''}`} key={customer.id}>
                      <div className="reputation-position" aria-label={`Posición ${index + 1}`}>
                        {index === 0 && customer.puntualidad !== null ? <Trophy className="h-4 w-4" /> : index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-950 dark:text-white">{customer.nombre}</p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {customer.puntuales} puntuales de {customer.evaluadas} evaluadas
                              {customer.vencidas ? ` · ${customer.vencidas} vencidas` : ''}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="reputation-rate">
                              {customer.puntualidad === null ? '—' : `${customer.puntualidad}%`}
                            </p>
                            <span className={`reputation-label ${ratingClass(customer.calificacion)}`}>
                              {customer.calificacion}
                            </span>
                          </div>
                        </div>
                        <div className="reputation-track" aria-hidden="true">
                          <span style={{ width: `${customer.puntualidad || 0}%` }} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="border-t border-slate-100 px-5 py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  Registra un préstamo para comenzar el historial de puntualidad.
                </div>
              )}

            <div className="border-t border-slate-100 px-5 py-4 text-xs leading-5 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Las cuotas futuras no bajan la calificación. Si anulas un pago, la reputación se recalcula con el nuevo estado de la cuota.
            </div>
          </section>
        </>
      )}
    </section>
  )
}
