import { useCallback, useEffect, useRef, useState } from 'react'
import { BellRing, CheckCircle2 } from 'lucide-react'
import { registerMyFcmDeviceToken } from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import {
  firebaseMessagingConfigured,
  registerFcmMessaging,
} from '../firebase/messaging.js'
import './FcmDeviceRegistration.css'

const DEVICE_ID_KEY = 'pillsync_fcm_device_id'

function getDeviceId() {
  let deviceId = localStorage.getItem(DEVICE_ID_KEY)
  if (!deviceId) {
    if (!globalThis.crypto?.randomUUID) {
      throw new Error('This browser cannot create a secure device identifier.')
    }
    deviceId = globalThis.crypto.randomUUID()
    localStorage.setItem(DEVICE_ID_KEY, deviceId)
  }
  return deviceId
}

function FcmDeviceRegistration() {
  const { user, token } = useAuth()
  const [permission, setPermission] = useState('default')
  const [isRegistering, setIsRegistering] = useState(false)
  const [isRegistered, setIsRegistered] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [foregroundMessage, setForegroundMessage] = useState('')
  const unsubscribeRef = useRef(null)
  const userId = user?.id

  const registerDevice = useCallback(
    async () => {
      setIsRegistering(true)
      setError('')
      setStatus('')
      setForegroundMessage('')
      let registration

      try {
        registration = await registerFcmMessaging((payload) => {
          const title = payload.notification?.title || 'PillSync reminder'
          setForegroundMessage(title)
          void navigator.serviceWorker.ready
            .then((serviceWorkerRegistration) =>
              serviceWorkerRegistration.showNotification(title, {
                body:
                  payload.notification?.body ||
                  'A scheduled dose is due. Open PillSync to review it.',
                data: payload.data || {},
              }),
            )
            .catch((notificationError) => {
              setError(
                notificationError.message ||
                  'Unable to display this medication notification.',
              )
            })
        })
        setPermission(registration.permission)
        if (registration.permission !== 'granted' || !registration.token) {
          setIsRegistered(false)
          setStatus(
            registration.permission === 'denied'
              ? 'Notifications are blocked in this browser.'
              : 'Notification permission was not granted.',
          )
          return
        }

        const deviceRegistration = await registerMyFcmDeviceToken(token, {
          device_id: getDeviceId(),
          fcm_token: registration.token,
        })
        unsubscribeRef.current?.()
        unsubscribeRef.current = registration.unsubscribe
        setIsRegistered(true)
        setStatus(
          deviceRegistration.push_enabled
            ? 'This device is registered for dose notifications.'
            : 'This device is registered, but server push delivery is not configured.',
        )
      } catch (requestError) {
        registration?.unsubscribe?.()
        setError(
          requestError.message || 'Unable to register this device for notifications.',
        )
      } finally {
        setIsRegistering(false)
      }
    },
    [token],
  )

  useEffect(() => {
    if (!token || !userId) return undefined

    let active = true
    if (
      firebaseMessagingConfigured &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      void Promise.resolve().then(() => {
        if (active) registerDevice()
      })
    }

    return () => {
      active = false
      unsubscribeRef.current?.()
      unsubscribeRef.current = null
    }
  }, [registerDevice, token, userId])

  if (!token || !user) return null

  const notificationSupported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator
  const permissionBlocked =
    permission === 'denied' ||
    (notificationSupported && Notification.permission === 'denied')
  const setupError = !firebaseMessagingConfigured
    ? 'Firebase Messaging is not configured. Add the VITE_FIREBASE_* values to the frontend environment.'
    : !notificationSupported
      ? 'This browser does not support notifications.'
      : ''
  return (
    <section className="fcm-registration" aria-live="polite">
      <span className="fcm-registration-icon">
        {isRegistered ? <CheckCircle2 size={18} /> : <BellRing size={18} />}
      </span>
      <div className="fcm-registration-copy">
        <strong>Device notifications</strong>
        <p>
          {error ||
            setupError ||
            status ||
            (permissionBlocked
              ? 'Allow notifications in your browser settings to register this device.'
              : 'Enable notifications on this device to receive PillSync updates.')}
        </p>
        {foregroundMessage && (
          <small className="fcm-foreground-message">
            {foregroundMessage}
          </small>
        )}
      </div>
      {!isRegistered && (
        <button
          className="button button-small"
          type="button"
          disabled={
            isRegistering ||
            permissionBlocked ||
            !firebaseMessagingConfigured ||
            !notificationSupported
          }
          onClick={() => registerDevice()}
        >
          {isRegistering
            ? 'Registering…'
            : permissionBlocked
              ? 'Permission blocked'
              : !notificationSupported
                ? 'Not supported'
                : 'Enable notifications'}
        </button>
      )}
    </section>
  )
}

export default FcmDeviceRegistration
