import { CalendarDays, Unplug } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  disconnectGoogleCalendar,
  getGoogleCalendarStatus,
  retryGoogleCalendarSync,
  startGoogleCalendarConnection,
} from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import Notice from './Notice.jsx'

function GoogleCalendarConnection() {
  const { token } = useAuth()
  const [calendarStatus, setCalendarStatus] = useState(null)
  const [callbackResult] = useState(
    () => new URLSearchParams(window.location.search).get('calendar_sync'),
  )
  const [error, setError] = useState(() =>
    callbackResult === 'denied'
      ? 'Google Calendar access was not granted.'
      : callbackResult === 'failed'
        ? 'Google Calendar could not be connected. Please try again.'
        : '',
  )
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(() =>
    callbackResult === 'connected'
      ? 'Google Calendar connected. Your active medication schedules are syncing.'
      : '',
  )

  const refreshStatus = useCallback(async () => {
    try {
      const currentStatus = await getGoogleCalendarStatus(token)
      setCalendarStatus(currentStatus)
    } catch (requestError) {
      setError(requestError.message || 'Unable to load Google Calendar status.')
    }
  }, [token])

  useEffect(() => {
    void refreshStatus()
    window.addEventListener('pillsync:schedules-changed', refreshStatus)
    if (callbackResult) {
      const url = new URL(window.location.href)
      url.searchParams.delete('calendar_sync')
      window.history.replaceState({}, '', url)
    }
    return () =>
      window.removeEventListener('pillsync:schedules-changed', refreshStatus)
  }, [callbackResult, refreshStatus])

  async function connect() {
    setBusy(true)
    setError('')
    try {
      const result = await startGoogleCalendarConnection(token)
      // Persist the token to localStorage before leaving this origin so it
      // survives the cross-origin redirect through accounts.google.com.
      // sessionStorage is cleared whenever the browser navigates away from
      // the origin, so the token would be gone when Google redirects back.
      // AuthContext already reads from both storages, so the token will be
      // picked up automatically on return.
      const TOKEN_KEY = 'pillsync_access_token'
      if (!localStorage.getItem(TOKEN_KEY) && sessionStorage.getItem(TOKEN_KEY)) {
        localStorage.setItem(TOKEN_KEY, sessionStorage.getItem(TOKEN_KEY))
        localStorage.setItem('pillsync_oauth_redirect_in_progress', '1')
      }
      window.location.assign(result.authorization_url)
    } catch (requestError) {
      setError(requestError.message || 'Unable to start Google Calendar connection.')
      setBusy(false)
    }
  }

  async function disconnect() {
    setBusy(true)
    setError('')
    try {
      await disconnectGoogleCalendar(token)
      setMessage('Google Calendar disconnected.')
      await refreshStatus()
    } catch (requestError) {
      setError(requestError.message || 'Unable to disconnect Google Calendar.')
    } finally {
      setBusy(false)
    }
  }

  async function retrySync() {
    setBusy(true)
    setError('')
    try {
      const currentStatus = await retryGoogleCalendarSync(token)
      setCalendarStatus(currentStatus)
      if (!currentStatus.connected) {
        setError(
          currentStatus.configuration_errors?.join(' ') ||
            'Google Calendar authorization expired. Reconnect your account and try again.',
        )
        return
      }
      setMessage(
        currentStatus.failed_events
          ? 'Some calendar events still need attention.'
          : 'Medication schedules synchronized with Google Calendar.',
      )
    } catch (requestError) {
      setError(requestError.message || 'Unable to retry Google Calendar sync.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="calendar-connect-card" aria-label="Google Calendar integration">
      <div className="calendar-connect-copy">
        <span className="calendar-connect-icon"><CalendarDays size={19} /></span>
        <div>
          <strong>Google Calendar</strong>
          <span>
            {calendarStatus?.status === 'configuration_error'
              ? 'Configuration error'
              : calendarStatus?.connected
              ? `Connected · ${calendarStatus.synced_events} schedule event${calendarStatus.synced_events === 1 ? '' : 's'} synced`
              : calendarStatus
                ? 'Not connected · Sync medication reminders to your calendar'
                : 'Checking Google Calendar connection…'}
          </span>
          {calendarStatus?.failed_events > 0 && (
            <small>
              {calendarStatus.failed_events} event{calendarStatus.failed_events === 1 ? '' : 's'} need attention.
              {calendarStatus.last_error ? ` ${calendarStatus.last_error}` : ''}
            </small>
          )}
          {calendarStatus?.status === 'configuration_error' && (
            <small>
              {calendarStatus.configuration_errors?.join(' ') ||
                'Check the backend Google Calendar OAuth configuration.'}
            </small>
          )}
        </div>
      </div>
      {calendarStatus?.connected ? (
        <div className="calendar-connect-actions">
          {calendarStatus.failed_events > 0 && (
            <button
              className="button button-small"
              type="button"
              disabled={busy}
              onClick={() => void retrySync()}
            >
              {busy ? 'Retrying…' : 'Retry sync'}
            </button>
          )}
          <button
            className="button button-small scanner-secondary-button"
            type="button"
            disabled={busy}
            onClick={() => void disconnect()}
          >
            <Unplug size={15} /> {busy ? 'Disconnecting…' : 'Disconnect'}
          </button>
        </div>
      ) : (
        <button
          className="button button-small"
          type="button"
          disabled={busy || !calendarStatus?.configured}
          onClick={() => void connect()}
        >
          <CalendarDays size={15} /> {busy ? 'Connecting…' : 'Connect Google Calendar'}
        </button>
      )}
      {error && <Notice variant="error">{error}</Notice>}
      {message && <Notice variant="success">{message}</Notice>}
    </section>
  )
}

export default GoogleCalendarConnection
