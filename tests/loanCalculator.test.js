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
