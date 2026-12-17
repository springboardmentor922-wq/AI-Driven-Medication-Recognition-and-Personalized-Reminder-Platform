import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { Bell, Shield, RefreshCw, Save, Clock, History } from 'lucide-react'

export default function AdminOperationsPanel({ refreshKey, showToast }) {
  const [settings, setSettings] = useState({
    push_notifications_enabled: true,
    email_reminders_enabled: true,
    sms_reminders_enabled: false,
    caregiver_escalation_enabled: true,
    default_refill_lead_days: 5,
    quiet_hours_start: '22:00',
    quiet_hours_end: '07:00',
  })
  const [auditLogs, setAuditLogs] = useState([])
  const [actionFilter, setActionFilter] = useState('ALL')
  const [saving, setSaving] = useState(false)
  const [loadingLogs, setLoadingLogs] = useState(false)

  const loadSettingsAndLogs = async () => {
    setLoadingLogs(true)
    try {
      const [cfgRes, logsRes] = await Promise.all([
        api.get('/admin/settings/notifications'),
        api.get(`/admin/audit-logs?limit=30&action=${encodeURIComponent(actionFilter)}`),
      ])
      if (cfgRes.data) setSettings(cfgRes.data)
      if (Array.isArray(logsRes.data)) setAuditLogs(logsRes.data)
    } catch (err) {
      console.error('Failed to load admin ops data:', err)
    } finally {
      setLoadingLogs(false)
    }
  }

  useEffect(() => {
    loadSettingsAndLogs()
  }, [refreshKey, actionFilter])

  const handleSaveSettings = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await api.put('/admin/settings/notifications', {
        push_notifications_enabled: !!settings.push_notifications_enabled,
        email_reminders_enabled: !!settings.email_reminders_enabled,
        sms_reminders_enabled: !!settings.sms_reminders_enabled,
        caregiver_escalation_enabled: !!settings.caregiver_escalation_enabled,
        default_refill_lead_days: Number(settings.default_refill_lead_days) || 5,
        quiet_hours_start: settings.quiet_hours_start || '22:00',
        quiet_hours_end: settings.quiet_hours_end || '07:00',
      })
      setSettings(res.data)
      showToast && showToast('✓ Global notification settings saved!')
      loadSettingsAndLogs()
    } catch (err) {
      showToast && showToast(err.response?.data?.detail || 'Failed to save settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Global Notification Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4"
      >
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
            <Bell className="w-4 h-4 text-purple-600" />
            <span>Notification Settings</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Configure platform delivery channels, refill lead window, &amp; quiet hours
          </p>
        </div>

        <div className="space-y-2.5 text-xs">
          {[
            { key: 'push_notifications_enabled', label: 'Web Push & FCM Alerts' },
            { key: 'email_reminders_enabled', label: 'Email Reminder Channel' },
            { key: 'sms_reminders_enabled', label: 'SMS / WhatsApp Channel' },
            { key: 'caregiver_escalation_enabled', label: 'Caregiver Low-Stock Escalation' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer"
            >
              <span className="font-semibold text-slate-700">{item.label}</span>
              <input
                type="checkbox"
                checked={!!settings[item.key]}
                onChange={(e) => setSettings({ ...settings, [item.key]: e.target.checked })}
                className="w-4 h-4 accent-purple-600 rounded"
              />
            </label>
          ))}

          <div className="pt-1">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Default Refill Lead Window (Days)
            </label>
            <input
              type="number"
              min="1"
              max="30"
              value={settings.default_refill_lead_days}
              onChange={(e) =>
                setSettings({ ...settings, default_refill_lead_days: parseInt(e.target.value || '5', 10) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                <Clock className="w-3 h-3 inline mr-1" />Quiet Start
              </label>
              <input
                type="time"
                value={settings.quiet_hours_start}
                onChange={(e) => setSettings({ ...settings, quiet_hours_start: e.target.value })}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                <Clock className="w-3 h-3 inline mr-1" />Quiet End
              </label>
              <input
                type="time"
                value={settings.quiet_hours_end}
                onChange={(e) => setSettings({ ...settings, quiet_hours_end: e.target.value })}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md shadow-purple-500/20 flex items-center justify-center space-x-1.5"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Global Settings'}</span>
        </button>
      </form>

      {/* Platform Audit Logs */}
      <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <History className="w-4 h-4 text-purple-600" />
              <span>System Audit Logs</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Real-time trail of logins, registrations, assignments, and settings changes
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-[11px] font-semibold bg-slate-50"
            >
              <option value="ALL">All Events</option>
              <option value="USER_LOGIN">Logins</option>
              <option value="USER_REGISTER">Registrations</option>
              <option value="USER_STATUS_UPDATED">User Status Changes</option>
              <option value="CAREGIVER_ASSIGNED">Caregiver Assignments</option>
              <option value="NOTIFICATION_SETTINGS_UPDATED">Notification Settings</option>
              <option value="FAMILY_PROFILE_CREATED">Family Profiles</option>
            </select>
            <button
              type="button"
              onClick={loadSettingsAndLogs}
              className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600"
              title="Refresh Audit Logs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {auditLogs.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            <Shield className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            No audit events recorded for this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="pb-2 px-2">Action</th>
                  <th className="pb-2 px-2">Actor</th>
                  <th className="pb-2 px-2">Details</th>
                  <th className="pb-2 px-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-100 whitespace-nowrap">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-slate-700 font-medium whitespace-nowrap">
                      {log.actor_email}
                      <span className="ml-1 text-[10px] text-slate-400">({log.actor_role})</span>
                    </td>
                    <td className="py-2 px-2 text-slate-600 text-[11px]">{log.details || '-'}</td>
                    <td className="py-2 px-2 text-[10px] text-slate-400 font-mono whitespace-nowrap">
                      {log.created_at ? new Date(log.created_at).toLocaleString() : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
