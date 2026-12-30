importScripts(
  'https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js',
)
importScripts(
  'https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js',
)

const serializedConfig = new URL(self.location.href).searchParams.get(
  'firebaseConfig',
)
if (!serializedConfig) {
  throw new Error('Firebase Messaging service worker configuration is missing.')
}

firebase.initializeApp(JSON.parse(serializedConfig))
const messaging = firebase.messaging()

messaging.onBackgroundMessage((payload) => {
  const notification = payload.notification || {}
  return self.registration.showNotification(
    notification.title || 'PillSync reminder',
    {
      body:
        notification.body ||
        'A scheduled dose is due. Open PillSync to review it.',
      data: payload.data || {},
    },
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = new URL(
    event.notification.data?.url || '/patient#reminders',
    self.location.origin,
  )
  if (targetUrl.origin !== self.location.origin) {
    targetUrl.href = new URL('/patient#reminders', self.location.origin).href
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        const existingClient = windowClients.find(
          (client) => new URL(client.url).origin === self.location.origin,
        )
        if (existingClient) {
          return existingClient.navigate(targetUrl.href).then(() =>
            existingClient.focus(),
          )
        }
        return self.clients.openWindow(targetUrl.href)
      }),
  )
})
