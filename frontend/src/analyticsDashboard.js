export function buildAnalyticsOverview(medicines = [], report = null, refillPredictions = []) {
  const summary = report?.summary || {}
  const upcomingRefills = refillPredictions.filter(
    (prediction) =>
      prediction.is_active &&
      ['running_low', 'refill_required', 'out_of_stock'].includes(prediction.refill_status),
  )

  return {
    totalMedicines: medicines.length,
    activeMedications: medicines.filter((medicine) => medicine.is_active).length,
    totalScheduledDoses: summary.total_scheduled_doses ?? 0,
    dosesTaken: summary.taken_doses ?? 0,
    missedDoses: summary.missed_doses ?? 0,
    snoozedDoses: summary.postponed_doses ?? 0,
    upcomingRefills: upcomingRefills.length,
    refillRequired: upcomingRefills.filter(
      (prediction) => prediction.refill_status === 'refill_required',
    ).length,
    outOfStock: upcomingRefills.filter(
      (prediction) => prediction.refill_status === 'out_of_stock',
    ).length,
    runningLow: upcomingRefills.filter(
      (prediction) => prediction.refill_status === 'running_low',
    ).length,
    adherencePercentage: summary.adherence_percentage ?? null,
  }
}

export function refillHistoryCategory(reminder, today) {
  if (reminder.status === 'resolved') return 'completed'
  return reminder.estimated_depletion_date < today ? 'overdue' : 'upcoming'
}

export function filterRefillHistory(reminders = [], category = 'all', medicineId = '', today) {
  return reminders.filter((reminder) => {
    const matchesMedicine = !medicineId || reminder.medicine_id === Number(medicineId)
    const matchesCategory = category === 'all' || refillHistoryCategory(reminder, today) === category
    return matchesMedicine && matchesCategory
  })
}

export function buildAdherenceHeatmap(trend = []) {
  if (!trend.length) return { weeks: 0, cells: [] }
  const firstDate = new Date(`${trend[0].date}T00:00:00`)
  const firstWeekday = (firstDate.getDay() + 6) % 7
  const cells = trend.map((point, index) => {
    const offset = firstWeekday + index
    const percentage = point.adherence_percentage
    return {
      ...point,
      week: Math.floor(offset / 7),
      weekday: offset % 7,
      activity: point.total_scheduled_doses === 0 || percentage == null
        ? 'none'
        : percentage >= 80 ? 'high' : percentage >= 50 ? 'medium' : 'low',
    }
  })
  return { weeks: Math.ceil((firstWeekday + cells.length) / 7), cells }
}
