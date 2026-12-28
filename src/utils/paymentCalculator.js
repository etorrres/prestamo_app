function toCents(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 0
  return Math.round(number * 100)
}

function fromCents(value) {
  return Number((value / 100).toFixed(2))
}

export function recoveryPercentage(recovered, remaining) {
  const paid = toCents(recovered)
  const balance = toCents(remaining)
  if (!paid) return 0
  if (!balance) return 100
  return Math.min(99.99, Math.round((paid * 10000) / (paid + balance)) / 100)
}

export function installmentBalance(installment) {
  return fromCents(Math.max(0, toCents(installment?.total) - toCents(installment?.pagado)))
}

export function applyPaymentToInstallment(installment, amount, paymentDate) {
  const amountCents = toCents(amount)
  const totalCents = toCents(installment?.total)
  const paidCents = toCents(installment?.pagado)
  const balanceCents = Math.max(0, totalCents - paidCents)

  if (amountCents <= 0) throw new Error('El abono debe ser mayor que cero.')
  if (balanceCents <= 0) throw new Error('La cuota ya está pagada.')
  if (amountCents > balanceCents) throw new Error('El abono no puede superar el saldo de la cuota.')

  const nextPaidCents = paidCents + amountCents
  const isPaid = nextPaidCents === totalCents

  return {
    ...installment,
    estado: isPaid ? 'PAGADA' : 'PARCIAL',
    fecha_pago: isPaid ? paymentDate : null,
    pagado: fromCents(nextPaidCents),
    saldo: fromCents(totalCents - nextPaidCents),
  }
}

export function rebuildInstallmentFromPayments(installment, payments = []) {
  const totalCents = toCents(installment?.total)
  let paidCents = 0
  let lastPaymentDate = null

  for (const payment of payments) {
    if ((payment.estado || 'APLICADO') !== 'APLICADO') continue
    paidCents += toCents(payment.monto)
    if (payment.fecha && (!lastPaymentDate || payment.fecha > lastPaymentDate)) {
      lastPaymentDate = payment.fecha
    }
  }

  if (paidCents > totalCents) {
    throw new Error('Los pagos aplicados superan el total de la cuota.')
  }

  const isPaid = totalCents > 0 && paidCents === totalCents
  return {
    ...installment,
    estado: paidCents === 0 ? 'PENDIENTE' : isPaid ? 'PAGADA' : 'PARCIAL',
    fecha_pago: isPaid ? lastPaymentDate : null,
    pagado: fromCents(paidCents),
    saldo: fromCents(totalCents - paidCents),
  }
}

export function buildLoanSettlement(installments = [], paymentDate) {
  const payments = []
  let amountCents = 0

  const settledInstallments = installments.map((installment) => {
    const totalCents = toCents(installment?.total)
    const paidCents = Math.min(toCents(installment?.pagado), totalCents)
    const balanceCents = Math.max(0, totalCents - paidCents)
    if (balanceCents === 0) return { ...installment }

    amountCents += balanceCents
    payments.push({
      cuota_id: installment.id,
      monto: fromCents(balanceCents),
    })

    return {
      ...installment,
      estado: 'PAGADA',
      fecha_pago: paymentDate,
      pagado: fromCents(totalCents),
      saldo: 0,
    }
  })

  return {
    cuotas: payments.length,
    installments: settledInstallments,
    monto: fromCents(amountCents),
    payments,
  }
}

export function summarizeLoanInstallments(installments = []) {
  let capitalCents = 0
  let interestCents = 0
  let paidCents = 0
  let totalCents = 0

  for (const installment of installments) {
    capitalCents += toCents(installment.capital)
    interestCents += toCents(installment.interes)
    paidCents += Math.min(toCents(installment.pagado), toCents(installment.total))
    totalCents += toCents(installment.total)
  }

  const balanceCents = Math.max(0, totalCents - paidCents)

  return {
    capital: fromCents(capitalCents),
    estado: installments.length > 0 && balanceCents === 0 ? 'PAGADO' : 'ACTIVO',
    interes: fromCents(interestCents),
    pagado: fromCents(paidCents),
    saldo: fromCents(balanceCents),
    total: fromCents(totalCents),
  }
}
