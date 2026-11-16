import React, { useEffect, useState } from "react";
import { Bell, CheckCheck, Mail, MessageSquare, Send, Smartphone } from "lucide-react";

export default function AlertsCaregiverView({
  user,
  patients,
  activePatientId,
  notifications,
  notificationSettings,
  onMarkRead,
  onSendPing,
  onUpdateSettings,
}) {
  const [pingPatientId, setPingPatientId] = useState(activePatientId || "");
  const [pingChannel, setPingChannel] = useState("push");
  const [pingMessage, setPingMessage] = useState(
    "Friendly check-in: please remember to take your scheduled medication and confirm in PillSync."
  );
  const [sending, setSending] = useState(false);

  const [settingsForm, setSettingsForm] = useState({
    push_enabled: true,
    email_enabled: true,
    sms_enabled: false,
    low_stock_threshold_days: 5,
    caregiver_escalation_minutes: 45,
    morning_window: "08:00",
    afternoon_window: "13:30",
    night_window: "21:00",
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  useEffect(() => {
    if (activePatientId) setPingPatientId(activePatientId);
  }, [activePatientId]);

  useEffect(() => {
    if (notificationSettings) {
      setSettingsForm(notificationSettings);
    }
  }, [notificationSettings]);

  async function handleSendPing(e) {
    e.preventDefault();
    if (!pingPatientId || !pingMessage.trim()) return;
    setSending(true);
    try {
      await onSendPing({
        patient_id: Number(pingPatientId),
        channel: pingChannel,
        message: pingMessage.trim(),
        title: `Reminder from ${user.name}`,
      });
      setPingMessage("");
    } finally {
      setSending(false);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      await onUpdateSettings(settingsForm);
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 3000);
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      {/* Left: Real-time Notifications & Alert Feed */}
      <div className="xl:col-span-7 space-y-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Smart Alerts & Caregiver Notifications
              </h2>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {notifications.filter((n) => !n.is_read).length} unread
            </span>
          </div>

          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No notifications recorded yet. Missed doses, low stock alerts, and caregiver pings appear here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((n) => {
                const typeColor =
                  n.alert_type === "missed_dose"
                    ? "text-rose-700 dark:text-rose-400"
                    : n.alert_type === "refill"
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-teal-700 dark:text-teal-400";
                return (
                  <div
                    key={n.id}
                    className={`px-6 py-4 flex items-start justify-between gap-4 ${
                      n.is_read ? "opacity-75" : "bg-teal-50/20 dark:bg-teal-950/10"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`font-semibold capitalize ${typeColor}`}>
                          {n.alert_type.replace("_", " ")}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-600 dark:text-slate-300 font-medium">
                          {n.patient_name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="uppercase font-mono-tabular text-slate-500 dark:text-slate-400">
                          {n.channel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-slate-400">
                          {n.created_at ? new Date(n.created_at).toLocaleString() : "Just now"}
                        </span>
                      </div>
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {n.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {n.message}
                      </p>
                    </div>

                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(n.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Acknowledge
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Right: Multi-Channel Dispatch + Reminder Window Preferences */}
      <div className="xl:col-span-5 space-y-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Dispatch Reminder Ping
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Send an immediate push, email, or SMS reminder to any monitored patient profile.
          </p>

          <form onSubmit={handleSendPing} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Patient
              </label>
              <select
                value={pingPatientId}
                onChange={(e) => setPingPatientId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.relationship_label})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Delivery Channel
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: "push", label: "Push", icon: Smartphone },
                  { key: "email", label: "Email", icon: Mail },
                  { key: "sms", label: "SMS", icon: MessageSquare },
                ].map((ch) => {
                  const Icon = ch.icon;
                  const active = pingChannel === ch.key;
                  return (
                    <button
                      key={ch.key}
                      type="button"
                      onClick={() => setPingChannel(ch.key)}
                      className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                        active
                          ? "border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {ch.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Reminder Message
              </label>
              <textarea
                rows={3}
                required
                value={pingMessage}
                onChange={(e) => setPingMessage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={sending || !pingPatientId}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              <Send className="w-4 h-4" />
              {sending ? "Dispatching..." : "Send Reminder Alert"}
            </button>
          </form>
        </section>

        {/* Reminder Window & Escalation Preferences */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Notification Preferences
            </h3>
            {settingsSaved && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Preferences saved
              </span>
            )}
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="space-y-2.5">
              {[
                { key: "push_enabled", label: "Real-time Push Notifications" },
                { key: "email_enabled", label: "Daily Email Digest & Refill Alerts" },
                { key: "sms_enabled", label: "SMS Missed-Dose Escalations" },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settingsForm[item.key])}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, [item.key]: e.target.checked })
                    }
                    className="h-4 w-4 accent-teal-700 rounded"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Refill Threshold (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={settingsForm.low_stock_threshold_days}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      low_stock_threshold_days: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Escalation Delay (Min)
                </label>
                <input
                  type="number"
                  min={10}
                  max={240}
                  value={settingsForm.caregiver_escalation_minutes}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      caregiver_escalation_minutes: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { key: "morning_window", label: "Morning" },
                { key: "afternoon_window", label: "Afternoon" },
                { key: "night_window", label: "Night" },
              ].map((w) => (
                <div key={w.key}>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {w.label}
                  </label>
                  <input
                    type="time"
                    value={settingsForm[w.key]}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, [w.key]: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full py-2 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-sm font-semibold text-slate-900 dark:text-white transition-colors"
            >
              {savingSettings ? "Saving..." : "Save Notification Settings"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
