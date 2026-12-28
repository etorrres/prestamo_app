import test from 'node:test'
import assert from 'node:assert/strict'
import { canCollectLoan, canVoidLoan, portfolioRows } from '../src/utils/portfolio.js'
import { rankCustomersByPunctuality } from '../src/utils/customerRanking.js'
import { filterPaymentHistory } from '../src/utils/paymentHistory.js'

test('solo se ofrece anular contratos activos sin pagos aplicados', () => {
  assert.equal(canVoidLoan({ estado: 'ACTIVO', hasPaymentHistory: true, hasAppliedPayments: false }), true)
  assert.equal(canVoidLoan({ estado: 'ACTIVO', hasAppliedPayments: true }), false)
  for (const estado of ['CERRADO', 'PAGADO', 'CANCELADO', 'ANULADO']) {
    assert.equal(canVoidLoan({ estado }), false)
  }
})

test('el contrato anulado sale de cartera, cobros y puntualidad, pero conserva los movimientos revertidos', () => {
  const active = { id: 'a', cliente_id: 'c', estado: 'ACTIVO' }
  const voided = { id: 'b', cliente_id: 'c', estado: 'ANULADO' }
  const closed = { id: 'd', cliente_id: 'c', estado: 'CERRADO' }
  const due = { prestamo_id: 'a', total: 100, fecha_vencimiento: '2026-12-30' }
  const removed = { prestamo_id: 'b', total: 800, fecha_vencimiento: '2026-10-01' }
  const paid = { prestamo_id: 'd', total: 50, pagado: 50, fecha_pago: '2026-10-01', fecha_vencimiento: '2026-10-01' }
  const reversed = { prestamo_id: 'b', cliente_id: 'c', estado: 'ANULADO' }
  const applied = { prestamo_id: 'd', cliente_id: 'c', estado: 'APLICADO' }
  const portfolio = portfolioRows([active, voided, closed], [due, removed, paid], [reversed, applied])
  assert.deepEqual(portfolio.loans, [active, closed])
  assert.deepEqual(portfolio.installments, [due, paid])
  assert.deepEqual(portfolio.payments, [applied])
  assert.equal(canCollectLoan(voided), false)
  assert.equal(canCollectLoan(active), true)
  const [customer] = rankCustomersByPunctuality({ ...portfolio, clients: [{ id: 'c' }], today: '2026-12-28' })
  assert.equal(customer.puntualidad, 100)
  assert.deepEqual(filterPaymentHistory([], [reversed, applied], 'c').reversed, [reversed])
})
