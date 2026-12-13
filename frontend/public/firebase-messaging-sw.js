/* PillSync Firebase background messaging service worker */
importScripts(
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js'
)
importScripts(
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js'
)

firebase.initializeApp({
  apiKey: 'AIzaSyAACH3MLAtD-zbXfMuWlspeWElQSMG8nyo',
  authDomain: 'pillsync-a8730.firebaseapp.com',
  projectId: 'pillsync-a8730',
  storageBucket: 'pillsync-a8730.firebasestorage.app',
  messagingSenderId: '117786792450',
  appId: '1:117786792450:web:59828a1a2659adf921cd1b',
})

const messaging = firebase.messaging()

messaging.onBackgroundMessage((payload) => {
  const title =
    payload.notification?.title ||
    payload.data?.title ||
    'PillSync Reminder'

  const options = {
    body:
      payload.notification?.body ||
      payload.data?.body ||
      'You have a medication update.',
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    data: {
      url: payload.data?.url || '/',
    },
    tag: payload.data?.notification_id || 'pillsync-notification',
  }

  self.registration.showNotification(title, options)
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const targetUrl = new URL(
    event.notification.data?.url || '/',
    self.location.origin
  ).href

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            return client.focus().then(() => {
              if ('navigate' in client) return client.navigate(targetUrl)
            })
          }
        }

        return clients.openWindow(targetUrl)
      })
  )
})
