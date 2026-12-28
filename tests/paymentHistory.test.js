import assert from 'node:assert/strict'
import test from 'node:test'
import { filterPaymentHistory } from '../src/utils/paymentHistory.js'

const pending = [
  { cliente_id: 'a', cliente: 'ANA', prestamo_id: 'p1' },
  { cliente_id: 'b', cliente: 'ANA', prestamo_id: 'p2' },
  { cliente_id: 'a', cliente: 'ANA', prestamo_id: 'p3' },
]
const payments = [
  { ...pending[0], estado: 'APLICADO' },
  { ...pending[1], estado: 'APLICADO' },
  { ...pending[1], estado: 'ANULADO' },
  { ...pending[2], estado: 'CORREGIDO' },
  { ...pending[0], estado: 'ANULADO' },
]

test('filtra las tres pestañas por cliente, incluyendo todos sus préstamos aunque haya nombres iguales', () => {
  assert.deepEqual(filterPaymentHistory(pending, payments, 'a'), {
    pending: [pending[0], pending[2]],
    applied: [payments[0]],
    reversed: [payments[3], payments[4]],
  })
})

test('un cliente sin movimientos deja las tres pestañas vacías y quitar el filtro recupera el historial', () => {
  assert.deepEqual(filterPaymentHistory(pending, payments, 'c'), { pending: [], applied: [], reversed: [] })
  assert.deepEqual(filterPaymentHistory(pending, payments, ''), {
    pending,
    applied: payments.slice(0, 2),
    reversed: payments.slice(2),
  })
})
