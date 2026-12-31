import api from './api'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

export const pushConfigured = () => Boolean(config.apiKey && config.projectId && env.VITE_FIREBASE_VAPID_KEY)
export const pushSupported = () => 'Notification' in window && 'serviceWorker' in navigator

/** Asks permission, gets this browser's FCM token and sends it to the backend. Must run from a click. */
export async function enablePush() {
  if (!pushSupported()) throw new Error('This browser does not support push notifications.')
  if (!pushConfigured()) throw new Error('Push is not configured. Add the VITE_FIREBASE_* values to frontend/.env.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notification permission was not granted.')

  const { initializeApp } = await import('firebase/app')
  const { getMessaging, getToken } = await import('firebase/messaging')
  const app = initializeApp(config)
  const query = new URLSearchParams(config).toString()
  const registration = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${query}`)
  let token
  try {
    token = await getToken(getMessaging(app), { vapidKey: env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration })
  } catch (e) {
    const k = config.apiKey || ''
    if (/API key not valid|installations\/request-failed/i.test(e.message || '')) {
      throw new Error(`Google rejected the API key. The app is using a key of ${k.length} characters that starts "${k.slice(0, 8)}" and ends "${k.slice(-4)}". A real key has 39 characters and starts with AIza. Copy it again from Firebase > Project settings > General, put it in frontend/.env as VITE_FIREBASE_API_KEY=..., then stop and restart npm run dev.`)
    }
    throw e
  }
  if (!token) throw new Error('Could not get a device token.')
  await api.post('/devices', { token })
  return token
}

/** Messages that arrive while the tab is open: tell the app to refresh. */
export async function listenForeground(onMessage) {
  if (!pushConfigured() || !pushSupported() || Notification.permission !== 'granted') return () => {}
  const { initializeApp, getApps } = await import('firebase/app')
  const { getMessaging, onMessage: on } = await import('firebase/messaging')
  const app = getApps()[0] || initializeApp(config)
  return on(getMessaging(app), onMessage)
}
