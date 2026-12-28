import test from 'node:test'
import assert from 'node:assert/strict'
import { contractSchedule } from '../src/utils/contractSchedule.js'
import { calculateLoan } from '../src/utils/loanCalculator.js'

const loan = {
  monto: 10000, interes_porcentaje: 10, interes_total: 1000, total_pagar: 11000,
  frecuencia: 'MENSUAL', plazo_meses: 3,
}
const { cuotas } = calculateLoan({
  monto: loan.monto, interesPorcentaje: loan.interes_porcentaje, fechaInicioPago: '2026-01-31',
  frecuencia: loan.frecuencia, plazoMeses: loan.plazo_meses,
})

test('el contrato y el pagaré indican las cuotas con su valor real, incluida la última', () => {
  const schedule = contractSchedule(loan, cuotas)
  assert.equal(schedule.amountText, '2 cuotas de L 3,667 cada una y 1 cuota de L 3,666')
  assert.equal(schedule.matchesTerm, true)
  assert.equal(schedule.matchesRate, true)
  assert.equal(schedule.consistent, true)
})

test('detecta un calendario incompleto y diferencias con los términos originales', () => {
  const shortened = cuotas.slice(0, 2)
  assert.equal(contractSchedule(loan, shortened).consistent, false)
  const changed = { ...loan, monto: 6667, interes_total: 667, total_pagar: 7334 }
  const result = contractSchedule(changed, shortened)
  assert.equal(result.consistent, true)
  assert.equal(result.matchesTerm, false)
  assert.equal(result.matchesRate, false)
  assert.equal(result.lastDue, '2026-02-28')
  assert.equal(contractSchedule(loan, []), null)
})
