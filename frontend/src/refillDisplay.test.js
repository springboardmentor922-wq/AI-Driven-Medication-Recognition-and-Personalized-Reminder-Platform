import assert from 'node:assert/strict'
import test from 'node:test'
import { refillStatusLabel } from './refillDisplay.js'

test('labels every refill prediction state for the medicine stock display', () => {
  assert.equal(refillStatusLabel('sufficient_stock'), 'Sufficient')
  assert.equal(refillStatusLabel('running_low'), 'Running low')
  assert.equal(refillStatusLabel('refill_required'), 'Refill soon')
  assert.equal(refillStatusLabel('out_of_stock'), 'Out of stock')
  assert.equal(refillStatusLabel('unavailable'), 'Estimate unavailable')
  assert.equal(refillStatusLabel('discontinued'), 'Discontinued')
  assert.equal(refillStatusLabel('unknown'), 'Estimate unavailable')
})
