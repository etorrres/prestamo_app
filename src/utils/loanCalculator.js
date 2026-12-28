import { inputDate } from './formatters.js'

function cents(value) {
  return Math.round((Number(value) || 0) * 100)
}

function currencyFromCents(value) {
  return Number((value / 100).toFixed(2))
}

function distributeCents(totalCents, count, preferWhole = true) {
  if (preferWhole && totalCents % 100 === 0 && totalCents >= count * 100) {
    const totalWhole = totalCents / 100
    const baseWhole = Math.floor(totalWhole / count)
    const remainingWhole = totalWhole % count
    return Array.from({ length: count }, (_, index) => (baseWhole + (index < remainingWhole ? 1 : 0)) * 100)
  }

  const base = Math.floor(totalCents / count)
  const remaining = totalCents % count
  return Array.from({ length: count }, (_, index) => base + (index < remaining ? 1 : 0))
}

function distributeWithinLimits(totalCents, limits) {
  const parts = distributeCents(totalCents, limits.length)
  let pending = 0

  for (let index = 0; index < parts.length; index += 1) {
    if (parts[index] > limits[index]) {
      pending += parts[index] - limits[index]
      parts[index] = limits[index]
    }
  }

  let index = 0
  let guard = 0
  while (pending > 0 && guard < parts.length * 4) {
    const capacity = limits[index] - parts[index]
    const amount = Math.min(capacity, pending)
    if (amount > 0) {
      parts[index] += amount
      pending -= amount
    }
    index = (index + 1) % parts.length
    guard += 1
  }

  return parts
}

function addMonths(date, amount) {
  const next = new Date(date)
  const day = next.getDate()
  next.setMonth(next.getMonth() + amount)
  if (next.getDate() < day) next.setDate(0)
  return next
}

function fortnightDate(date, index) {
  const next = new Date(date)
  const day = date.getDate()
  const halfMonth = (day === 1 ? 0 : day <= 16 ? 1 : 2) + index
  // Cambiar mes y día juntos evita que el 31 de enero desborde febrero.
  next.setMonth(date.getMonth() + Math.floor(halfMonth / 2), halfMonth % 2 ? 16 : 1)
  return next
}

export function loanInterest(monto, rate) {
  // Porcentaje en centésimas. Redondear una sola vez como numeric de PostgreSQL.
  const product = BigInt(cents(monto)) * BigInt(cents(rate))
  return Number((product + 5000n) / 10000n) / 100
}

export function calculateLoan({
  fechaInicio,
  fechaInicioPago,
  frecuencia,
  interesPorcentaje,
  monto,
  plazoMeses,
}) {
  const months = Number(plazoMeses)
  const fortnightly = frecuencia === 'QUINCENAL'
  const count = months * (fortnightly ? 2 : 1)
  const start = new Date(`${fechaInicioPago || fechaInicio || inputDate()}T00:00:00`)
  const dueDateAt = (index) => fortnightly ? fortnightDate(start, index) : addMonths(start, index)
  const invalid = (error) => ({ error, cuotas: [], cantidadCuotas: 0 })
  if (!Number.isInteger(months) || months < 1) return invalid('El plazo debe ser un número entero de meses.')
  const lastYear = dueDateAt(count - 1).getFullYear()
  if (!Number.isFinite(lastYear) || lastYear > 9999) return invalid('El plazo supera las fechas admitidas.')
  const principalCents = cents(monto)
  if (!Number.isSafeInteger(principalCents) || principalCents < 1) return invalid('El capital debe ser positivo.')
  if (!Number.isSafeInteger(cents(interesPorcentaje)) || Number(interesPorcentaje) < 0) {
    return invalid('El interés debe ser un porcentaje válido no negativo.')
  }
  const interestCents = cents(loanInterest(monto, interesPorcentaje))
  const totalCents = principalCents + interestCents
  if (totalCents >= 1e14) return invalid('El total supera el monto admitido.')
  if (totalCents < count) return invalid('El monto no alcanza para asignar un centavo a cada cuota.')
  const totalParts = distributeCents(totalCents, count)
  const interestParts = distributeWithinLimits(interestCents, totalParts)

  const cuotas = Array.from({ length: count }, (_, index) => {
    const totalPartCents = totalParts[index]
    const interestPartCents = interestParts[index]
    const capitalCents = totalPartCents - interestPartCents
    const dueDate = dueDateAt(index)

    return {
      capital: currencyFromCents(capitalCents),
      estado: 'PENDIENTE',
      fecha_vencimiento: inputDate(dueDate),
      interes: currencyFromCents(interestPartCents),
      numero: index + 1,
      total: currencyFromCents(totalPartCents),
    }
  })

  return {
    cantidadCuotas: count,
    cuotas,
    interesTotal: currencyFromCents(interestCents),
    monto: currencyFromCents(principalCents),
    totalPagar: currencyFromCents(totalCents),
  }
}

export function loanStatusFromInstallments(cuotas = []) {
  if (!cuotas.length) return 'ACTIVO'
  return cuotas.every((cuota) => cuota.estado === 'PAGADA') ? 'PAGADO' : 'ACTIVO'
}

export function getInstallmentVisualState(cuota) {
  if (cuota.estado === 'PAGADA') return 'PAGADA'
  const today = inputDate()
  const due = String(cuota.fecha_vencimiento || '').slice(0, 10)
  if (due < today) return 'VENCIDA'
  if (due === today) return 'HOY'
  const diff = Math.ceil((new Date(`${due}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86_400_000)
  if (diff <= 3) return 'PROXIMA'
  if (cuota.estado === 'PARCIAL') return 'PARCIAL'
  return 'PENDIENTE'
}
