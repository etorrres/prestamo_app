export function canVoidLoan(loan) {
  return (loan.estado || 'ACTIVO') === 'ACTIVO' && !loan.hasAppliedPayments
}

export function canCollectLoan(loan) {
  return Boolean(loan) && !['ANULADO', 'CERRADO'].includes(loan.estado)
}

// El historial de Pagos conserva los movimientos revertidos incluso si se anula el contrato.
export function portfolioRows(loans, installments, payments = []) {
  const included = loans.filter((loan) => loan.estado !== 'ANULADO')
  const ids = new Set(included.map((loan) => loan.id))
  const belongsToPortfolio = (row) => ids.has(row.prestamo_id)
  return {
    loans: included,
    installments: installments.filter(belongsToPortfolio),
    payments: payments.filter(belongsToPortfolio),
  }
}
