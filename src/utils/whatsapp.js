import { formatDate, formatPhone, getContractNumber, money, safeText } from './formatters.js'
import { normalizePhone } from './validators.js'

export function whatsappUrl(phone, message) {
  const digits = String(phone || '').replace(/\D/g, '')
  const hondurasPhone = digits.startsWith('504') ? digits : `504${digits}`
  return `https://wa.me/${hondurasPhone}?text=${encodeURIComponent(message)}`
}

export function openWhatsapp(phone, message) {
  window.open(whatsappUrl(phone, message), '_blank', 'noopener,noreferrer')
}

export function preventiveReminder({ acreedora, cliente, cuota }) {
  return `Hola ${cliente.nombre}. Le saluda ${acreedora.nombre}. Le recordamos que el saldo de su cuota ${cuota.numero} por ${money(cuota.saldo ?? cuota.total)} vence el ${formatDate(cuota.fecha_vencimiento)}. Telefono registrado: ${formatPhone(cliente.telefono)}.`
}

export function overdueReminder({ acreedora, cliente, cuota }) {
  return `Hola ${cliente.nombre}. El saldo de su cuota ${cuota.numero} por ${money(cuota.saldo ?? cuota.total)} se encuentra vencido desde el ${formatDate(cuota.fecha_vencimiento)}. Favor comunicarse con ${acreedora.nombre} para regularizar el pago.`
}

export function buildPaymentReceipt({ cliente, prestamo, cuota, pago, resultado }) {
  if (!cliente || !prestamo || cliente.id !== prestamo.cliente_id) return null
  if (prestamo.estado === 'ANULADO') return null
  if (pago.estado && pago.estado !== 'APLICADO') return null
  if (pago.prestamo_id && pago.prestamo_id !== prestamo.id) return null
  if (cuota && cuota.prestamo_id !== prestamo.id) return null

  // Al reenviar desde el historial solo conocemos el saldo actual del contrato.
  const saldo = resultado ? resultado.prestamo_saldo : prestamo.saldo
  const estado = resultado ? resultado.prestamo_estado : prestamo.estado
  const monto = Number(resultado?.monto_aplicado ?? pago.monto)
  if (saldo == null || saldo === '' || !Number.isFinite(Number(saldo)) || Number(saldo) < 0) return null
  if (!Number.isFinite(monto) || monto <= 0) return null

  return {
    cliente,
    prestamo,
    cuota,
    cuotasPagadas: resultado?.cuotas_pagadas,
    fecha: pago.fecha,
    metodo: pago.metodo,
    monto,
    phone: normalizePhone(cliente.telefono),
    saldoAnterior: resultado ? (Math.round(Number(saldo) * 100) + Math.round(monto * 100)) / 100 : null,
    saldoPendiente: Number(saldo),
    liquidado: Number(saldo) === 0 && ['PAGADO', 'CERRADO'].includes(estado),
  }
}

export function paymentReceiptMessage({
  acreedora,
  cliente,
  cuota,
  cuotasPagadas,
  fecha,
  liquidado,
  metodo,
  monto,
  prestamo,
  saldoAnterior,
  saldoPendiente,
}) {
  const loanNumber = getContractNumber(prestamo)
  const historial = saldoAnterior == null

  return [
    liquidado && !historial ? '*COMPROBANTE DE LIQUIDACIÓN*' : '*COMPROBANTE DE PAGO*',
    '',
    `Hola, *${safeText(cliente.nombre)}*. Confirmamos su pago del ${formatDate(fecha)}.`,
    '',
    `Préstamo *#${loanNumber || 'N/D'}*`,
    ...(cuotasPagadas ? [`Liquidación anticipada de ${cuotasPagadas} ${cuotasPagadas === 1 ? 'cuota' : 'cuotas'}`] : []),
    ...(cuota ? [`Cuota *#${cuota.numero}*`] : []),
    `Método de pago: *${safeText(metodo)}*`,
    `Pago recibido: *${money(monto)}*`,
    ...(historial ? [] : [`Saldo anterior: ${money(saldoAnterior)}`]),
    `Saldo pendiente${historial ? ' actual' : ''} del préstamo: *${money(saldoPendiente)}*`,
    '',
    liquidado
      ? 'Su préstamo está *liquidado en su totalidad*. ¡Gracias por completar el pago y por su confianza!'
      : '¡Gracias por su pago!',
    safeText(acreedora?.nombre, 'Préstamos Keydi'),
  ].join('\n')
}
