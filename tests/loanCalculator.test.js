import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateLoan } from '../src/utils/loanCalculator.js'

function sum(rows, field) {
  return Number(rows.reduce((total, row) => total + Number(row[field] || 0), 0).toFixed(2))
}

test('distribuye capital e interés sin perder centavos', () => {
  const loan = calculateLoan({
    fechaInicio: '2026-01-31',
    fechaInicioPago: '2026-01-31',
    frecuencia: 'MENSUAL',
    interesPorcentaje: 10,
    monto: 10000,
    plazoMeses: 3,
  })

  assert.equal(loan.totalPagar, 11000)
  assert.equal(sum(loan.cuotas, 'capital'), 10000)
  assert.equal(sum(loan.cuotas, 'interes'), 1000)
  assert.equal(sum(loan.cuotas, 'total'), 11000)
  assert.deepEqual(loan.cuotas.map((row) => row.fecha_vencimiento), ['2026-01-31', '2026-02-28', '2026-03-31'])
})

test('conserva totales exactos con decimales y cuotas quincenales', () => {
  const loan = calculateLoan({
    fechaInicio: '2026-03-10',
    fechaInicioPago: '2026-03-10',
    frecuencia: 'QUINCENAL',
    interesPorcentaje: 7.5,
    monto: 1000.01,
    plazoMeses: 2,
  })

  assert.equal(loan.cantidadCuotas, 4)
  assert.equal(sum(loan.cuotas, 'capital'), loan.monto)
  assert.equal(sum(loan.cuotas, 'interes'), loan.interesTotal)
  assert.equal(sum(loan.cuotas, 'total'), loan.totalPagar)
  assert.deepEqual(loan.cuotas.map((row) => row.fecha_vencimiento), [
    '2026-03-16',
    '2026-04-01',
    '2026-04-16',
    '2026-05-01',
  ])
})

test('los vencimientos quincenales no saltan meses cortos ni el cambio de año', () => {
  for (const [fechaInicioPago, expected] of [
    ['2026-01-29', '2026-02-01'], ['2026-01-31', '2026-02-01'], ['2024-01-30', '2024-02-01'],
    ['2026-03-31', '2026-04-01'], ['2026-12-31', '2027-01-01'], ['2026-05-16', '2026-05-16'],
  ]) {
    const loan = calculateLoan({ fechaInicioPago, monto: 1000, frecuencia: 'QUINCENAL', plazoMeses: 2 })
    assert.equal(loan.cuotas[0].fecha_vencimiento, expected)
    assert.deepEqual(loan.cuotas.map((c) => c.fecha_vencimiento.slice(-2)), expected.endsWith('16')
      ? ['16', '01', '16', '01'] : ['01', '16', '01', '16'])
  }
})

test('redondea los intereses a medio centavo y conserva el capital', () => {
  for (const [monto, expected] of [[50, 0.57], [250, 2.83], [750, 8.48], [1050, 11.87]]) {
    const result = calculateLoan({ monto, interesPorcentaje: 1.13, plazoMeses: 6 })
    assert.equal(result.interesTotal, expected)
    assert.equal(sum(result.cuotas, 'interes'), expected)
    assert.equal(sum(result.cuotas, 'capital'), monto)
  }
})

test('distribuye centavos si faltan lempiras enteros y rechaza calendarios imposibles', () => {
  const loan = calculateLoan({ monto: 2, plazoMeses: 3 })
  assert.deepEqual(loan.cuotas.map((c) => c.total), [0.67, 0.67, 0.66])
  for (const plazoMeses of [0, -1, 1.5, 1e10, 4]) {
    const invalid = calculateLoan({ monto: 0.03, plazoMeses })
    assert.ok(invalid.error)
    assert.equal(invalid.cuotas.length, 0)
  }
})
