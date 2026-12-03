// Money helpers for the cart / payment picker (C-11, C-13).

// ₹1,005 · ₹6.12 · -₹0.12 (Indian digit grouping, paise only when present).
export const formatRupees = amount => {
  const value = Number(amount) || 0
  const abs = Math.abs(value)
  const text = abs.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(abs) ? 0 : 2, maximumFractionDigits: 2 })
  return `${value < 0 ? '-' : ''}₹${text}`
}

// The quote's precise (non-COD) total, whatever method it was calculated for.
const preciseTotal = bill => Number((bill.grandTotal - (bill.roundOff || 0)).toFixed(2))

// What the customer pays with `method`: COD is rounded to a whole rupee (same rule as the
// backend's applyCodRounding), UPI/card keep the precise total.
export const totalForMethod = (bill, method) => {
  if (!bill) return null
  const total = preciseTotal(bill)
  return method === 'cod' ? Math.round(total) : total
}

// The COD round-off adjustment (e.g. -0.12) for this quote; 0 when the total is already whole.
export const codRoundOff = bill => {
  if (!bill) return 0
  const total = preciseTotal(bill)
  return Number((Math.round(total) - total).toFixed(2))
}
