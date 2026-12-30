export const REFILL_STATUS_LABELS = Object.freeze({
  sufficient_stock: 'Sufficient',
  running_low: 'Running low',
  refill_required: 'Refill soon',
  out_of_stock: 'Out of stock',
  unavailable: 'Estimate unavailable',
  discontinued: 'Discontinued',
})

export function refillStatusLabel(status) {
  return REFILL_STATUS_LABELS[status] ?? 'Estimate unavailable'
}
