export function refillDeliveryMessage(status) {
  const messages = {
    sent: 'Device notification sent.',
    failed: 'Device delivery failed; this in-app reminder is still available.',
    not_configured: 'In-app reminder only; Firebase delivery is not configured.',
    no_devices: 'In-app reminder only; no device is registered.',
    pending: 'Device notification is pending.',
  }
  return messages[status] ?? 'Delivery status is unavailable.'
}
