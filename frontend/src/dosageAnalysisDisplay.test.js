import assert from 'node:assert/strict'
import test from 'node:test'
import { formatDosageAnalysis } from './dosageAnalysisDisplay.js'

test('formats saved dosage schedules and review warnings without prescribing changes', () => {
  const result = formatDosageAnalysis({
    prescribed_dosage: '10 mg',
    expected_daily_consumption: '2',
    consumption_unit: 'tablet',
    stock_comparison: 'comparable',
    available_quantity: '16',
    quantity_unit: 'tablet',
    refill_status: 'sufficient_stock',
    remaining_days: 8,
    dosage_schedules: [{
      schedule_id: 3,
      prescribed_quantity: '2 tablets',
      frequency: 'once',
      scheduled_times: ['08:00:00'],
      expected_daily_consumption: '2',
      consumption_unit: 'tablet',
    }],
    dosage_warnings: ['Stock is limited.'],
    potential_conflicts: ['Review overlapping timing.'],
  })

  assert.equal(result.prescribedDosage, '10 mg')
  assert.equal(result.expectedDailyUse, '2 tablet/day')
  assert.equal(result.stockComparison, '16 tablet recorded; sufficient stock (8 estimated days)')
  assert.equal(result.schedules[0].timing_label, '08:00')
  assert.equal(result.schedules[0].daily_use_label, '2 tablet/day')
  assert.deepEqual(result.reviewWarnings, ['Stock is limited.', 'Review overlapping timing.'])
})

test('shows unavailable analysis instead of filling in missing dosage data', () => {
  const result = formatDosageAnalysis({
    prescribed_dosage: '',
    expected_daily_consumption: null,
    stock_comparison: 'unavailable',
    dosage_schedules: [],
  })

  assert.equal(result.prescribedDosage, 'Not recorded')
  assert.equal(result.expectedDailyUse, 'Unavailable')
  assert.equal(result.stockComparison, 'Unavailable until dosage and stock units are complete and compatible.')
})
