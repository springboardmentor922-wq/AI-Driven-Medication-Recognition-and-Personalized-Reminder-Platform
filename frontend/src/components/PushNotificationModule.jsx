import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { sound } from '../utils/sound'
import { buildGoogleCalendarUrl, downloadICalendar } from '../utils/calendar'
import { 
  Bell, Send, ShieldCheck, CheckCircle2, Clock, AlertTriangle, 
  RefreshCw, Sparkles, Smartphone, Globe, Copy, Check,
  Calendar, ExternalLink, Download
} from 'lucide-react'

const NOTIFICATION_TYPES = [
  {
    type: 'Medicine Reminder',
    defaultTitle: 'Time for your Metformin XR',
    defaultBody: 'Please take 1 tablet (1000 mg) with water after your evening meal.',
    icon: Bell,
    badge: 'bg-blue-100 text-blue-800',
  },
  {
    type: 'Missed Dose',
    defaultTitle: 'Missed Dose Alert: Amlodipine',
    defaultBody: 'Your scheduled 02:00 PM dose was missed. Please check your schedule.',
    icon: AlertTriangle,
    badge: 'bg-rose-100 text-rose-800',
  },
  {
    type: 'Snoozed Reminder',
    defaultTitle: 'Snoozed Reminder: Vitamin D3',
    defaultBody: 'Your 15-minute snooze interval has passed. Time to take your 9:00 PM dose.',
    icon: Clock,
    badge: 'bg-amber-100 text-amber-800',
  },
  {
    type: 'Schedule Update',
    defaultTitle: 'Schedule Adjusted by Physician',
    defaultBody: 'Your Metformin schedule has been updated to 08:00 AM and 08:00 PM daily.',
    icon: Sparkles,
    badge: 'bg-purple-100 text-purple-800',
  },
  {
    type: 'Prescription Expiry',
    defaultTitle: 'Prescription Expiring Soon: Metformin',
    defaultBody: 'Your active prescription ends in 3 days. Please contact your doctor for renewal.',
    icon: Calendar,
    badge: 'bg-teal-100 text-teal-800',
  },
]

