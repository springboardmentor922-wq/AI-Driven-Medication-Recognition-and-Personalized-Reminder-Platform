import { initializeApp, getApp, getApps } from 'firebase/app'
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
} from 'firebase/messaging'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

const requiredConfig = [
  firebaseConfig.apiKey,
  firebaseConfig.authDomain,
  firebaseConfig.projectId,
  firebaseConfig.messagingSenderId,
  firebaseConfig.appId,
]

const firebaseConfigured = requiredConfig.every(
  (value) => typeof value === 'string' && value.trim().length > 0
)

// Do not initialize Firebase merely because this module is imported.
const firebaseApp = firebaseConfigured
  ? (getApps().length ? getApp() : initializeApp(firebaseConfig))
  : null

export async function getFirebaseMessaging() {
  if (!firebaseApp) return null
  if (typeof window === 'undefined') return null
  if (!('serviceWorker' in navigator)) return null

  try {
    const supported = await isSupported()
    return supported ? getMessaging(firebaseApp) : null
  } catch (error) {
    console.error('Firebase messaging support check failed:', error)
    return null
  }
}

export async function registerFirebaseDevice() {
  if (!firebaseApp) {
    throw new Error('Firebase push notifications are not configured for this deployment.')
  }

  if (!('Notification' in window)) {
    throw new Error('This browser does not support notifications.')
  }

  if (!('serviceWorker' in navigator)) {
    throw new Error('This browser does not support service workers.')
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY

  if (!vapidKey) {
    throw new Error('Firebase VAPID public key is not configured.')
  }

  const permission = await Notification.requestPermission()

  if (permission !== 'granted') {
    throw new Error('Notification permission was not granted.')
  }

  const messaging = await getFirebaseMessaging()

  if (!messaging) {
    throw new Error('Firebase messaging is not supported in this browser.')
  }

  const serviceWorkerRegistration = await navigator.serviceWorker.register(
    '/firebase-messaging-sw.js'
  )

  await navigator.serviceWorker.ready

  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration,
  })

  if (!token) {
    throw new Error('Firebase did not return a device token.')
  }

  return token
}

export async function listenForForegroundMessages(callback) {
  const messaging = await getFirebaseMessaging()

  if (!messaging) return () => {}

  return onMessage(messaging, callback)
}
