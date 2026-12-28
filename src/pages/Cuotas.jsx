import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Edit3, Loader2, LockKeyhole, Save, Search, Trash2 } from 'lucide-react'
import Badge from '../components/Badge'
import DataTable from '../components/DataTable'
import Modal from '../components/Modal'
import { useAuth } from '../context/useAuth'
import { friendlyError, selectUserRows } from '../lib/db'
import { formatDate, money } from '../utils/formatters'
import { getInstallmentVisualState } from '../utils/loanCalculator'
import { installmentBalance } from '../utils/paymentCalculator'
import { portfolioRows } from '../utils/portfolio'

export default function Cuotas() {
  const { supabase, user } = useAuth()
  const [cuotas, setCuotas] = useState([])
  const [prestamos, setPrestamos] = useState([])
  const [clientes, setClientes] = useState([])
  const [pagos, setPagos] = useState([])
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deletingId, setDeletingId] = useState('')
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')
  const {
    control,
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
    reset,
  } = useForm()
  const watchedCapital = useWatch({ control, name: 'capital' })
  const watchedInterest = useWatch({ control, name: 'interes' })

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  async function load() {
    setLoading(true)
    setError('')
    const [installmentResult, loanResult, clientResult, paymentResult] = await Promise.all([
      selectUserRows(supabase, 'cuotas', user?.id, { order: 'fecha_vencimiento', ascending: true }),
      selectUserRows(supabase, 'prestamos', user?.id),
      selectUserRows(supabase, 'clientes', user?.id),
      selectUserRows(supabase, 'pagos', user?.id, { select: 'id,cuota_id,estado', order: null }),
    ])
    const loadError = installmentResult.error || loanResult.error || clientResult.error || paymentResult.error
    if (loadError) setError(friendlyError(loadError))
    const portfolio = portfolioRows(loanResult.data || [], installmentResult.data || [])
    setCuotas(portfolio.installments)
    setPrestamos(portfolio.loans)
    setClientes(clientResult.data || [])
    setPagos(paymentResult.data || [])
    setLoading(false)
  }

  const paidInstallmentIds = useMemo(
    () => new Set(
      pagos
        .filter((payment) => (payment.estado || 'APLICADO') === 'APLICADO')
        .map((payment) => payment.cuota_id)
        .filter(Boolean),
    ),
    [pagos],
  )

  const rows = useMemo(() => {
    const clientById = new Map(clientes.map((row) => [row.id, row]))
    const loanById = new Map(prestamos.map((row) => [row.id, row]))
    const needle = query.trim().toLocaleUpperCase('es-HN')

    return cuotas
      .map((cuota) => {
        const loan = loanById.get(cuota.prestamo_id)
        const client = clientById.get(loan?.cliente_id)
        return {
          ...cuota,
          cliente: client?.nombre || 'Sin cliente',
          hasPayments: paidInstallmentIds.has(cuota.id) || Number(cuota.pagado) > 0 ||
            ['PAGADA', 'PARCIAL'].includes(cuota.estado) || loan?.estado === 'CERRADO',
          closed: loan?.estado === 'CERRADO',
          saldo: installmentBalance(cuota),
          visual: getInstallmentVisualState(cuota),
        }
      })
      .filter((row) =>
        needle
          ? [row.cliente, row.numero, row.estado, row.visual, row.fecha_vencimiento].some((value) =>
              String(value || '').toLocaleUpperCase('es-HN').includes(needle),
            )
          : true,
      )
  }, [clientes, cuotas, paidInstallmentIds, prestamos, query])

  function openEdit(row) {
    if (row.hasPayments) {
      setError(`La cuota #${row.numero} está protegida porque tiene pagos aplicados. Corrige o anula el pago desde Historial de pagos.`)
      return
    }
    setError('')
    setSuccess('')
    setActionError('')
    setEditing(row)
    reset({
      capital: row.capital,
      fecha_vencimiento: row.fecha_vencimiento,
      interes: row.interes,
      numero: row.numero,
    })
    setOpen(true)
  }

  function closeEdit() {
    setOpen(false)
    setEditing(null)
    setActionError('')
  }

  async function updateInstallment(values) {
    setActionError('')
    const { error: updateError } = await supabase.rpc('actualizar_cuota', {
      p_capital: Number(values.capital),
      p_cuota_id: editing.id,
      p_fecha_vencimiento: values.fecha_vencimiento,
      p_interes: Number(values.interes),
      p_numero: Number(values.numero),
    })
    if (updateError) {
      setActionError(friendlyError(updateError))
      return
    }
    closeEdit()
    setSuccess('Cuota corregida y totales del contrato recalculados.')
    await load()
  }

  function requestRemoveInstallment(row) {
    if (row.hasPayments) {
      setError(`La cuota #${row.numero} está protegida porque tiene pagos aplicados. Corrige o anula el pago desde Historial de pagos.`)
      return
    }
    setError('')
    setSuccess('')
    setActionError('')
    setDeleting(row)
  }

  function closeDelete() {
    if (deletingId) return
    setDeleting(null)
    setActionError('')
  }

  async function removeInstallment() {
    if (!deleting) return
    setActionError('')
    setDeletingId(deleting.id)
    const { error: deleteError } = await supabase.rpc('eliminar_cuota', { p_cuota_id: deleting.id })
    if (deleteError) {
      setActionError(friendlyError(deleteError))
      setDeletingId('')
      return
    }
    setDeleting(null)
    setDeletingId('')
    setSuccess('Cuota eliminada. El contrato y las cuotas restantes fueron recalculados.')
    await load()
  }

  const columns = [
    { header: 'Cliente', key: 'cliente' },
    { header: 'Cuota', key: 'numero', render: (row) => `#${row.numero}` },
    { header: 'Vencimiento', key: 'fecha_vencimiento', render: (row) => formatDate(row.fecha_vencimiento) },
    { header: 'Capital', key: 'capital', render: (row) => money(row.capital) },
    { header: 'Interes', key: 'interes', render: (row) => money(row.interes) },
    { header: 'Total', key: 'total', render: (row) => money(row.total) },
    { header: 'Pagado', key: 'pagado', render: (row) => money(row.pagado) },
    { header: 'Saldo', key: 'saldo', render: (row) => money(row.saldo) },
    { header: 'Estado', key: 'estado', render: (row) => <Badge value={row.visual} /> },
    {
      header: 'Acciones',
      key: 'acciones',
      render: (row) => {
        if (row.hasPayments) {
          return (
            <span
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              title={row.closed ? 'Contrato cerrado' : 'Corrige o anula el pago desde Historial de pagos'}
            >
              <LockKeyhole className="h-4 w-4" />
              Protegida
            </span>
          )
        }

        return (
          <div className="flex gap-2">
            <button
              aria-label={`Corregir cuota ${row.numero}`}
              className="icon-btn hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
              onClick={() => openEdit(row)}
              title="Corregir cuota"
              type="button"
            >
              <Edit3 className="h-4 w-4" />
            </button>
            <button
              aria-label={`Eliminar cuota ${row.numero}`}
              className="icon-btn text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:text-red-300 dark:hover:border-red-500/30 dark:hover:bg-red-500/10 dark:hover:text-red-200"
              onClick={() => requestRemoveInstallment(row)}
              title="Eliminar cuota"
              type="button"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )
      },
    },
  ]

  return (
    <section className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Cuotas</h1>
          <p className="page-subtitle">
            Corrige o elimina cuotas pendientes. Las cuotas con pagos quedan protegidas para conservar el historial.
          </p>
        </div>
      </div>

      <div className="surface p-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="field-input mt-0 pl-9"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar cuota, cliente o estado"
            value={query}
          />
        </label>
      </div>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200" role="status">
          {success}
        </p>
      ) : null}

      {loading ? (
        <div className="surface grid place-items-center p-10 text-sm text-slate-500">
          <Loader2 className="mb-2 h-5 w-5 animate-spin" />
          Cargando cuotas
        </div>
      ) : (
        <DataTable columns={columns} emptyText="No hay cuotas generadas." rows={rows} />
      )}

      <Modal
        onClose={closeEdit}
        open={open}
        title={`Corregir cuota #${editing?.numero || ''}`}
      >
        <form className="grid gap-5" onSubmit={handleSubmit(updateInstallment)}>
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            Al guardar se recalcularán el capital, interés, total y saldo del contrato.
          </p>
          {actionError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200" role="alert">
              {actionError}
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Número de cuota</span>
              <input
                className="field-input"
                min="1"
                type="number"
                {...register('numero', { min: { message: 'Debe ser mayor que cero.', value: 1 }, required: true })}
              />
              {errors.numero ? <p className="field-error">{errors.numero.message || 'Campo obligatorio.'}</p> : null}
            </label>
            <label className="block">
              <span className="field-label">Vencimiento</span>
              <input className="field-input" type="date" {...register('fecha_vencimiento', { required: true })} />
              {errors.fecha_vencimiento ? <p className="field-error">Campo obligatorio.</p> : null}
            </label>
            <label className="block">
              <span className="field-label">Capital</span>
              <input className="field-input" min="0" step="0.01" type="number" {...register('capital', { min: 0, required: true })} />
            </label>
            <label className="block">
              <span className="field-label">Interés</span>
              <input className="field-input" min="0" step="0.01" type="number" {...register('interes', { min: 0, required: true })} />
            </label>
          </div>
          <div className="surface-muted flex items-center justify-between p-4">
            <span className="text-sm text-slate-500 dark:text-slate-400">Nuevo total</span>
            <strong className="text-lg text-slate-950 dark:text-white">
              {money(Number(watchedCapital || 0) + Number(watchedInterest || 0))}
            </strong>
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={closeEdit} type="button">Cancelar</button>
            <button className="btn-primary" disabled={isSubmitting} type="submit">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar corrección
            </button>
          </div>
        </form>
      </Modal>

      <Modal onClose={closeDelete} open={Boolean(deleting)} title={`Eliminar cuota #${deleting?.numero || ''}`}>
        <div className="grid gap-5">
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-500/20 dark:bg-red-500/10">
            <p className="font-semibold text-red-800 dark:text-red-200">Esta acción modificará el calendario del contrato.</p>
            <p className="mt-1 text-sm leading-6 text-red-700 dark:text-red-300">
              Se eliminará la cuota de {deleting?.cliente} y las cuotas restantes serán renumeradas. No se puede deshacer desde esta pantalla.
            </p>
          </div>
          {deleting ? (
            <dl className="surface-muted grid grid-cols-2 gap-4 p-4 text-sm">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Vencimiento</dt>
                <dd className="mt-1 font-semibold text-slate-950 dark:text-white">{formatDate(deleting.fecha_vencimiento)}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Total</dt>
                <dd className="mt-1 font-semibold text-slate-950 dark:text-white">{money(deleting.total)}</dd>
              </div>
            </dl>
          ) : null}
          {actionError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200" role="alert">
              {actionError}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button className="btn-secondary" disabled={Boolean(deletingId)} onClick={closeDelete} type="button">
              Cancelar
            </button>
            <button className="btn-danger min-h-11" disabled={Boolean(deletingId)} onClick={removeInstallment} type="button">
              {deletingId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Eliminar cuota
            </button>
          </div>
        </div>
      </Modal>
    </section>
  )
}
