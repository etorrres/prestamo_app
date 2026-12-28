import test from 'node:test'
import assert from 'node:assert/strict'
import { money } from '../src/utils/formatters.js'
import { buildPaymentReceipt, paymentReceiptMessage, whatsappUrl } from '../src/utils/whatsapp.js'

const cliente = { id: 'c1', nombre: 'ANA LÓPEZ', telefono: '9876-5432' }
const prestamo = { id: 'a1234567-001', cliente_id: cliente.id, saldo: 500, estado: 'ACTIVO' }
const cuota = { id: 'q1', prestamo_id: prestamo.id, numero: 2 }
const pago = { prestamo_id: prestamo.id, cuota_id: cuota.id, fecha: '2026-12-28', metodo: 'EFECTIVO', monto: '125.50' }
const datos = { cliente, prestamo, cuota, pago }

test('el enlace de WhatsApp lleva el pago y el saldo confirmado del préstamo al teléfono del cliente', () => {
  const receipt = buildPaymentReceipt({
    ...datos,
    resultado: { cuota_saldo: 25, prestamo_saldo: '374.50', prestamo_estado: 'ACTIVO' },
  })
  const message = paymentReceiptMessage(receipt)
  const link = new URL(whatsappUrl(receipt.phone, message))
  assert.equal(link.origin, 'https://wa.me')
  assert.equal(link.pathname, '/50498765432')
  assert.equal(link.searchParams.get('text'), message)
  assert.ok(message.includes(cliente.nombre))
  assert.ok(message.includes('Préstamo *#A1234567*'))
  assert.ok(message.includes('Cuota *#2*'))
  assert.ok(message.includes(`Pago recibido: *${money(125.50)}*`))
  assert.ok(message.includes(`Saldo pendiente del préstamo: *${money(374.50)}*`))
  assert.doesNotMatch(message, /liquidado/i)
})

test('pagar una cuota completa con saldo pendiente en el contrato no genera una liquidación', () => {
  const resultado = { cuota_estado: 'PAGADA', cuota_saldo: 0, prestamo_saldo: '0.01', prestamo_estado: 'ACTIVO' }
  const message = paymentReceiptMessage(buildPaymentReceipt({ ...datos, resultado }))
  assert.ok(message.includes(money(0.01)))
  assert.doesNotMatch(message, /liquida/i)
})

test('la última cuota confirma la liquidación y agradece el pago total', () => {
  const resultado = { cuota_estado: 'PAGADA', prestamo_saldo: '0.00', prestamo_estado: 'PAGADO' }
  const message = paymentReceiptMessage(buildPaymentReceipt({ ...datos, resultado }))
  assert.match(message, /COMPROBANTE DE LIQUIDACIÓN/)
  assert.match(message, /liquidado en su totalidad.*Gracias/)
  assert.ok(message.includes(money(125.50)))
  assert.ok(message.includes(money(0)))
})

test('la liquidación anticipada informa el importe conjunto de las cuotas de ese cliente', () => {
  const receipt = buildPaymentReceipt({
    cliente: { id: 'c2', nombre: 'LUIS', telefono: '+504 8888-7777' },
    prestamo: { id: 'p2', cliente_id: 'c2' },
    pago: { fecha: pago.fecha, metodo: 'TRANSFERENCIA' },
    resultado: { monto_aplicado: '850.25', cuotas_pagadas: 3, prestamo_saldo: 0, prestamo_estado: 'PAGADO' },
  })
  const message = paymentReceiptMessage(receipt)
  assert.equal(receipt.phone, '50488887777')
  assert.match(message, /LUIS/)
  assert.doesNotMatch(message, /ANA LÓPEZ|Cuota \*#/)
  assert.match(message, /Liquidación anticipada de 3 cuotas/)
  assert.ok(message.includes(money(850.25)))
  assert.match(message, /liquidado en su totalidad.*Gracias/)
})

test('el historial distingue el monto de cada movimiento del saldo actual del préstamo', () => {
  const receipt = buildPaymentReceipt({ ...datos, prestamo: { ...prestamo, saldo: 0, estado: 'CERRADO' } })
  const message = paymentReceiptMessage(receipt)
  assert.match(message, /COMPROBANTE DE PAGO/)
  assert.ok(message.includes(money(125.50)))
  assert.ok(message.includes(`Saldo pendiente actual del préstamo: *${money(0)}*`))
  assert.doesNotMatch(message, /Saldo anterior/)
  assert.match(message, /liquidado en su totalidad/)
})

test('descarta movimientos revertidos, datos de otro contrato o cliente y saldos desconocidos', () => {
  for (const estado of ['ANULADO', 'CORREGIDO']) {
    assert.equal(buildPaymentReceipt({ ...datos, pago: { ...pago, estado } }), null)
  }
  assert.equal(buildPaymentReceipt({ ...datos, cliente: { ...cliente, id: 'c2' } }), null)
  assert.equal(buildPaymentReceipt({ ...datos, pago: { ...pago, prestamo_id: 'p2' } }), null)
  assert.equal(buildPaymentReceipt({ ...datos, prestamo: { ...prestamo, saldo: null } }), null)
  assert.equal(buildPaymentReceipt({ ...datos, cliente: { ...cliente, telefono: '123' } }).phone, '')
})

test('el mensaje identifica el mismo número de contrato que el documento impreso', () => {
  const receipt = buildPaymentReceipt({ ...datos, prestamo: { ...prestamo, numero_contrato: 'ct-57' } })
  assert.ok(paymentReceiptMessage(receipt).includes('Préstamo *#CT-57*'))
})
