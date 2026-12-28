import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Archive, Ban, Edit3, Loader2, Plus, Trash2 } from 'lucide-react'
import Badge from '../components/Badge'
import DataTable from '../components/DataTable'
import Modal from '../components/Modal'
import { useAuth } from '../context/useAuth'
import { FRECUENCIAS } from '../lib/constants'
import { friendlyError, selectUserRows } from '../lib/db'
import { formatDate, getContractNumber, inputDate, money } from '../utils/formatters'
import { calculateLoan } from '../utils/loanCalculator'
import { canVoidLoan } from '../utils/portfolio'
import { requiredMessage, validatePositiveMoney } from '../utils/validators'

const defaultValues = {
  aval_id: '',
  cliente_id: '',
  fecha_contrato: inputDate(),
  fecha_inicio_pago: inputDate(),
  frecuencia: 'MENSUAL',
  interes_porcentaje: 10,
  monto: '',
  mora_periodo: 0,
  plazo_meses: 1,
}

function canEditLoan(loan) {
  const status = loan?.estado_documental || 'BORRADOR'
  return status === 'BORRADOR' && (loan.estado || 'ACTIVO') === 'ACTIVO' && !loan.hasAppliedPayments
}

function canDeleteLoan(loan) {
  return canEditLoan(loan) && !loan.hasPaymentHistory
}

function canCloseLoan(loan) {
  return ['PAGADO', 'CANCELADO'].includes(loan?.estado) && loan.saldo != null && Number(loan.saldo) === 0
}

