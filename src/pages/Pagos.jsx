import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { CreditCard, Edit3, Loader2, MessageCircle, RotateCcw, Save } from 'lucide-react'
import Badge from '../components/Badge'
import DataTable from '../components/DataTable'
import Modal from '../components/Modal'
import { useAuth } from '../context/useAuth'
import { loadConfiguration } from '../lib/configuration'
import { PAYMENT_METHODS } from '../lib/constants'
import { friendlyError, selectUserRows } from '../lib/db'
import { formatDate, formatPhone, inputDate, money } from '../utils/formatters'
import { getInstallmentVisualState } from '../utils/loanCalculator'
import { installmentBalance, summarizeLoanInstallments } from '../utils/paymentCalculator'
import { filterPaymentHistory } from '../utils/paymentHistory'
import { canCollectLoan } from '../utils/portfolio'
import { requiredMessage, validatePositiveMoney } from '../utils/validators'
import { buildPaymentReceipt, openWhatsapp, paymentReceiptMessage } from '../utils/whatsapp'

const defaultValues = {
  cliente_id: '',
  cuota_id: '',
  fecha: inputDate(),
  metodo: 'EFECTIVO',
  monto: '',
  observacion: '',
  prestamo_id: '',
}

const correctionDefaultValues = {
  fecha: inputDate(),
  metodo: 'EFECTIVO',
  monto: '',
  motivo: '',
  observacion: '',
}

const settlementDefaultValues = {
  fecha: inputDate(),
  metodo: 'EFECTIVO',
  observacion: 'Liquidación anticipada',
}

function ReceiptButton({ receipt, acreedora, compact = false }) {
  if (!receipt) return null
  if (!receipt.phone) {
    return <span className="text-xs text-slate-500 dark:text-slate-400">Revisa el teléfono en Clientes para enviar por WhatsApp.</span>
  }

  const label = receipt.liquidado && !compact ? 'Enviar liquidación por WhatsApp' : 'Enviar comprobante por WhatsApp'
  const recipient = `${receipt.cliente.nombre} · ${formatPhone(receipt.phone)}`

  return (
    <button
      aria-label={`${label} a ${recipient}`}
      className={compact ? 'btn-secondary min-h-10 px-3 py-2 text-xs' : 'btn-primary'}
      onClick={() => openWhatsapp(receipt.phone, paymentReceiptMessage({ ...receipt, acreedora }))}
      title={`${label} a ${recipient}`}
      type="button"
    >
      <MessageCircle className="h-4 w-4 shrink-0" />
      {compact ? 'WhatsApp' : label}
    </button>
  )
}

