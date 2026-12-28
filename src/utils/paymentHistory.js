export function filterPaymentHistory(pendingInstallments, payments, clientId) {
  const matchesClient = (row) => !clientId || row.cliente_id === clientId
  const pending = clientId ? pendingInstallments.filter(matchesClient) : pendingInstallments
  const applied = []
  const reversed = []

  for (const payment of payments) {
    if (!matchesClient(payment)) continue
    if (payment.estado === 'APLICADO') applied.push(payment)
    if (payment.estado === 'ANULADO' || payment.estado === 'CORREGIDO') reversed.push(payment)
  }
  return { pending, applied, reversed }
}