export default function Prestamos() {
  const { supabase, user } = useAuth()
  const [formError, setFormError] = useState('')
  const [open, setOpen] = useState(false)
  const [editingLoan, setEditingLoan] = useState(null)
  const [showVoided, setShowVoided] = useState(false)
  const [voidTarget, setVoidTarget] = useState(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState('')
  const [voiding, setVoiding] = useState(false)
  const [prestamos, setPrestamos] = useState([])
  const [clientes, setClientes] = useState([])
  const [avales, setAvales] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
    reset,
    control,
  } = useForm({ defaultValues })

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  async function load() {
    setLoading(true)
    setError('')
    const [loanResult, clientResult, guarantorResult, paymentResult] = await Promise.all([
      selectUserRows(supabase, 'prestamos', user?.id),
      selectUserRows(supabase, 'clientes', user?.id),
      selectUserRows(supabase, 'avales', user?.id),
      selectUserRows(supabase, 'pagos', user?.id, { select: 'prestamo_id,estado', order: null }),
    ])
    const loadError = loanResult.error || clientResult.error || guarantorResult.error || paymentResult.error
    if (loadError) setError(friendlyError(loadError))
    const withHistory = new Set()
    const withAppliedPayments = new Set()
    for (const payment of paymentResult.data || []) {
      withHistory.add(payment.prestamo_id)
      if ((payment.estado || 'APLICADO') === 'APLICADO') withAppliedPayments.add(payment.prestamo_id)
    }
    setPrestamos((loanResult.data || []).map((loan) => ({
      ...loan,
      hasAppliedPayments: Boolean(paymentResult.error) || withAppliedPayments.has(loan.id),
      hasPaymentHistory: withHistory.has(loan.id),
    })))
    setClientes(clientResult.data || [])
    setAvales(guarantorResult.data || [])
    setLoading(false)
  }

  const watched = useWatch({ control }) || defaultValues
  const calculation = calculateLoan({
    fechaInicio: watched.fecha_contrato,
    fechaInicioPago: watched.fecha_inicio_pago,
    frecuencia: watched.frecuencia,
    interesPorcentaje: watched.interes_porcentaje,
    monto: watched.monto,
    plazoMeses: watched.plazo_meses,
  })

  const rows = useMemo(() => {
    const clients = new Map(clientes.map((row) => [row.id, row.nombre]))
    const guarantors = new Map(avales.map((row) => [row.id, row.nombre]))
    return prestamos.map((row) => ({
      ...row,
      aval: guarantors.get(row.aval_id) || 'Sin aval',
      cliente: clients.get(row.cliente_id) || 'Sin cliente',
    }))
  }, [avales, clientes, prestamos])

  const portfolio = rows.filter((row) => row.estado !== 'ANULADO')
  const voided = rows.filter((row) => row.estado === 'ANULADO')

  function openVoid(row) {
    if (!canVoidLoan(row)) return
    setVoidReason('')
    setVoidError('')
    setSuccess('')
    setVoidTarget(row)
  }

  async function voidLoan(event) {
    event.preventDefault()
    if (!voidTarget || voiding || voidReason.trim().length < 5) return
    setVoiding(true)
    setVoidError('')
    try {
      const { error: rpcError } = await supabase.rpc('anular_prestamo', {
        p_prestamo_id: voidTarget.id,
        p_motivo: voidReason.trim(),
      })
      if (rpcError) {
        setVoidError(friendlyError(rpcError))
        return
      }
      setVoidTarget(null)
      setSuccess(`Contrato #${getContractNumber(voidTarget)} de ${voidTarget.cliente} anulado. Puedes consultarlo en Anulados.`)
      await load()
    } finally {
      setVoiding(false)
    }
  }

  function openCreate() {
    setEditingLoan(null)
    setFormError('')
    reset({ ...defaultValues, fecha_contrato: inputDate(), fecha_inicio_pago: inputDate() })
    setOpen(true)
  }

  function openEdit(row) {
    if (!canEditLoan(row)) {
      setError('Solo se pueden editar borradores activos sin pagos aplicados.')
      return
    }

    setFormError('')
    setEditingLoan(row)
    reset({
      aval_id: row.aval_id || '',
      cliente_id: row.cliente_id || '',
      fecha_contrato: row.fecha_contrato || row.fecha_inicio || inputDate(),
      fecha_inicio_pago: row.fecha_inicio_pago || row.fecha_inicio || inputDate(),
      frecuencia: row.frecuencia_pago || row.frecuencia || 'MENSUAL',
      interes_porcentaje: row.interes_porcentaje ?? 0,
      monto: row.monto ?? '',
      mora_periodo: row.mora_periodo ?? 0,
      plazo_meses: row.plazo_meses ?? 1,
    })
    setOpen(true)
  }

  async function onSubmit(values) {
    setError('')
    const loan = calculateLoan({
      fechaInicio: values.fecha_contrato,
      fechaInicioPago: values.fecha_inicio_pago,
      frecuencia: values.frecuencia,
      interesPorcentaje: values.interes_porcentaje,
      monto: values.monto,
      plazoMeses: values.plazo_meses,
    })

    if (loan.error) {
      setFormError(loan.error)
      return
    }
    setFormError('')
    const { error: saveError } = await supabase.rpc('guardar_prestamo', {
      p_prestamo_id: editingLoan?.id ?? null,
      p_datos: {
        aval_id: values.aval_id || null,
        cliente_id: values.cliente_id,
        fecha_contrato: values.fecha_contrato,
        fecha_inicio_pago: values.fecha_inicio_pago,
        frecuencia: values.frecuencia,
        interes_porcentaje: Number(values.interes_porcentaje),
        monto: loan.monto,
        mora_periodo: Number(values.mora_periodo || 0),
        plazo_meses: Number(values.plazo_meses),
      },
      p_cuotas: loan.cuotas,
    })
    if (saveError) {
      setFormError(friendlyError(saveError))
      return
    }
    setOpen(false)
    setEditingLoan(null)
    setShowVoided(false)
    await load()
  }

  async function remove(row) {
    if (!canDeleteLoan(row)) return
    if (!window.confirm(`¿Eliminar el borrador de ${row.cliente} y sus cuotas sin pagos?`)) return
    const { error: deleteError } = await supabase.rpc('eliminar_prestamo_borrador', { p_prestamo_id: row.id })
    if (deleteError) {
      setError(friendlyError(deleteError))
      return
    }
    await load()
  }

  async function closePaidLoan(row) {
    const confirmed = window.confirm(
      `¿Dar de baja el contrato de ${row.cliente}? El historial de cuotas y pagos se conservará.`,
    )
    if (!confirmed) return
    setError('')
    setSuccess('')
    const { error: closeError } = await supabase.rpc('cerrar_prestamo_pagado', {
      p_prestamo_id: row.id,
    })
    if (closeError) {
      setError(friendlyError(closeError))
      return
    }
    setSuccess('Contrato pagado dado de baja. El historial se conserva para consulta.')
    await load()
  }

  const columns = [
    {
      header: 'Cliente',
      key: 'cliente',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-950 dark:text-white">{row.cliente}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Aval: {row.aval}</p>
        </div>
      ),
    },
    {
      header: 'Contrato',
      key: 'fecha_contrato',
      render: (row) => (
        <div>
          <p className="font-semibold">#{getContractNumber(row)}</p>
          <p className="mt-1 text-xs">{formatDate(row.fecha_contrato || row.fecha_inicio)}</p>
        </div>
      ),
    },
    {
      header: 'Inicio pago',
      key: 'fecha_inicio_pago',
      render: (row) => formatDate(row.fecha_inicio_pago || row.fecha_inicio),
    },
    { header: 'Monto', key: 'monto', render: (row) => money(row.monto) },
    { header: 'Interes', key: 'interes_total', render: (row) => money(row.interes_total) },
    { header: 'Total', key: 'total_pagar', render: (row) => money(row.total_pagar) },
    { header: 'Saldo', key: 'saldo', render: (row) => money(row.saldo ?? row.total_pagar) },
    { header: 'Estado', key: 'estado', render: (row) => <Badge value={row.estado || 'ACTIVO'} /> },
    {
      header: 'Documento',
      key: 'estado_documental',
      render: (row) => <Badge value={row.estado_documental || 'BORRADOR'} />,
    },
    {
      header: 'Acciones',
      key: 'acciones',
      render: (row) => (
        <div className="flex gap-2">
          {canVoidLoan(row) ? (
            <button
              aria-label={`Anular contrato #${getContractNumber(row)} de ${row.cliente}`}
              className="btn-secondary min-h-10 px-3 text-xs text-red-700 dark:text-red-300"
              onClick={() => openVoid(row)}
              type="button"
            >
              <Ban className="h-4 w-4" />
              Anular
            </button>
          ) : null}
          <button
            aria-label="Dar de baja contrato pagado"
            className="icon-btn text-emerald-700 dark:text-emerald-300"
            disabled={!canCloseLoan(row)}
            onClick={() => closePaidLoan(row)}
            title={canCloseLoan(row) ? 'Dar de baja y conservar historial' : 'Disponible cuando el saldo sea cero'}
            type="button"
          >
            <Archive className="h-4 w-4" />
          </button>
          <button
            aria-label="Editar contrato"
            className="icon-btn"
            disabled={!canEditLoan(row)}
            onClick={() => openEdit(row)}
            title={canEditLoan(row) ? 'Editar contrato' : 'Solo se pueden editar borradores activos sin pagos aplicados.'}
            type="button"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            aria-label="Eliminar préstamo"
            className="icon-btn"
            disabled={!canDeleteLoan(row)}
            onClick={() => remove(row)}
            title={canDeleteLoan(row) ? 'Eliminar borrador' : 'Solo se pueden eliminar borradores sin historial de pagos.'}
            type="button"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ]

  const voidedColumns = [
    ...columns.filter(({ key }) => ['cliente', 'fecha_contrato', 'total_pagar', 'estado'].includes(key)),
    {
      header: 'Fecha de anulación',
      key: 'anulado_en',
      render: (row) => row.anulado_en ? formatDate(new Date(row.anulado_en)) : 'Sin fecha',
    },
    {
      header: 'Motivo',
      key: 'motivo_anulacion',
      render: (row) => <p className="min-w-48 max-w-96 whitespace-normal break-words">{row.motivo_anulacion}</p>,
    },
  ]

  return (
    <section className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Prestamos</h1>
          <p className="page-subtitle">
            Crea prestamos con interes total pactado para todo el plazo. No se aplica interes compuesto.
          </p>
        </div>
        <button className="btn-primary" onClick={openCreate} type="button">
          <Plus className="h-4 w-4" />
          Nuevo prestamo
        </button>
      </div>

      {error ? <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
      {success ? <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700" role="status">{success}</p> : null}

      <div className="surface overflow-hidden">
        <div className="payment-tabs" role="group" aria-label="Filtrar contratos">
          <button className="payment-tab" aria-pressed={!showVoided} onClick={() => setShowVoided(false)} type="button">
            Préstamos <span>{portfolio.length}</span>
          </button>
          <button className="payment-tab" aria-pressed={showVoided} onClick={() => setShowVoided(true)} type="button">
            Anulados <span>{voided.length}</span>
          </button>
        </div>
        {loading ? (
          <div className="grid place-items-center p-10 text-sm text-slate-500">
            <Loader2 className="mb-2 h-5 w-5 animate-spin" />
            Cargando préstamos
          </div>
        ) : showVoided ? (
          <DataTable columns={voidedColumns} emptyText="No hay contratos anulados." rows={voided} />
        ) : (
          <DataTable columns={columns} emptyText="No hay préstamos registrados." rows={portfolio} />
        )}
      </div>

      <Modal onClose={() => { if (!voiding) setVoidTarget(null) }} open={Boolean(voidTarget)} title="Anular contrato">
        {voidTarget && (
          <form className="grid gap-5" onSubmit={voidLoan}>
            <div className="surface-muted p-4">
              <p className="font-semibold">{voidTarget.cliente} · Contrato #{getContractNumber(voidTarget)}</p>
              <p className="mt-1 text-sm tabular-nums">
                {formatDate(voidTarget.fecha_contrato || voidTarget.fecha_inicio)} · Total {money(voidTarget.total_pagar)}
              </p>
            </div>
            <p className="text-sm leading-6">
              El contrato dejará de contar en la cartera, los cobros y las alertas. Se conservarán las cuotas
              y el historial de pagos. <strong>Esta acción no se puede deshacer.</strong>
            </p>
            <label>
              <span className="field-label">Motivo de la anulación</span>
              <textarea
                className="field-input min-h-24 resize-y"
                disabled={voiding}
                onChange={(event) => setVoidReason(event.target.value)}
                placeholder="Por ejemplo, contrato registrado por duplicado"
                required
                value={voidReason}
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">Escribe al menos 5 caracteres.</span>
            </label>
            {voidError && <p className="field-error" role="alert">{voidError}</p>}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button className="btn-secondary" disabled={voiding} onClick={() => setVoidTarget(null)} type="button">
                Volver
              </button>
              <button className="btn-danger min-h-11" disabled={voiding || voidReason.trim().length < 5} type="submit">
                {voiding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
                Anular contrato
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        onClose={() => {
          if (isSubmitting) return
          setOpen(false)
          setEditingLoan(null)
        }}
        open={open}
        title={editingLoan ? 'Editar contrato' : 'Nuevo prestamo'}
      >
        <form className="grid gap-4" onSubmit={handleSubmit(onSubmit)}>
          {editingLoan?.hasPaymentHistory ? (
            <p className="surface-muted p-3 text-sm">
              No quedan pagos aplicados. Al guardar se recalcularán las cuotas y se conservará el historial de pagos.
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Cliente</span>
              <select
                className="field-input"
                {...register('cliente_id', {
                  required: requiredMessage('Cliente'),
                })}
              >
                <option value="">Seleccionar</option>
                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {cliente.nombre}
                  </option>
                ))}
              </select>
              {errors.cliente_id ? <p className="field-error">{errors.cliente_id.message}</p> : null}
            </label>

            <label className="block">
              <span className="field-label">Aval</span>
              <select className="field-input" {...register('aval_id')}>
                <option value="">Sin aval</option>
                {avales.map((aval) => (
                  <option key={aval.id} value={aval.id}>
                    {aval.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="field-label">Monto capital</span>
              <input
                className="field-input"
                inputMode="decimal"
                type="number"
                min="0.01"
                step="0.01"
                {...register('monto', {
                  required: requiredMessage('Monto'),
                  validate: validatePositiveMoney,
                })}
              />
              {errors.monto ? <p className="field-error">{errors.monto.message}</p> : null}
            </label>

            <label className="block">
              <span className="field-label">Interes total pactado (%)</span>
              <input
                className="field-input"
                inputMode="decimal"
                min="0"
                step="0.01"
                type="number"
                {...register('interes_porcentaje', {
                  min: { message: 'No puede ser negativo.', value: 0 },
                  required: requiredMessage('Interes'),
                })}
              />
              {errors.interes_porcentaje ? <p className="field-error">{errors.interes_porcentaje.message}</p> : null}
            </label>

            <label className="block">
              <span className="field-label">Plazo meses</span>
              <input
                className="field-input"
                inputMode="numeric"
                min="1"
                type="number"
                {...register('plazo_meses', {
                  min: { message: 'El plazo minimo es 1 mes.', value: 1 },
                  required: requiredMessage('Plazo'),
                })}
              />
              {errors.plazo_meses ? <p className="field-error">{errors.plazo_meses.message}</p> : null}
            </label>

            <label className="block">
              <span className="field-label">Frecuencia</span>
              <select className="field-input" {...register('frecuencia')}>
                {FRECUENCIAS.map((frecuencia) => (
                  <option key={frecuencia} value={frecuencia}>
                    {frecuencia}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="field-label">Fecha del contrato</span>
              <input
                className="field-input"
                type="date"
                {...register('fecha_contrato', {
                  required: requiredMessage('Fecha del contrato'),
                })}
              />
              {errors.fecha_contrato ? <p className="field-error">{errors.fecha_contrato.message}</p> : null}
            </label>

            <label className="block">
              <span className="field-label">Inicio de pago</span>
              <input
                className="field-input"
                type="date"
                {...register('fecha_inicio_pago', {
                  required: requiredMessage('Inicio de pago'),
                })}
              />
              {errors.fecha_inicio_pago ? <p className="field-error">{errors.fecha_inicio_pago.message}</p> : null}
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                En frecuencia quincenal se usaran vencimientos los dias 1 y 16.
              </p>
            </label>

            <label className="block">
              <span className="field-label">Mora por periodo</span>
              <input
                className="field-input"
                inputMode="decimal"
                min="0"
                step="0.01"
                type="number"
                {...register('mora_periodo')}
              />
            </label>
          </div>

          <div className="surface-muted grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Capital</p>
              <p className="mt-1 font-semibold text-slate-950 dark:text-white">{money(calculation.monto)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Interes total</p>
              <p className="mt-1 font-semibold text-slate-950 dark:text-white">{money(calculation.interesTotal)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total a pagar</p>
              <p className="mt-1 font-semibold text-slate-950 dark:text-white">{money(calculation.totalPagar)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Cuotas</p>
              <p className="mt-1 font-semibold text-slate-950 dark:text-white">{calculation.cantidadCuotas}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Primera cuota</p>
              <p className="mt-1 font-semibold text-slate-950 dark:text-white">
                {formatDate(calculation.cuotas[0]?.fecha_vencimiento)}
              </p>
            </div>
          </div>

          {formError ? <p className="field-error" role="alert">{formError}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <button
              className="btn-secondary"
              disabled={isSubmitting}
              onClick={() => {
                setOpen(false)
                setEditingLoan(null)
              }}
              type="button"
            >
              Cancelar
            </button>
            <button className="btn-primary" disabled={isSubmitting} type="submit">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editingLoan ? 'Guardar cambios' : 'Crear y generar cuotas'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  )
}
