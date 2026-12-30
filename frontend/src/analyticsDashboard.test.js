import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAdherenceHeatmap,
  buildAnalyticsOverview,
  filterRefillHistory,
  refillHistoryCategory,
} from './analyticsDashboard.js'

test('buildAnalyticsOverview combines saved medicine, dose, and refill data', () => {
  const overview = buildAnalyticsOverview(
    [{ is_active: true }, { is_active: false }, { is_active: true }],
    {
      summary: {
        total_scheduled_doses: 12,
        taken_doses: 8,
        missed_doses: 2,
        postponed_doses: 1,
        adherence_percentage: 66.7,
      },
    },
    [
      { is_active: true, refill_status: 'running_low' },
      { is_active: true, refill_status: 'refill_required' },
      { is_active: true, refill_status: 'out_of_stock' },
      { is_active: false, refill_status: 'running_low' },
      { is_active: true, refill_status: 'sufficient_stock' },
    ],
  )

  assert.deepEqual(overview, {
    totalMedicines: 3,
    activeMedications: 2,
    totalScheduledDoses: 12,
    dosesTaken: 8,
    missedDoses: 2,
    snoozedDoses: 1,
    upcomingRefills: 3,
    refillRequired: 1,
    outOfStock: 1,
    runningLow: 1,
    adherencePercentage: 66.7,
  })
})

test('buildAnalyticsOverview gives meaningful zero-data values', () => {
  assert.deepEqual(buildAnalyticsOverview(), {
    totalMedicines: 0,
    activeMedications: 0,
    totalScheduledDoses: 0,
    dosesTaken: 0,
    missedDoses: 0,
    snoozedDoses: 0,
    upcomingRefills: 0,
    refillRequired: 0,
    outOfStock: 0,
    runningLow: 0,
    adherencePercentage: null,
  })
})

test('refill history separates upcoming, overdue, and completed events', () => {
  const reminders = [
    { id: 1, medicine_id: 10, status: 'pending', estimated_depletion_date: '2026-12-27' },
    { id: 2, medicine_id: 10, status: 'acknowledged', estimated_depletion_date: '2026-12-25' },
    { id: 3, medicine_id: 11, status: 'resolved', estimated_depletion_date: '2026-12-20' },
  ]

  assert.equal(refillHistoryCategory(reminders[0], '2026-12-26'), 'upcoming')
  assert.equal(refillHistoryCategory(reminders[1], '2026-12-26'), 'overdue')
  assert.equal(refillHistoryCategory(reminders[2], '2026-12-26'), 'completed')
  assert.deepEqual(filterRefillHistory(reminders, 'overdue', '', '2026-12-26'), [reminders[1]])
  assert.deepEqual(filterRefillHistory(reminders, 'all', '11', '2026-12-26'), [reminders[2]])
})

test('adherence heatmap groups actual daily API points into weekday columns', () => {
  const heatmap = buildAdherenceHeatmap([
    { date: '2026-12-21', total_scheduled_doses: 2, taken_doses: 2, missed_doses: 0, adherence_percentage: 100 },
    { date: '2026-12-22', total_scheduled_doses: 2, taken_doses: 1, missed_doses: 1, adherence_percentage: 50 },
    { date: '2026-12-23', total_scheduled_doses: 1, taken_doses: 0, missed_doses: 1, adherence_percentage: 0 },
  ])

  assert.equal(heatmap.weeks, 1)
  assert.deepEqual(heatmap.cells.map(({ week, weekday, activity }) => [week, weekday, activity]), [
    [0, 0, 'high'],
    [0, 1, 'medium'],
    [0, 2, 'low'],
  ])
  assert.deepEqual(buildAdherenceHeatmap([]), { weeks: 0, cells: [] })
})
