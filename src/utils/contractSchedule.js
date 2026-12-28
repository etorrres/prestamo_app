import { lempiras } from './formatters.js'
import { loanInterest } from './loanCalculator.js'
import { summarizeLoanInstallments } from './paymentCalculator.js'

export function contractSchedule(loan, installments) {
  if (!loan || !installments.length) return null
  const totals = summarizeLoanInstallments(installments)
  const consistent = installments.every((row) => Number(row.total) > 0 && row.fecha_vencimiento &&
    Math.round(row.capital * 100) + Math.round(row.interes * 100) === Math.round(row.total * 100)) &&
    totals.capital === Number(loan.monto) &&
    totals.interes === Number(loan.interes_total) && totals.total === Number(loan.total_pagar)
  const fortnightly = (loan.frecuencia_pago || loan.frecuencia) === 'QUINCENAL'
  const groups = []
  for (const installment of installments) {
    const amount = Number(installment.total)
    const last = groups.at(-1)
    if (last?.amount === amount) last.count += 1
    else groups.push({ count: 1, amount })
  }
  const parts = groups.map(({ count, amount }) =>
    `${count} ${count === 1 ? 'cuota' : 'cuotas'} de ${lempiras(amount)}${count > 1 ? ' cada una' : ''}`,
  )
  return {
    consistent,
    totals,
    amountText: new Intl.ListFormat('es-HN').format(parts),
    frequency: fortnightly ? 'quincenal' : 'mensual',
    matchesRate: loanInterest(loan.monto, loan.interes_porcentaje) === totals.interes,
    matchesTerm: installments.length === Number(loan.plazo_meses) * (fortnightly ? 2 : 1),
    firstDue: installments[0].fecha_vencimiento,
    lastDue: installments.at(-1).fecha_vencimiento,
  }
}
