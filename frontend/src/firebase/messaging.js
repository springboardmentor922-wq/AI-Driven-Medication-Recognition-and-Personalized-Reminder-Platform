import { getApp, getApps, initializeApp } from '@firebase/app'
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
} from '@firebase/messaging'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
}

const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY || ''
const requiredConfigKeys = [
  'apiKey',
  'projectId',
  'messagingSenderId',
  'appId',
]

export const firebaseMessagingConfigured =
  requiredConfigKeys.every((key) => Boolean(firebaseConfig[key])) &&
  Boolean(vapidKey)

function getFirebaseApp() {
  if (!firebaseMessagingConfigured) {
    throw new Error(
      'Firebase Messaging is not configured. Set the VITE_FIREBASE_* values.',
    )
  }
  return getApps().length ? getApp() : initializeApp(firebaseConfig)
}

async function getMessagingServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    throw new Error('This browser does not support service workers.')
  }

  const serviceWorkerUrl = new URL(
    '/firebase-messaging-sw.js',
    window.location.origin,
  )
  serviceWorkerUrl.searchParams.set(
    'firebaseConfig',
    JSON.stringify(firebaseConfig),
  )
  await navigator.serviceWorker.register(serviceWorkerUrl)
  return navigator.serviceWorker.ready
}

export async function registerFcmMessaging(onForegroundMessage) {
  if (!('Notification' in window)) {
    throw new Error('This browser does not support notifications.')
  }

  let permission = Notification.permission
  if (permission === 'default') {
    permission = await Notification.requestPermission()
  }
  if (permission !== 'granted') {
    return { permission, token: null, unsubscribe: null }
  }
  if (!(await isSupported())) {
    throw new Error('Firebase Messaging is not supported in this browser.')
  }

  const serviceWorkerRegistration = await getMessagingServiceWorker()
  const messaging = getMessaging(getFirebaseApp())
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration,
  })
  if (!token) {
    throw new Error('Firebase did not return a registration token.')
  }

  return {
    permission,
    token,
    unsubscribe: onMessage(messaging, onForegroundMessage),
  }
}