export default function PushNotificationModule({ showToast, medicines = [] }) {
  const [tokenRecord, setTokenRecord] = useState(null)
  const [loadingToken, setLoadingToken] = useState(false)
  const [history, setHistory] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [webPermission, setWebPermission] = useState(() => {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  })

  // Simulated Device Token State
  const [fcmToken, setFcmToken] = useState('fcm_web_device_' + Math.random().toString(36).substring(2, 12))
  const [copiedToken, setCopiedToken] = useState(false)

  // Send Notification Form State
  const [selectedType, setSelectedType] = useState('Medicine Reminder')
  const [title, setTitle] = useState(NOTIFICATION_TYPES[0].defaultTitle)
  const [body, setBody] = useState(NOTIFICATION_TYPES[0].defaultBody)
  const [sending, setSending] = useState(false)

  // Scheduled Medicines for Google Calendar
  const [schedules, setSchedules] = useState([])
  const [loadingSchedules, setLoadingSchedules] = useState(false)
  const [channelStatus, setChannelStatus] = useState(null)
  const [runningScheduler, setRunningScheduler] = useState(false)

  const loadChannelStatus = async () => {
    try {
      const res = await api.get('/notifications/channels/status')
      setChannelStatus(res.data)
    } catch (err) {
      console.error('Error fetching channel status:', err)
    }
  }

  const loadSchedules = async () => {
    setLoadingSchedules(true)
    try {
      const res = await api.get('/medicines/schedules/all?is_active_only=true')
      setSchedules(res.data || [])
    } catch (err) {
      console.error('Error fetching schedules for calendar:', err)
    } finally {
      setLoadingSchedules(false)
    }
  }

  const loadToken = async () => {
    setLoadingToken(true)
    try {
      const res = await api.get('/notifications/token')
      if (res.data) {
        setTokenRecord(res.data)
        setFcmToken(res.data.fcm_token)
      }
    } catch (err) {
      console.error('Error fetching token:', err)
    } finally {
      setLoadingToken(false)
    }
  }

  const loadHistory = async () => {
    setLoadingHistory(true)
    try {
      const res = await api.get('/notifications/history')
      setHistory(res.data.notifications || [])
    } catch (err) {
      console.error('Error fetching notifications:', err)
    } finally {
      setLoadingHistory(false)
    }
  }

  useEffect(() => {
    loadToken()
    loadHistory()
    loadSchedules()
    loadChannelStatus()
  }, [])

  const handleRunScheduler = async () => {
    setRunningScheduler(true)
    try {
      const res = await api.post('/notifications/run-scheduler')
      const d = res.data || {}
      sound.playSuccessChime()
      showToast &&
        showToast(
          `✓ Auto-Check complete: ${d.total_sent || 0} alert(s) dispatched (${d.due_reminders_sent || 0} due, ${d.expiry_alerts_sent || 0} expiry, ${d.refill_alerts_sent || 0} refill)`
        )
      loadHistory()
    } catch (err) {
      showToast && showToast('Failed to run automated reminder check.')
    } finally {
      setRunningScheduler(false)
    }
  }

  // Dynamic scheduled medicines list for Google Calendar sync
  const displayCalendarItems = React.useMemo(() => {
    if (schedules && schedules.length > 0) {
      return schedules.map((s) => ({
        id: s.id,
        name: s.medicine_name,
        dosage: s.dosage,
        time_str: s.time_str,
        repeat_days: s.repeat_days || 'Daily',
        instructions: s.instructions,
        meal_relation: s.meal_relation,
        health_condition: s.health_condition,
      }))
    }
    if (medicines && medicines.length > 0) {
      return medicines.flatMap((m) => {
        const times = m.schedule_times && m.schedule_times.length > 0 ? m.schedule_times : ['08:00']
        return times.map((t, idx) => ({
          id: `${m.id}-${idx}`,
          name: m.name,
          dosage: m.dosage,
          time_str: t,
          repeat_days: 'Daily',
          instructions: m.instructions,
          meal_relation: m.meal_relation,
          health_condition: m.health_condition,
        }))
      })
    }
    return [
      {
        id: 'default-1',
        name: 'Metformin',
        dosage: '500 mg',
        time_str: '08:00',
        repeat_days: 'Daily',
        instructions: 'Take 1 tablet with water after breakfast.',
        meal_relation: 'After',
      },
      {
        id: 'default-2',
        name: 'Kefuclav',
        dosage: '500 mg',
        time_str: '16:00',
        repeat_days: 'Daily',
        instructions: 'Take 1 tablet every 8 hours after food.',
        meal_relation: 'After',
      },
    ]
  }, [schedules, medicines])

  const handleRegisterToken = async () => {
    try {
      const res = await api.post('/notifications/token', {
        fcm_token: fcmToken,
        device_type: 'Web Browser',
      })
      setTokenRecord(res.data)
      sound.playSuccessChime()
      showToast && showToast('✓ Push notification device token registered and active!')
    } catch (err) {
      showToast && showToast('Failed to register device token.')
    }
  }

  const handleRequestPermission = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const perm = await Notification.requestPermission()
      setWebPermission(perm)
      if (perm === 'granted') {
        sound.playSuccessChime()
        showToast && showToast('✓ Browser notification permission granted!')
        // Auto register token
        handleRegisterToken()
      } else {
        showToast && showToast('Notification permission was not granted.')
      }
    }
  }

  const handleSelectType = (item) => {
    setSelectedType(item.type)
    setTitle(item.defaultTitle)
    setBody(item.defaultBody)
  }

  const handleSendNotification = async (e) => {
    e.preventDefault()
    setSending(true)
    try {
      const res = await api.post('/notifications/send', {
        notification_type: selectedType,
        title: title.trim(),
        body: body.trim(),
      })

      sound.playReminderAlarm()
      showToast && showToast(`✓ Push notification [${selectedType}] delivered!`)

      // Trigger native browser notification if granted
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(title, {
          body: body,
          icon: '/favicon.ico',
        })
      }

      loadHistory()
    } catch (err) {
      console.error('Failed to send notification:', err)
      showToast && showToast('Failed to deliver push notification.')
    } finally {
      setSending(false)
    }
  }

  const copyToken = () => {
    navigator.clipboard.writeText(fcmToken)
    setCopiedToken(true)
    setTimeout(() => setCopiedToken(false), 2000)
    showToast && showToast('Token copied to clipboard!')
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-sky-700 via-blue-800 to-[#0B1437] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-white/10 text-sky-200 text-[11px] font-semibold mb-2 backdrop-blur-md border border-white/15">
              <Bell className="w-3.5 h-3.5 text-sky-300" />
              <span>Milestone 2 • Step 4: Push Notification System</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Push Notification Hub</h2>
            <p className="text-xs sm:text-sm text-sky-100/90 mt-1 max-w-xl">
              FCM Cloud Messaging & Web Notification API delivery. Sends live Medicine Reminders, Missed Dose Alerts, Snooze follow-ups, and Schedule Updates directly to patient devices.
            </p>
          </div>
          <button
            onClick={handleRequestPermission}
            className={`flex items-center space-x-2 px-5 py-2.5 rounded-2xl font-extrabold text-xs shadow-lg transition-all ${
              webPermission === 'granted'
                ? 'bg-emerald-500 text-white shadow-emerald-500/20'
                : 'bg-white hover:bg-sky-50 text-sky-800 shadow-black/10 hover:scale-105 active:scale-95'
            }`}
          >
            {webPermission === 'granted' ? <CheckCircle2 className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            <span>{webPermission === 'granted' ? 'Web Push Active ✓' : 'Enable Device Push'}</span>
          </button>
        </div>
      </div>

      {/* External Gateways & Automated Scheduler Status */}
      {channelStatus && (
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-extrabold text-slate-700 mr-1">Delivery Gateways:</span>
            <span className={`px-2.5 py-1 rounded-full font-bold border ${
              channelStatus.push_enabled
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }`}>
              Push / FCM: {channelStatus.fcm_configured ? 'Live FCM' : 'Web Push'}
            </span>
            <span className={`px-2.5 py-1 rounded-full font-bold border ${
              channelStatus.email_enabled
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }`}>
              Email: {channelStatus.smtp_configured ? 'SMTP Live' : channelStatus.email_enabled ? 'Enabled (Sandbox)' : 'Off'}
            </span>
            <span className={`px-2.5 py-1 rounded-full font-bold border ${
              channelStatus.sms_enabled
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }`}>
              SMS: {channelStatus.twilio_configured ? 'Twilio Live' : channelStatus.sms_enabled ? 'Enabled (Sandbox)' : 'Off'}
            </span>
            <span className="px-2.5 py-1 rounded-full font-semibold bg-slate-100 text-slate-600">
              Quiet Hours: {channelStatus.quiet_hours_start}–{channelStatus.quiet_hours_end}
            </span>
            <span className="px-2.5 py-1 rounded-full font-semibold bg-purple-50 text-purple-700">
              Scheduler: {channelStatus.scheduler_enabled ? 'Active' : 'Paused'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleRunScheduler}
            disabled={runningScheduler}
            className="px-4 py-2 rounded-2xl bg-[#0B1437] hover:bg-slate-800 text-white text-xs font-bold shrink-0 transition-colors"
          >
            {runningScheduler ? 'Running Auto-Check...' : '⚡ Run Auto-Check Now (Due + Expiry + Refill)'}
          </button>
        </div>
      )}

      {/* Device Registration & Gateway Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Device Token Registration */}
        <div className="md:col-span-2 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Smartphone className="w-5 h-5 text-blue-600" />
              <h3 className="text-sm font-extrabold text-slate-800">FCM Push Device Token</h3>
            </div>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              tokenRecord ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }`}>
              {tokenRecord ? '● Device Registered' : '○ Registration Pending'}
            </span>
          </div>

          <p className="text-xs text-slate-500">
            Unique FCM client token used to route direct push alerts to this browser instance when offline or outside the app.
          </p>

          <div className="flex items-center space-x-2 bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
            <span className="font-mono text-xs text-slate-700 truncate flex-1">{fcmToken}</span>
            <button
              onClick={copyToken}
              className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors shrink-0"
              title="Copy token"
            >
              {copiedToken ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
            <button
              onClick={handleRegisterToken}
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shrink-0"
            >
              Sync Token
            </button>
          </div>
        </div>

        {/* Browser Notification Status */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Browser Web Push</span>
            <Globe className="w-4 h-4 text-slate-400" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-extrabold text-[#0B1437] capitalize">{webPermission}</div>
            <span className="text-xs text-slate-500">
              {webPermission === 'granted'
                ? 'Desktop popups enabled for reminders'
                : 'Click "Enable Device Push" to allow alerts'}
            </span>
          </div>
          <button
            onClick={handleRequestPermission}
            className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
          >
            Check Permission
          </button>
        </div>
      </div>

      {/* Google Calendar Notification Channel */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-[#0B1437] rounded-3xl p-6 sm:p-7 text-white shadow-xl border border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-xl font-extrabold text-white">Google Calendar Push Reminders & Alerts</h3>
            <p className="text-xs text-blue-100/80 max-w-2xl leading-relaxed">
              Sync your medication intake times directly into Google Calendar to receive automated push alerts, lock-screen alarms, and smartwatch vibrations on Android, iPhone, and desktop without requiring custom app installations.
            </p>
          </div>
          <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 self-start sm:self-auto">
            ● Google Calendar Ready
          </span>
        </div>

        <div className="space-y-3 pt-2">
          <div className="text-xs font-bold text-blue-200 flex items-center justify-between">
            <span>Your Scheduled Medications ({displayCalendarItems.length} Available for Calendar Sync):</span>
            <span className="text-[10px] text-blue-300">Click to sync any dose or export all</span>
          </div>

          {/* Dynamic grid for all patient medicines */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {displayCalendarItems.map((item) => (
              <div
                key={item.id}
                className="bg-white/10 hover:bg-white/15 p-4 rounded-2xl border border-white/15 flex flex-col justify-between space-y-3 transition-all"
              >
                <div>
                  <div className="text-xs font-bold text-white flex items-center justify-between">
                    <span className="truncate">💊 {item.name}</span>
                    <span className="text-[10px] bg-blue-500/30 text-blue-200 px-2 py-0.5 rounded-md font-mono shrink-0">
                      {item.time_str}
                    </span>
                  </div>
                  <p className="text-[11px] text-blue-200 mt-1">
                    Dosage: <strong className="text-white">{item.dosage}</strong> • Repeat: {item.repeat_days}
                    {item.health_condition && ` • (${item.health_condition})`}
                  </p>
                </div>

                <a
                  href={buildGoogleCalendarUrl({
                    medicineName: item.name,
                    dosage: item.dosage,
                    timeStr: item.time_str,
                    repeatDays: item.repeat_days,
                    instructions: item.instructions,
                    mealRelation: item.meal_relation,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center space-x-1.5 py-2 px-3.5 rounded-xl bg-white hover:bg-blue-50 text-blue-900 font-extrabold text-xs shadow-md transition-all hover:scale-[1.02]"
                >
                  <span>Add {item.name} ({item.time_str}) to Google Calendar</span>
                  <ExternalLink className="w-3.5 h-3.5 text-blue-700" />
                </a>
              </div>
            ))}
          </div>

          {/* Export All Schedules Button */}
          <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <span className="text-xs text-blue-200">
              Want all {displayCalendarItems.length} medication reminders imported into your calendar at once?
            </span>
            <button
              onClick={() => {
                downloadICalendar(displayCalendarItems, 'Patient')
                showToast && showToast(`✓ Downloaded calendar with all ${displayCalendarItems.length} medications!`)
              }}
              className="inline-flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-extrabold text-xs shadow-md transition-all hover:scale-[1.02] shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export All ({displayCalendarItems.length} Medicines) to Calendar (.ics)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Push Notification Trigger Simulator (Supports all 4 types) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-base font-extrabold text-[#0B1437]">
            Notification Dispatcher (5 Alert Types)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Select one of the 5 alert types to dispatch across Push, Email, &amp; SMS channels:
          </p>
        </div>

        {/* 5 Notification Type Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {NOTIFICATION_TYPES.map((item) => {
            const isSelected = selectedType === item.type
            const Icon = item.icon
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => handleSelectType(item)}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  isSelected
                    ? 'border-blue-500 bg-blue-50/50 shadow-xs ring-2 ring-blue-500/20'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    isSelected ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  {isSelected && (
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                  )}
                </div>
                <h4 className="text-xs font-bold text-slate-800">{item.type}</h4>
                <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{item.defaultTitle}</p>
              </button>
            )
          })}
        </div>

        {/* Message Form */}
        <form onSubmit={handleSendNotification} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Alert Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Notification Type Tag</label>
              <input
                type="text"
                disabled
                value={selectedType}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-100 font-bold text-slate-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Notification Body</label>
            <textarea
              rows="2"
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={sending}
              className="flex items-center space-x-2 px-6 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition-all hover:scale-105 active:scale-95"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Dispatching Push Alert...' : `Send ${selectedType}`}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Push Notification Delivery Logs */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <h3 className="text-base font-extrabold text-[#0B1437]">Delivered Notification History</h3>
            <span className="text-xs text-slate-400">({history.length} alerts logged)</span>
          </div>
          <button
            onClick={loadHistory}
            className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Logs</span>
          </button>
        </div>

        {loadingHistory ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading delivery logs...</div>
        ) : history.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No notification logs yet. Use the dispatcher above to send test push alerts.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] tracking-wider font-extrabold">
                  <th className="py-2.5 px-3">Sent Time</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Title</th>
                  <th className="py-2.5 px-3">Message Body</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((log) => {
                  const sentStr = log.sent_at
                    ? new Date(log.sent_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                    : '—'
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 font-mono text-slate-500 whitespace-nowrap">{sentStr}</td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          log.notification_type === 'Medicine Reminder'
                            ? 'bg-blue-100 text-blue-800'
                            : log.notification_type === 'Missed Dose'
                            ? 'bg-rose-100 text-rose-800'
                            : log.notification_type === 'Snoozed Reminder'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}>
                          {log.notification_type}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-800">{log.title}</td>
                      <td className="py-3 px-3 text-slate-600 max-w-xs truncate">{log.body}</td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
