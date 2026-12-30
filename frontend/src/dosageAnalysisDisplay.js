function quantityText(value, unit) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'Unavailable'
  return `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit || ''}`.trim()
}

export function formatDosageAnalysis(analysis) {
  const schedules = (analysis.dosage_schedules || []).map((schedule) => ({
    ...schedule,
    frequency_label: (schedule.frequency || 'Frequency not recorded').replaceAll('_', ' '),
    timing_label: schedule.scheduled_times?.length
      ? schedule.scheduled_times.map((value) => value.slice(0, 5)).join(', ')
      : 'Timing not recorded',
    daily_use_label: schedule.expected_daily_consumption === null
      ? 'Daily amount unavailable'
      : `${quantityText(schedule.expected_daily_consumption, schedule.consumption_unit)}/day`,
  }))
  const estimatedDays = Number.isFinite(Number(analysis.remaining_days))
    ? `${Math.ceil(Number(analysis.remaining_days))} estimated days`
    : null
  const stockComparisonLabel = analysis.stock_comparison === 'comparable'
    ? `${quantityText(analysis.available_quantity, analysis.quantity_unit)} recorded; ${(analysis.refill_status || '').replaceAll('_', ' ')}${estimatedDays ? ` (${estimatedDays})` : ''}`
    : analysis.stock_comparison === 'no_scheduled_consumption'
      ? 'No scheduled consumption applies today.'
      : 'Unavailable until dosage and stock units are complete and compatible.'

  return {
    prescribedDosage: analysis.prescribed_dosage || 'Not recorded',
    expectedDailyUse: analysis.expected_daily_consumption === null
      ? 'Unavailable'
      : `${quantityText(analysis.expected_daily_consumption, analysis.consumption_unit)}/day`,
    stockComparison: stockComparisonLabel,
    schedules,
    reviewWarnings: [...(analysis.dosage_warnings || []), ...(analysis.potential_conflicts || [])],
  }
}
