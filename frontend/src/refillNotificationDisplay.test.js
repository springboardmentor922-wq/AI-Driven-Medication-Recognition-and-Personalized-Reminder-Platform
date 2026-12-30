import assert from 'node:assert/strict'
import test from 'node:test'
import { refillDeliveryMessage } from './refillNotificationDisplay.js'

test('explains refill notification delivery state without hiding in-app reminders', () => {
  assert.equal(refillDeliveryMessage('sent'), 'Device notification sent.')
  assert.equal(refillDeliveryMessage('failed'), 'Device delivery failed; this in-app reminder is still available.')
  assert.match(refillDeliveryMessage('not_configured'), /In-app reminder only/)
  assert.match(refillDeliveryMessage('no_devices'), /no device is registered/)
  assert.equal(refillDeliveryMessage('other'), 'Delivery status is unavailable.')
})
