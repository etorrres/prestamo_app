import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyPaymentToInstallment,
  buildLoanSettlement,
  installmentBalance,
  rebuildInstallmentFromPayments,
  recoveryPercentage,
  summarizeLoanInstallments,
} from '../src/utils/paymentCalculator.js'

test('registra un abono parcial sin marcar la cuota como pagada', () => {
  const result = applyPaymentToInstallment({ total: 1000, pagado: 200 }, 300, '2026-12-01')

  assert.equal(result.pagado, 500)
  assert.equal(result.saldo, 500)
  assert.equal(result.estado, 'PARCIAL')
  assert.equal(result.fecha_pago, null)
})

test('marca la cuota como pagada cuando el abono cubre exactamente el saldo', () => {
  const result = applyPaymentToInstallment({ total: 1000, pagado: 750 }, 250, '2026-12-01')

  assert.equal(result.pagado, 1000)
  assert.equal(result.saldo, 0)
  assert.equal(result.estado, 'PAGADA')
  assert.equal(result.fecha_pago, '2026-12-01')
})

test('rechaza sobrepagos y montos no positivos', () => {
  assert.throws(
    () => applyPaymentToInstallment({ total: 100, pagado: 90 }, 10.01, '2026-12-01'),
    /no puede superar/,
  )
  assert.throws(() => applyPaymentToInstallment({ total: 100, pagado: 0 }, 0, '2026-12-01'), /mayor que cero/)
})

test('trata valores nulos heredados como cero', () => {
  assert.equal(installmentBalance({ total: 125.5, pagado: null }), 125.5)
  const result = applyPaymentToInstallment({ total: 125.5, pagado: null }, 25.5, '2026-12-01')
  assert.equal(result.pagado, 25.5)
  assert.equal(result.saldo, 100)
})

test('recalcula una cuota ignorando pagos anulados o corregidos', () => {
  const result = rebuildInstallmentFromPayments(
    { total: 1000 },
    [
      { estado: 'CORREGIDO', fecha: '2026-12-01', monto: 600 },
      { estado: 'APLICADO', fecha: '2026-12-02', monto: 350 },
      { estado: 'ANULADO', fecha: '2026-12-03', monto: 100 },
    ],
  )

  assert.equal(result.pagado, 350)
  assert.equal(result.saldo, 650)
  assert.equal(result.estado, 'PARCIAL')
  assert.equal(result.fecha_pago, null)
})

test('una anulación total devuelve la cuota a pendiente', () => {
  const result = rebuildInstallmentFromPayments(
    { total: 500 },
    [{ estado: 'ANULADO', fecha: '2026-12-01', monto: 500 }],
  )

  assert.equal(result.pagado, 0)
  assert.equal(result.saldo, 500)
  assert.equal(result.estado, 'PENDIENTE')
})

test('rechaza historiales con pagos aplicados superiores a la cuota', () => {
  assert.throws(
    () => rebuildInstallmentFromPayments({ total: 100 }, [{ estado: 'APLICADO', monto: 100.01 }]),
    /superan el total/,
  )
})

test('calcula saldos usando centavos y cierra solo una cartera completamente pagada', () => {
  const partial = [
    { capital: 333.34, interes: 33.33, total: 366.67, pagado: 100 },
    { capital: 333.33, interes: 33.34, total: 366.67, pagado: 366.67 },
    { capital: 333.33, interes: 33.33, total: 366.66, pagado: 0 },
  ]

  assert.deepEqual(summarizeLoanInstallments(partial), {
    capital: 1000,
    estado: 'ACTIVO',
    interes: 100,
    pagado: 466.67,
    saldo: 633.33,
    total: 1100,
  })

  const paid = partial.map((row) => ({ ...row, pagado: row.total }))
  assert.equal(summarizeLoanInstallments(paid).estado, 'PAGADO')
  assert.equal(installmentBalance(paid[0]), 0)
})

test('liquida anticipadamente todas las cuotas pendientes por el saldo contractual exacto', () => {
  const result = buildLoanSettlement(
    [
      { id: 'pagada', total: 100, pagado: 100, estado: 'PAGADA' },
      { id: 'parcial', total: 250.55, pagado: 50.1, estado: 'PARCIAL' },
      { id: 'pendiente', total: 99.99, pagado: 0, estado: 'PENDIENTE' },
    ],
    '2026-12-02',
  )

  assert.equal(result.monto, 300.44)
  assert.equal(result.cuotas, 2)
  assert.deepEqual(result.payments, [
    { cuota_id: 'parcial', monto: 200.45 },
    { cuota_id: 'pendiente', monto: 99.99 },
  ])
  assert.equal(result.installments[0].estado, 'PAGADA')
  assert.equal(result.installments[1].pagado, 250.55)
  assert.equal(result.installments[1].fecha_pago, '2026-12-02')
  assert.equal(result.installments[2].saldo, 0)
})

test('una liquidación sin saldo no crea movimientos nuevos', () => {
  const result = buildLoanSettlement([{ id: 'pagada', total: 10.01, pagado: 10.01 }], '2026-12-02')

  assert.equal(result.monto, 0)
  assert.equal(result.cuotas, 0)
  assert.deepEqual(result.payments, [])
})

test('el dashboard solo muestra recuperación completa cuando el saldo llega a cero', () => {
  assert.equal(recoveryPercentage(0, 0), 0)
  assert.equal(recoveryPercentage(100, 200), 33.33)
  assert.equal(recoveryPercentage(9999.99, 0.01), 99.99)
  assert.equal(recoveryPercentage(10000, 0), 100)
})
