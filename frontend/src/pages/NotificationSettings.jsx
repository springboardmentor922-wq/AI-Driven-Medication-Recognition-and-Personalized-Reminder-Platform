import { useEffect, useState } from 'react'
import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  LoaderCircle,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from 'lucide-react'
import api from '../services/api'
import './NotificationSettings.css'

function Toggle({ checked, disabled, onChange, label }) {
  return (
    <button
      type="button"
      className={`ns-toggle ${checked ? 'is-on' : ''}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  )
}

export default function NotificationSettings() {
  const [settings, setSettings] = useState({
    firebase_enabled: false,
    google_calendar_enabled: false,
    calendar_connected: false,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadSettings = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.get('/api/notification-settings/')
      setSettings(response.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not load notification settings.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const calendarStatus = params.get('calendar')

    if (calendarStatus === 'connected') {
      setNotice('Google Calendar connected. Your active schedules are being synchronized.')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (calendarStatus === 'error') {
      setError('Google Calendar connection was not completed. Please try again.')
      window.history.replaceState({}, '', window.location.pathname)
    }

    loadSettings()
  }, [])

  const updateSetting = async (field, value) => {
    setSaving(field)
    setError('')
    setNotice('')

    try {
      const response = await api.put('/api/notification-settings/', {
        [field]: value,
      })
      setSettings(response.data)
      setNotice('Your notification preference has been updated.')
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not update this preference.')
    } finally {
      setSaving('')
    }
  }

  const connectCalendar = async () => {
    setSaving('calendar')
    setError('')
    try {
      const response = await api.post(
        '/api/notification-settings/google-calendar/connect'
      )
      if (!response.data?.authorization_url) {
        throw new Error('Google authorization URL was not returned.')
      }
      window.location.assign(response.data.authorization_url)
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Could not start Google Calendar connection.')
      setSaving('')
    }
  }

  const disconnectCalendar = async () => {
    if (!window.confirm('Disconnect Google Calendar from PillSync?')) return

    setSaving('calendar')
    setError('')
    setNotice('')

    try {
      await api.delete('/api/notification-settings/google-calendar/disconnect')
      setSettings((current) => ({
        ...current,
        calendar_connected: false,
        google_calendar_enabled: false,
      }))
      setNotice('Google Calendar has been disconnected.')
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not disconnect Google Calendar.')
    } finally {
      setSaving('')
    }
  }

  if (loading) {
    return (
      <div className="ns-loading">
        <LoaderCircle className="ns-spin" size={24} />
        <span>Loading notification settings…</span>
      </div>
    )
  }

  return (
    <section className="ns-page">
      <header className="ns-heading">
        <div>
          <span className="ns-eyebrow">YOUR PREFERENCES</span>
          <h1>Notification settings</h1>
          <p>Choose how PillSync keeps you informed about your medication schedule.</p>
        </div>
        <div className="ns-heading-icon"><BellRing size={25} /></div>
      </header>

      {error && (
        <div className="ns-message ns-error" role="alert">
          <CircleAlert size={18} />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="ns-message ns-success" role="status">
          <CheckCircle2 size={18} />
          <span>{notice}</span>
        </div>
      )}

      <div className="ns-section-label">NOTIFICATION CHANNELS</div>

      <article className="ns-card">
        <div className="ns-card-top">
          <div className="ns-channel-icon ns-firebase-icon"><BellRing size={22} /></div>
          <div className="ns-channel-copy">
            <div className="ns-title-line">
              <h2>Firebase Push Notifications</h2>
              <span className={settings.firebase_enabled ? 'ns-status ns-active' : 'ns-status'}>
                {settings.firebase_enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>
            <p>Receive medication reminders through registered devices and browsers.</p>
          </div>
          <Toggle
            checked={settings.firebase_enabled}
            disabled={saving === 'firebase_enabled'}
            label="Firebase push notifications"
            onChange={(value) => updateSetting('firebase_enabled', value)}
          />
        </div>
        <div className="ns-card-foot">
          <ShieldCheck size={16} />
          <span>
            Use the notification bell in the dashboard header to register this browser for push notifications.
          </span>
        </div>
      </article>

      <article className="ns-card">
        <div className="ns-card-top">
          <div className="ns-channel-icon ns-calendar-icon"><CalendarDays size={22} /></div>
          <div className="ns-channel-copy">
            <div className="ns-title-line">
              <h2>Google Calendar</h2>
              <span className={settings.google_calendar_enabled ? 'ns-status ns-active' : 'ns-status'}>
                {settings.google_calendar_enabled ? 'Sync enabled' : 'Sync disabled'}
              </span>
            </div>
            <p>Keep your medication schedule visible in your connected Google Calendar.</p>
          </div>
          {settings.calendar_connected && (
            <Toggle
              checked={settings.google_calendar_enabled}
              disabled={saving === 'google_calendar_enabled' || saving === 'calendar'}
              label="Google Calendar synchronization"
              onChange={(value) => updateSetting('google_calendar_enabled', value)}
            />
          )}
        </div>

        <div className="ns-calendar-detail">
          <div className="ns-connection-state">
            <span className={`ns-connection-dot ${settings.calendar_connected ? 'connected' : ''}`} />
            {settings.calendar_connected ? 'Google account connected' : 'No Google account connected'}
          </div>

          {!settings.calendar_connected ? (
            <button
              type="button"
              className="ns-primary-button"
              onClick={connectCalendar}
              disabled={saving === 'calendar'}
            >
              {saving === 'calendar' ? <LoaderCircle className="ns-spin" size={17} /> : <PlugZap size={17} />}
              Connect Google Calendar
            </button>
          ) : (
            <div className="ns-calendar-actions">
              <span className="ns-connected-label"><CheckCircle2 size={16} /> Account linked</span>
              <button
                type="button"
                className="ns-secondary-button"
                onClick={disconnectCalendar}
                disabled={saving === 'calendar'}
              >
                {saving === 'calendar' ? <LoaderCircle className="ns-spin" size={16} /> : <Unplug size={16} />}
                Disconnect
              </button>
            </div>
          )}
        </div>

        <div className="ns-card-foot">
          <RefreshCw size={16} />
          <span>
            Calendar synchronization is independent of Firebase. Turning it off stops PillSync-managed calendar events without disabling push notifications.
          </span>
        </div>
      </article>

      <div className="ns-note">
        <ShieldCheck size={19} />
        <div>
          <strong>Your choices stay independent</strong>
          <p>Changing one notification channel does not switch the other channel on or off.</p>
        </div>
      </div>
    </section>
  )
}
