import { installmentBalance } from './paymentCalculator.js'

function percentage(part, total) {
  if (!total) return null
  return Math.round((part / total) * 100)
}

export function customerRatingLabel(rate) {
  if (rate === null) return 'Sin historial'
  if (rate >= 90) return 'Excelente'
  if (rate >= 75) return 'Bueno'
  if (rate >= 50) return 'Regular'
  return 'En riesgo'
}

export function rankCustomersByPunctuality({ clients = [], installments = [], loans = [], today }) {
  const loanOwners = new Map(loans.map((loan) => [loan.id, loan.cliente_id]))
  const borrowerIds = new Set(loanOwners.values())
  const summaries = new Map(
    clients.filter((client) => borrowerIds.has(client.id)).map((client) => [
      client.id,
      {
        atrasadas: 0,
        evaluadas: 0,
        id: client.id,
        nombre: client.nombre || 'Sin nombre',
        pagadas: 0,
        puntuales: 0,
        vencidas: 0,
      },
    ]),
  )

  for (const installment of installments) {
    const clientId = loanOwners.get(installment.prestamo_id)
    const summary = summaries.get(clientId)
    const dueDate = String(installment.fecha_vencimiento || '').slice(0, 10)
    if (!summary || !dueDate) continue

    const paymentDate = String(installment.fecha_pago || '').slice(0, 10)
    const isPaid = installmentBalance(installment) === 0 && Number(installment.total || 0) > 0
    const isOverdue = !isPaid && dueDate < today
    const hasVerifiablePayment = isPaid && Boolean(paymentDate)

    if (!isOverdue && !hasVerifiablePayment) continue

    summary.evaluadas += 1
    if (isOverdue) {
      summary.vencidas += 1
      continue
    }

    summary.pagadas += 1
    if (paymentDate <= dueDate) summary.puntuales += 1
    else summary.atrasadas += 1
  }

  return [...summaries.values()]
    .map((summary) => {
      const puntualidad = percentage(summary.puntuales, summary.evaluadas)
      return {
        ...summary,
        calificacion: customerRatingLabel(puntualidad),
        puntualidad,
      }
    })
    .sort((a, b) => {
      if (a.puntualidad === null && b.puntualidad !== null) return 1
      if (a.puntualidad !== null && b.puntualidad === null) return -1
      if (a.puntualidad !== b.puntualidad) return (b.puntualidad ?? -1) - (a.puntualidad ?? -1)
      if (a.evaluadas !== b.evaluadas) return b.evaluadas - a.evaluadas
      if (a.vencidas !== b.vencidas) return a.vencidas - b.vencidas
      return a.nombre.localeCompare(b.nombre, 'es')
    })
}