export default function Pagos() {
  const { supabase, user } = useAuth()
  const [cuotas, setCuotas] = useState([])
  const [prestamos, setPrestamos] = useState([])
  const [clientes, setClientes] = useState([])
  const [pagos, setPagos] = useState([])
  const [acreedora, setAcreedora] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [activeHistoryTab, setActiveHistoryTab] = useState('pendientes')
  const [historyClientId, setHistoryClientId] = useState('')
  const [paymentModalOpen, setPaymentModalOpen] = useState(false)
  const [correctingPayment, setCorrectingPayment] = useState(null)
  const [voidingPayment, setVoidingPayment] = useState(null)
  const [settlingLoan, setSettlingLoan] = useState(null)
  const [voidReason, setVoidReason] = useState('')
  const [voiding, setVoiding] = useState(false)
  const [actionError, setActionError] = useState('')
  const [settlementError, setSettlementError] = useState('')
  const [paymentError, setPaymentError] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
    reset,
    setValue,
    control,
  } = useForm({ defaultValues })
  const {
    formState: { errors: correctionErrors, isSubmitting: isCorrecting },
    handleSubmit: handleCorrectionSubmit,
    register: registerCorrection,
    reset: resetCorrection,
  } = useForm({ defaultValues: correctionDefaultValues })
  const {
    formState: { isSubmitting: isSettling },
    handleSubmit: handleSettlementSubmit,
    register: registerSettlement,
    reset: resetSettlement,
  } = useForm({ defaultValues: settlementDefaultValues })

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  async function load() {
    setLoading(true)
    setError('')
    const [installmentResult, loanResult, clientResult, paymentResult, configResult] = await Promise.all([
      selectUserRows(supabase, 'cuotas', user?.id, { order: 'fecha_vencimiento', ascending: true }),
      selectUserRows(supabase, 'prestamos', user?.id),
      selectUserRows(supabase, 'clientes', user?.id),
      selectUserRows(supabase, 'pagos', user?.id, { order: 'fecha', ascending: false }),
      loadConfiguration(supabase, user?.id),
    ])
    const loadError = installmentResult.error || loanResult.error || clientResult.error || paymentResult.error
    if (loadError) setError(friendlyError(loadError))
    setCuotas(installmentResult.data || [])
    setPrestamos(loanResult.data || [])
    setClientes(clientResult.data || [])
    setPagos(paymentResult.data || [])
    setAcreedora(configResult.data)
    setLoading(false)
  }

  const pendingInstallments = useMemo(() => {
    const loans = new Map(prestamos.map((row) => [row.id, row]))
    const clients = new Map(clientes.map((row) => [row.id, row]))
    return cuotas
      .filter((cuota) => canCollectLoan(loans.get(cuota.prestamo_id)))
      .map((cuota) => {
        const loan = loans.get(cuota.prestamo_id)
        const client = clients.get(loan?.cliente_id)
        const balance = installmentBalance(cuota)
        return {
          ...cuota,
          balance,
          cliente_id: client?.id || '',
          cliente: client?.nombre || 'Sin cliente',
          contrato: loan ? `${client?.nombre || 'Sin cliente'} - ${money(loan.total_pagar)}` : 'Sin contrato',
          prestamo_id: loan?.id || cuota.prestamo_id,
        }
      })
      .filter((cuota) => cuota.balance > 0)
  }, [clientes, cuotas, prestamos])

  const selectedClientId = useWatch({ control, name: 'cliente_id' })
  const selectedLoanId = useWatch({ control, name: 'prestamo_id' })
  const selectedCuotaId = useWatch({ control, name: 'cuota_id' })

  const loanOptions = useMemo(() => {
    const clients = new Map(clientes.map((row) => [row.id, row]))
    return prestamos
      .filter((loan) => canCollectLoan(loan) && Number(loan.saldo ?? loan.total_pagar) > 0)
      .filter((loan) => (selectedClientId ? loan.cliente_id === selectedClientId : true))
      .map((loan) => {
        const client = clients.get(loan.cliente_id)
        return {
          ...loan,
          cliente: client?.nombre || 'Sin cliente',
        }
      })
  }, [clientes, prestamos, selectedClientId])

  const cuotaOptions = useMemo(() => {
    if (!selectedLoanId) return []
    return pendingInstallments.filter((cuota) => cuota.prestamo_id === selectedLoanId)
  }, [pendingInstallments, selectedLoanId])

  const selectedPaymentTarget = useMemo(
    () => cuotaOptions.find((row) => row.id === selectedCuotaId),
    [cuotaOptions, selectedCuotaId],
  )

  const selectedLoanSummary = useMemo(() => {
    if (!selectedLoanId) return null
    const loan = prestamos.find((row) => row.id === selectedLoanId)
    if (!canCollectLoan(loan)) return null
    const client = clientes.find((row) => row.id === loan.cliente_id)
    const loanInstallments = cuotas.filter((row) => row.prestamo_id === loan.id)
    const summary = summarizeLoanInstallments(loanInstallments)

    return {
      ...loan,
      balance: summary.saldo,
      cliente: client?.nombre || 'Sin cliente',
      pendingCount: loanInstallments.filter((row) => installmentBalance(row) > 0).length,
    }
  }, [clientes, cuotas, prestamos, selectedLoanId])

  const paymentRows = useMemo(() => {
    const loans = new Map(prestamos.map((row) => [row.id, row]))
    const clients = new Map(clientes.map((row) => [row.id, row]))
    const installments = new Map(cuotas.map((row) => [row.id, row]))

    return pagos.map((pago) => {
      const loan = loans.get(pago.prestamo_id)
      const client = clients.get(loan?.cliente_id)
      const installment = installments.get(pago.cuota_id)

      return {
        ...pago,
        cliente_id: loan?.cliente_id || '',
        cliente: client?.nombre || 'Sin cliente',
        closed: !canCollectLoan(loan),
        voidedLoan: loan?.estado === 'ANULADO',
        cuota_numero: installment?.numero || 'N/D',
        estado: pago.estado || 'APLICADO',
        receipt: buildPaymentReceipt({ cliente: client, prestamo: loan, cuota: installment, pago }),
      }
    })
  }, [clientes, cuotas, pagos, prestamos])

  const historyClients = useMemo(
    () => [...clientes].sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es-HN')),
    [clientes],
  )

  const history = useMemo(
    () => filterPaymentHistory(pendingInstallments, paymentRows, historyClientId),
    [pendingInstallments, paymentRows, historyClientId],
  )

  const correctionLimit = useMemo(() => {
    if (!correctingPayment?.cuota_id) return 0
    const installment = cuotas.find((row) => row.id === correctingPayment.cuota_id)
    if (!installment) return 0

    const otherApplied = pagos.reduce((total, payment) => {
      const isOtherApplied =
        payment.cuota_id === correctingPayment.cuota_id &&
        payment.id !== correctingPayment.id &&
        (payment.estado || 'APLICADO') === 'APLICADO'
      return isOtherApplied ? total + Math.round(Number(payment.monto || 0) * 100) : total
    }, 0)

    return Math.max(0, Math.round(Number(installment.total || 0) * 100) - otherApplied) / 100
  }, [correctingPayment, cuotas, pagos])

  useEffect(() => {
    const selectedLoan = prestamos.find((loan) => loan.id === selectedLoanId)
    if (!selectedLoan) return
    if (!selectedClientId) {
      setValue('cliente_id', selectedLoan.cliente_id || '')
      return
    }
    if (selectedLoan.cliente_id !== selectedClientId) {
      setValue('prestamo_id', '')
      setValue('cuota_id', '')
      setValue('monto', '')
    }
  }, [prestamos, selectedClientId, selectedLoanId, setValue])

  useEffect(() => {
    if (!selectedLoanId) {
      setValue('cuota_id', '')
      setValue('monto', '')
      return
    }

    const selectedCuotaStillVisible = cuotaOptions.some((cuota) => cuota.id === selectedCuotaId)
    if (selectedCuotaId && !selectedCuotaStillVisible) {
      setValue('cuota_id', '')
      setValue('monto', '')
    }
  }, [cuotaOptions, selectedCuotaId, selectedLoanId, setValue])

  useEffect(() => {
    const selected = cuotaOptions.find((row) => row.id === selectedCuotaId)
    if (selected) setValue('monto', selected.balance || selected.total)
  }, [cuotaOptions, selectedCuotaId, setValue])

  async function onSubmit(values) {
    setPaymentError('')
    setSuccess('')
    setReceipt(null)
    const selected = cuotas.find((cuota) => cuota.id === values.cuota_id && cuota.prestamo_id === values.prestamo_id)
    if (!selected) {
      setPaymentError('Selecciona un contrato y una cuota pendiente.')
      return
    }

    const loan = prestamos.find((row) => row.id === selected.prestamo_id)
    const client = clientes.find((row) => row.id === loan?.cliente_id)
    if (!loan || !client) {
      setPaymentError('No se encontró el cliente asociado al contrato.')
      return
    }

    const paymentAmount = Number(values.monto)
    const selectedBalance = installmentBalance(selected)
    if (Math.round(paymentAmount * 100) > Math.round(selectedBalance * 100)) {
      setPaymentError('El abono no puede superar el saldo de la cuota.')
      return
    }

    const { data: result, error: paymentError } = await supabase
      .rpc('registrar_abono', {
        p_cuota_id: selected.id,
        p_fecha: values.fecha,
        p_metodo: values.metodo,
        p_monto: paymentAmount,
        p_observacion: values.observacion?.trim() || null,
      })
      .single()

    if (paymentError) {
      setPaymentError(friendlyError(paymentError))
      return
    }

    setReceipt(buildPaymentReceipt({
      cliente: client,
      cuota: selected,
      pago: values,
      prestamo: loan,
      resultado: result,
    }))
    reset(defaultValues)
    setPaymentModalOpen(false)
    if (historyClientId) setHistoryClientId(client.id)
    setActiveHistoryTab('pagadas')
    setSuccess(
      result.cuota_estado === 'PAGADA'
        ? result.prestamo_estado === 'PAGADO'
          ? 'Pago total registrado. El contrato quedó pagado y ya puede darse de baja.'
          : 'Pago total registrado. La cuota quedó pagada.'
        : `Abono parcial registrado. Saldo pendiente de la cuota: ${money(result.cuota_saldo)}.`,
    )
    await load()
  }

  function openPaymentModal() {
    setPaymentError('')
    setSuccess('')
    setReceipt(null)
    reset({ ...defaultValues, cliente_id: historyClientId, fecha: inputDate() })
    setPaymentModalOpen(true)
  }

  function openPaymentForInstallment(installment) {
    setPaymentError('')
    setSuccess('')
    setReceipt(null)
    reset({
      ...defaultValues,
      cliente_id: installment.cliente_id,
      cuota_id: installment.id,
      fecha: inputDate(),
      monto: installment.balance,
      prestamo_id: installment.prestamo_id,
    })
    setPaymentModalOpen(true)
  }

  function closePaymentModal() {
    if (isSubmitting) return
    setPaymentModalOpen(false)
    setPaymentError('')
  }

  function openCorrection(row) {
    setError('')
    setSuccess('')
    setActionError('')
    setCorrectingPayment(row)
    resetCorrection({
      fecha: row.fecha || inputDate(),
      metodo: row.metodo || 'EFECTIVO',
      monto: row.monto,
      motivo: '',
      observacion: row.observacion || '',
    })
  }

  function closeCorrection() {
    if (isCorrecting) return
    setCorrectingPayment(null)
    setActionError('')
  }

  async function correctPayment(values) {
    if (!correctingPayment) return
    setActionError('')
    const correctedAmount = Number(values.monto)
    if (Math.round(correctedAmount * 100) > Math.round(correctionLimit * 100)) {
      setActionError('El pago corregido no puede superar el saldo disponible de la cuota.')
      return
    }

    const { error: correctionError } = await supabase.rpc('corregir_pago', {
      p_fecha: values.fecha,
      p_metodo: values.metodo,
      p_monto: correctedAmount,
      p_motivo: values.motivo.trim(),
      p_observacion: values.observacion?.trim() || null,
      p_pago_id: correctingPayment.id,
    })

    if (correctionError) {
      setActionError(friendlyError(correctionError))
      return
    }

    setCorrectingPayment(null)
    setReceipt(null)
    setSuccess('Pago corregido. El registro original se conservó y los saldos fueron recalculados.')
    await load()
  }

  function openVoid(row) {
    setError('')
    setSuccess('')
    setActionError('')
    setVoidReason('')
    setVoidingPayment(row)
  }

  function closeVoid() {
    if (voiding) return
    setVoidingPayment(null)
    setVoidReason('')
    setActionError('')
  }

  async function voidPayment() {
    if (!voidingPayment) return
    const reason = voidReason.trim()
    if (reason.length < 5) {
      setActionError('Indica un motivo de anulación de al menos 5 caracteres.')
      return
    }

    setVoiding(true)
    setActionError('')
    const { error: voidError } = await supabase.rpc('anular_pago', {
      p_motivo: reason,
      p_pago_id: voidingPayment.id,
    })

    if (voidError) {
      setActionError(friendlyError(voidError))
      setVoiding(false)
      return
    }

    setVoiding(false)
    setVoidingPayment(null)
    setReceipt(null)
    setVoidReason('')
    setActiveHistoryTab('anuladas')
    setSuccess('Pago anulado. El historial se conservó y los saldos fueron recalculados.')
    await load()
  }

  function openSettlement() {
    if (!selectedLoanSummary || selectedLoanSummary.balance <= 0) return
    setError('')
    setSuccess('')
    setSettlementError('')
    setPaymentModalOpen(false)
    setSettlingLoan(selectedLoanSummary)
    resetSettlement({ ...settlementDefaultValues, fecha: inputDate() })
  }

  function closeSettlement() {
    if (isSettling) return
    setSettlingLoan(null)
    setSettlementError('')
  }

  async function settleLoan(values) {
    if (!settlingLoan) return
    setSettlementError('')

    const { data: result, error: settlementRpcError } = await supabase
      .rpc('liquidar_prestamo', {
        p_fecha: values.fecha,
        p_metodo: values.metodo,
        p_observacion: values.observacion?.trim() || 'Liquidación anticipada',
        p_prestamo_id: settlingLoan.id,
      })
      .single()

    if (settlementRpcError) {
      setSettlementError(friendlyError(settlementRpcError))
      return
    }

    setReceipt(buildPaymentReceipt({
      cliente: clientes.find((client) => client.id === settlingLoan.cliente_id),
      prestamo: settlingLoan,
      pago: values,
      resultado: result,
    }))
    setSettlingLoan(null)
    if (historyClientId) setHistoryClientId(settlingLoan.cliente_id)
    reset(defaultValues)
    setSuccess(
      `Liquidación anticipada registrada por ${money(result.monto_aplicado)}. ${result.cuotas_pagadas} ${result.cuotas_pagadas === 1 ? 'cuota quedó pagada' : 'cuotas quedaron pagadas'} y el préstamo quedó PAGADO.`,
    )
    await load()
  }

  const pendingColumns = [
    {
      header: 'Cliente',
      key: 'cliente',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-950 dark:text-white">{row.cliente}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Cuota #{row.numero}</p>
        </div>
      ),
    },
    { header: 'Vencimiento', key: 'fecha_vencimiento', render: (row) => formatDate(row.fecha_vencimiento) },
    { header: 'Total', key: 'total', render: (row) => <span className="tabular-nums">{money(row.total)}</span> },
    { header: 'Pagado', key: 'pagado', render: (row) => <span className="tabular-nums">{money(row.pagado)}</span> },
    { header: 'Saldo', key: 'balance', render: (row) => <strong className="tabular-nums text-slate-950 dark:text-white">{money(row.balance)}</strong> },
    { header: 'Estado', key: 'estado', render: (row) => <Badge value={getInstallmentVisualState(row)} /> },
    {
      header: 'Acciones',
      key: 'acciones',
      render: (row) => (
        <button
          aria-label={`Registrar pago para ${row.cliente}, cuota ${row.numero}`}
          className="btn-primary min-h-10 px-3 py-2 text-xs"
          onClick={() => openPaymentForInstallment(row)}
          type="button"
        >
          <CreditCard className="h-4 w-4" />
          Pagar
        </button>
      ),
    },
  ]

  const paymentColumns = [
    {
      header: 'Cliente',
      key: 'cliente',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-950 dark:text-white">{row.cliente}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cuota #{row.cuota_numero}{row.voidedLoan && ' · Contrato anulado'}
          </p>
        </div>
      ),
    },
    { header: 'Fecha', key: 'fecha', render: (row) => formatDate(row.fecha) },
    { header: 'Monto', key: 'monto', render: (row) => money(row.monto) },
    { header: 'Metodo', key: 'metodo' },
    {
      header: 'Detalle',
      key: 'observacion',
      render: (row) => (
        <div className="max-w-64">
          <p>{row.observacion || 'Sin observación'}</p>
          {row.motivo_reversion ? (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Motivo: {row.motivo_reversion}</p>
          ) : null}
        </div>
      ),
    },
    { header: 'Estado', key: 'estado', render: (row) => <Badge value={row.estado} /> },
    {
      header: 'Acciones',
      key: 'acciones',
      render: (row) =>
        row.estado === 'APLICADO' ? (
          <div className="flex flex-wrap gap-2">
            <ReceiptButton acreedora={acreedora} compact receipt={row.receipt} />
            {row.closed ? <span className="self-center text-xs">Contrato cerrado</span> : (
              <>
                <button
                  aria-label={`Corregir pago de ${row.cliente}`}
                  className="btn-secondary min-h-10 px-3 py-2 text-xs hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
                  onClick={() => openCorrection(row)}
                  title="Corregir pago"
                  type="button"
                >
                  <Edit3 className="h-4 w-4" />
                  Corregir
                </button>
                <button
                  aria-label={`Anular pago de ${row.cliente}`}
                  className="btn-secondary min-h-10 px-3 py-2 text-xs text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:text-red-300 dark:hover:border-red-500/30 dark:hover:bg-red-500/10 dark:hover:text-red-200"
                  onClick={() => openVoid(row)}
                  title="Anular pago"
                  type="button"
                >
                  <RotateCcw className="h-4 w-4" />
                  Anular
                </button>
              </>
            )}
          </div>
        ) : (
          <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">Histórico</span>
        ),
    },
  ]

  return (
    <section className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Pagos</h1>
          <p className="page-subtitle">
            Registra, corrige o anula abonos sin perder el historial. Los saldos se recalculan automáticamente.
          </p>
        </div>
        <button className="btn-primary" disabled={loading} onClick={openPaymentModal} type="button">
          <CreditCard className="h-4 w-4" />
          Registrar pago
        </button>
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
      {receipt && (!historyClientId || receipt.cliente.id === historyClientId) ? (
        <div className="surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-950 dark:text-white">
              {receipt.liquidado ? 'Liquidación' : 'Comprobante'} de {receipt.cliente.nombre}
              {receipt.phone && ` · ${formatPhone(receipt.phone)}`}
            </p>
            <p className="mt-1 text-sm tabular-nums text-slate-500 dark:text-slate-400">
              Pago de {money(receipt.monto)} · Saldo del préstamo {money(receipt.saldoPendiente)}
            </p>
          </div>
          <ReceiptButton acreedora={acreedora} receipt={receipt} />
        </div>
      ) : null}

      <div>
        <div className="mb-3 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-white">Estado de pagos</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Separa cuotas por cobrar, pagos aplicados y movimientos revertidos sin perder el historial.
            </p>
          </div>
          <label className="block min-w-0 md:w-80 md:shrink-0">
            <span className="field-label">Filtrar por cliente</span>
            <select
              className="field-input"
              disabled={loading}
              onChange={(event) => {
                setHistoryClientId(event.target.value)
                setSuccess('')
              }}
              value={historyClientId}
            >
              <option value="">Todos los clientes</option>
              {historyClients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.nombre || 'Sin nombre'}{client.telefono ? ` · ${formatPhone(client.telefono)}` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="surface overflow-hidden">
          <div aria-label="Filtrar estado de pagos" className="payment-tabs">
            <button
              aria-pressed={activeHistoryTab === 'pendientes'}
              className="payment-tab"
              onClick={() => setActiveHistoryTab('pendientes')}
              type="button"
            >
              Pendientes
              <span>{history.pending.length}</span>
            </button>
            <button
              aria-pressed={activeHistoryTab === 'pagadas'}
              className="payment-tab"
              onClick={() => setActiveHistoryTab('pagadas')}
              type="button"
            >
              Pagadas
              <span>{history.applied.length}</span>
            </button>
            <button
              aria-pressed={activeHistoryTab === 'anuladas'}
              className="payment-tab"
              onClick={() => setActiveHistoryTab('anuladas')}
              type="button"
            >
              Anuladas
              <span>{history.reversed.length}</span>
            </button>
          </div>

          {loading ? (
            <div className="grid place-items-center p-10 text-sm text-slate-500">
              <Loader2 className="mb-2 h-5 w-5 animate-spin" />
              Cargando pagos
            </div>
          ) : activeHistoryTab === 'pendientes' ? (
            <DataTable columns={pendingColumns} emptyText="No hay cuotas pendientes de pago." rows={history.pending} />
          ) : activeHistoryTab === 'pagadas' ? (
            <DataTable columns={paymentColumns} emptyText="No hay pagos aplicados." rows={history.applied} />
          ) : (
            <DataTable columns={paymentColumns} emptyText="No hay pagos anulados o corregidos." rows={history.reversed} />
          )}
        </div>
      </div>

      <Modal
        onClose={closePaymentModal}
        open={paymentModalOpen}
        title="Registrar nuevo pago"
      >
        <form className="grid gap-5" onSubmit={handleSubmit(onSubmit)}>
          <div className="surface-muted flex items-start gap-3 p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CreditCard className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-slate-950 dark:text-white">Selecciona el contrato y la cuota</p>
              <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                El saldo se completa automáticamente; puedes reducir el monto para registrar un abono parcial.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Persona del contrato</span>
              <select className="field-input" {...register('cliente_id')}>
                <option value="">Todas las personas</option>
                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>{cliente.nombre}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="field-label">Contrato</span>
              <select
                className="field-input"
                {...register('prestamo_id', { required: requiredMessage('Contrato') })}
              >
                <option value="">Seleccionar contrato</option>
                {loanOptions.map((loan) => (
                  <option key={loan.id} value={loan.id}>
                    {loan.cliente} · saldo {money(loan.saldo ?? loan.total_pagar)}
                  </option>
                ))}
              </select>
              {errors.prestamo_id ? <p className="field-error">{errors.prestamo_id.message}</p> : null}
            </label>
          </div>

          {selectedLoanSummary ? (
            <div className="payment-loan-summary">
              <div>
                <p>Saldo total del préstamo</p>
                <strong>{money(selectedLoanSummary.balance)}</strong>
                <span>
                  {selectedLoanSummary.pendingCount}{' '}
                  {selectedLoanSummary.pendingCount === 1 ? 'cuota pendiente' : 'cuotas pendientes'}
                </span>
              </div>
              <button
                className="btn-secondary border-emerald-300 text-emerald-800 dark:border-emerald-500/30 dark:text-emerald-200"
                disabled={selectedLoanSummary.balance <= 0}
                onClick={openSettlement}
                type="button"
              >
                Liquidar préstamo completo
              </button>
            </div>
          ) : null}

          <label className="block">
            <span className="field-label">Cuota del contrato</span>
            <select
              className="field-input"
              disabled={!selectedLoanId}
              {...register('cuota_id', { required: requiredMessage('Cuota') })}
            >
              <option value="">{selectedLoanId ? 'Seleccionar cuota' : 'Selecciona primero un contrato'}</option>
              {cuotaOptions.map((row) => (
                <option key={row.id} value={row.id}>
                  Cuota #{row.numero} · vence {formatDate(row.fecha_vencimiento)} · saldo {money(row.balance)}
                </option>
              ))}
            </select>
            {errors.cuota_id ? <p className="field-error">{errors.cuota_id.message}</p> : null}
          </label>

          {selectedPaymentTarget ? (
            <div className="payment-target-summary">
              <div>
                <p>Pago para {selectedPaymentTarget.cliente}</p>
                <strong>{money(selectedPaymentTarget.balance)}</strong>
                <span>Saldo de la cuota #{selectedPaymentTarget.numero}</span>
              </div>
              <button
                className="btn-secondary"
                onClick={() => setValue('monto', selectedPaymentTarget.balance, { shouldValidate: true })}
                type="button"
              >
                Usar saldo completo
              </button>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="field-label">Fecha</span>
              <input
                className="field-input"
                type="date"
                {...register('fecha', { required: requiredMessage('Fecha') })}
              />
              {errors.fecha ? <p className="field-error">{errors.fecha.message}</p> : null}
            </label>

            <label className="block">
              <span className="field-label">Método</span>
              <select className="field-input" {...register('metodo')}>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="field-label">Monto</span>
              <input
                className="field-input"
                inputMode="decimal"
                max={selectedPaymentTarget?.balance || undefined}
                min="0.01"
                step="0.01"
                type="number"
                {...register('monto', {
                  required: requiredMessage('Monto'),
                  validate: validatePositiveMoney,
                })}
              />
              {errors.monto ? <p className="field-error">{errors.monto.message}</p> : null}
            </label>
          </div>

          <label className="block">
            <span className="field-label">Observación</span>
            <textarea
              className="field-input min-h-20 resize-y"
              placeholder="Detalle opcional del pago"
              {...register('observacion')}
            />
          </label>

          {paymentError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200" role="alert">
              {paymentError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button className="btn-secondary" disabled={isSubmitting} onClick={closePaymentModal} type="button">
              Cancelar
            </button>
            <button className="btn-primary" disabled={isSubmitting || loading} type="submit">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Registrar pago
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        onClose={closeCorrection}
        open={Boolean(correctingPayment)}
        title={`Corregir pago · Cuota #${correctingPayment?.cuota_numero || ''}`}
      >
        <form className="grid gap-5" onSubmit={handleCorrectionSubmit(correctPayment)}>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/20 dark:bg-amber-500/10">
            <p className="font-semibold text-amber-900 dark:text-amber-200">El pago original no será eliminado.</p>
            <p className="mt-1 text-sm leading-6 text-amber-800 dark:text-amber-300">
              Quedará marcado como corregido y se creará un reemplazo aplicado a la misma cuota.
            </p>
          </div>

          {correctingPayment ? (
            <dl className="surface-muted grid grid-cols-2 gap-4 p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Cliente</dt>
                <dd className="mt-1 font-semibold text-slate-950 dark:text-white">{correctingPayment.cliente}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Monto original</dt>
                <dd className="mt-1 font-semibold text-slate-950 dark:text-white">{money(correctingPayment.monto)}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Máximo permitido</dt>
                <dd className="mt-1 font-semibold text-slate-950 dark:text-white">{money(correctionLimit)}</dd>
              </div>
            </dl>
          ) : null}

          {actionError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200" role="alert">
              {actionError}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Monto corregido</span>
              <input
                className="field-input"
                inputMode="decimal"
                max={correctionLimit || undefined}
                min="0.01"
                step="0.01"
                type="number"
                {...registerCorrection('monto', {
                  required: requiredMessage('Monto'),
                  validate: validatePositiveMoney,
                })}
              />
              {correctionErrors.monto ? <p className="field-error">{correctionErrors.monto.message}</p> : null}
            </label>
            <label className="block">
              <span className="field-label">Fecha corregida</span>
              <input className="field-input" type="date" {...registerCorrection('fecha', { required: true })} />
              {correctionErrors.fecha ? <p className="field-error">Campo obligatorio.</p> : null}
            </label>
            <label className="block">
              <span className="field-label">Método</span>
              <select className="field-input" {...registerCorrection('metodo')}>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Observación corregida</span>
              <input className="field-input" {...registerCorrection('observacion')} />
            </label>
          </div>

          <label className="block">
            <span className="field-label">Motivo de la corrección</span>
            <textarea
              className="field-input min-h-24 resize-y"
              placeholder="Ejemplo: se digitó un monto incorrecto"
              {...registerCorrection('motivo', {
                minLength: { message: 'Escribe al menos 5 caracteres.', value: 5 },
                required: 'El motivo es obligatorio.',
              })}
            />
            {correctionErrors.motivo ? <p className="field-error">{correctionErrors.motivo.message}</p> : null}
          </label>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button className="btn-secondary" disabled={isCorrecting} onClick={closeCorrection} type="button">
              Cancelar
            </button>
            <button className="btn-primary" disabled={isCorrecting} type="submit">
              {isCorrecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar corrección
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        onClose={closeSettlement}
        open={Boolean(settlingLoan)}
        title="Liquidar préstamo anticipadamente"
      >
        <form className="grid gap-5" onSubmit={handleSettlementSubmit(settleLoan)}>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/20 dark:bg-amber-500/10">
            <p className="font-semibold text-amber-900 dark:text-amber-200">Se pagarán todas las cuotas pendientes.</p>
            <p className="mt-1 text-sm leading-6 text-amber-800 dark:text-amber-300">
              La operación aplicará el saldo contractual completo, incluyendo el capital y el interés ya acordado. Si ocurre un error, no se aplicará ningún pago parcial.
            </p>
          </div>

          {settlingLoan ? (
            <dl className="surface-muted grid grid-cols-2 gap-4 p-4 text-sm sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1">
                <dt className="text-slate-500 dark:text-slate-400">Cliente</dt>
                <dd className="mt-1 font-semibold text-slate-950 dark:text-white">{settlingLoan.cliente}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Monto a pagar</dt>
                <dd className="mt-1 font-semibold tabular-nums text-slate-950 dark:text-white">
                  {money(settlingLoan.balance)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Cuotas</dt>
                <dd className="mt-1 font-semibold tabular-nums text-slate-950 dark:text-white">
                  {settlingLoan.pendingCount} pendientes
                </dd>
              </div>
            </dl>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Fecha del pago</span>
              <input className="field-input" type="date" {...registerSettlement('fecha', { required: true })} />
            </label>
            <label className="block">
              <span className="field-label">Método</span>
              <select className="field-input" {...registerSettlement('metodo')}>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="field-label">Observación</span>
            <textarea className="field-input min-h-24 resize-y" {...registerSettlement('observacion')} />
          </label>

          {settlementError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200" role="alert">
              {settlementError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button className="btn-secondary" disabled={isSettling} onClick={closeSettlement} type="button">
              Cancelar
            </button>
            <button className="btn-primary" disabled={isSettling} type="submit">
              {isSettling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Confirmar pago total
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        onClose={closeVoid}
        open={Boolean(voidingPayment)}
        title={`Anular pago · Cuota #${voidingPayment?.cuota_numero || ''}`}
      >
        <div className="grid gap-5">
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-500/20 dark:bg-red-500/10">
            <p className="font-semibold text-red-800 dark:text-red-200">El pago dejará de afectar el saldo.</p>
            <p className="mt-1 text-sm leading-6 text-red-700 dark:text-red-300">
              El registro permanecerá en el historial como anulado y la cuota volverá a pendiente o parcial según sus otros abonos.
            </p>
          </div>

          {voidingPayment ? (
            <dl className="surface-muted grid grid-cols-2 gap-4 p-4 text-sm">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Cliente</dt>
                <dd className="mt-1 font-semibold text-slate-950 dark:text-white">{voidingPayment.cliente}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Monto</dt>
                <dd className="mt-1 font-semibold text-slate-950 dark:text-white">{money(voidingPayment.monto)}</dd>
              </div>
            </dl>
          ) : null}

          <label className="block">
            <span className="field-label">Motivo de la anulación</span>
            <textarea
              className="field-input min-h-24 resize-y"
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="Ejemplo: pago registrado por error"
              value={voidReason}
            />
            {voidReason.length > 0 && voidReason.trim().length < 5 ? (
              <p className="field-error">Escribe al menos 5 caracteres.</p>
            ) : null}
          </label>

          {actionError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200" role="alert">
              {actionError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button className="btn-secondary" disabled={voiding} onClick={closeVoid} type="button">Cancelar</button>
            <button className="btn-danger min-h-11" disabled={voiding || voidReason.trim().length < 5} onClick={voidPayment} type="button">
              {voiding ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
              Anular pago
            </button>
          </div>
        </div>
      </Modal>
    </section>
  )
}
