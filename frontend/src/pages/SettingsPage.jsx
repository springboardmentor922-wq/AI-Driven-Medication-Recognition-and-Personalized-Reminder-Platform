import { useCallback, useEffect, useState } from "react";
import { Bell, KeyRound, Laptop, Mail, Save, Send, Trash2, User } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { showToast, fetchNotifications } = useNotifications();
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || "",
    phone: user?.phone || "",
    emergency_contact_name: user?.emergency_contact_name || "",
    emergency_contact_phone: user?.emergency_contact_phone || "",
  });
  const [prefs, setPrefs] = useState({
    push_enabled: true,
    email_enabled: true,
    sms_enabled: false,
    whatsapp_enabled: false,
    reminder_advance_minutes: 10,
    low_stock_alert_days: 5,
  });
  const [emailSettings, setEmailSettings] = useState({
    recipient_email: user?.email || "",
    smtp_host: "smtp.gmail.com",
    smtp_port: 587,
    smtp_username: "",
    smtp_password: "",
    from_email: "",
    use_tls: true,
    notify_medicine_due: true,
    notify_refill_request: true,
    has_smtp_password: false,
    smtp_configured: false,
  });
  const [outbox, setOutbox] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [pwdForm, setPwdForm] = useState({ current_password: "", new_password: "" });

  const loadSettings = useCallback(async () => {
    try {
      const [prefRes, emailRes, outboxRes, sessRes] = await Promise.all([
        api.get("/notifications/preferences"),
        api.get("/notifications/email-settings"),
        api.get("/notifications/email-outbox?limit=15"),
        api.get("/auth/sessions"),
      ]);
      setPrefs(prefRes.data);
      setEmailSettings((prev) => ({
        ...prev,
        ...emailRes.data,
        smtp_password: "",
      }));
      setOutbox(outboxRes.data.emails || []);
      setSessions(sessRes.data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put("/users/me", profileForm);
      await refreshUser();
      showToast("Profile updated!");
    } catch (err) {
      showToast(err.response?.data?.detail || "Update failed", "error");
    }
  };

  const handleSavePrefs = async (e) => {
    e.preventDefault();
    try {
      await api.put("/notifications/preferences", {
        ...prefs,
        reminder_advance_minutes: Number(prefs.reminder_advance_minutes || 10),
        low_stock_alert_days: Number(prefs.low_stock_alert_days || 5),
      });
      showToast("Notification channel & timing preferences saved!");
    } catch (err) {
      showToast(err.response?.data?.detail || "Save failed", "error");
    }
  };

  const handleSaveEmailSettings = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        recipient_email: emailSettings.recipient_email,
        smtp_host: emailSettings.smtp_host,
        smtp_port: Number(emailSettings.smtp_port || 587),
        smtp_username: emailSettings.smtp_username || null,
        from_email: emailSettings.from_email || null,
        use_tls: emailSettings.use_tls,
        notify_medicine_due: emailSettings.notify_medicine_due,
        notify_refill_request: emailSettings.notify_refill_request,
      };
      if (emailSettings.smtp_password) {
        payload.smtp_password = emailSettings.smtp_password;
      }
      const res = await api.put("/notifications/email-settings", payload);
      setEmailSettings((prev) => ({ ...prev, ...res.data, smtp_password: "" }));
      showToast("Email & SMTP settings saved!");
      loadSettings();
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to save email settings", "error");
    }
  };

  const handleTestEmail = async () => {
    try {
      const res = await api.post("/notifications/test-email");
      if (res.data.delivery_status === "failed") {
        showToast(`SMTP error: ${res.data.error}`, "error");
      } else {
        showToast(
          `Test email to ${res.data.recipient_email}: ${res.data.delivery_status} (${res.data.provider})`
        );
      }
      await Promise.all([loadSettings(), fetchNotifications()]);
    } catch (err) {
      showToast(err.response?.data?.detail || "Test email failed", "error");
    }
  };

  const handleSendDueEmails = async () => {
    try {
      const res = await api.post("/notifications/send-due-reminders?include_all_today=true");
      showToast(`Dispatched ${res.data.dispatched_count} medicine due reminder email(s)!`);
      await Promise.all([loadSettings(), fetchNotifications()]);
    } catch (err) {
      showToast(err.response?.data?.detail || "Dispatch failed", "error");
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      await api.post("/auth/change-password", pwdForm);
      setPwdForm({ current_password: "", new_password: "" });
      showToast("Password changed successfully!");
    } catch (err) {
      showToast(err.response?.data?.detail || "Password change failed", "error");
    }
  };

  const revokeSession = async (id) => {
    try {
      await api.delete(`/auth/sessions/${id}`);
      showToast("Session revoked");
      loadSettings();
    } catch (err) {
      showToast(err.response?.data?.detail || "Revoke failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Profile, Email Alerts & Security</h1>
        <p className="text-sm text-slate-500">
          Configure medicine reminder timing, SMTP email alerts (for doses & refill requests), and active sessions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <User className="h-4 w-4 text-teal-600" /> Personal & Emergency Contact
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={profileForm.full_name}
              onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
              placeholder="Full Name"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              placeholder="Phone"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              value={profileForm.emergency_contact_name}
              onChange={(e) =>
                setProfileForm({ ...profileForm, emergency_contact_name: e.target.value })
              }
              placeholder="Emergency Contact Name"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              value={profileForm.emergency_contact_phone}
              onChange={(e) =>
                setProfileForm({ ...profileForm, emergency_contact_phone: e.target.value })
              }
              placeholder="Emergency Contact Phone"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Save className="h-4 w-4" /> Save Profile
          </button>
        </form>

        <form onSubmit={handleSavePrefs} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Bell className="h-4 w-4 text-indigo-600" /> Notification Channels & Timing
          </h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {[
              ["push_enabled", "Push Notifications (FCM)"],
              ["email_enabled", "Email Alerts (SMTP / SendGrid)"],
              ["sms_enabled", "SMS Reminders (Twilio)"],
              ["whatsapp_enabled", "WhatsApp Alerts"],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!prefs[key]}
                  onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                  className="rounded text-teal-600"
                />
                <span className="text-xs font-medium text-slate-700">{label}</span>
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Calendar / Email Lead Time (mins before dose)
              </label>
              <input
                type="number"
                min="1"
                max="120"
                value={prefs.reminder_advance_minutes ?? 10}
                onChange={(e) => setPrefs({ ...prefs, reminder_advance_minutes: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Low-Stock Refill Alert (days left)
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={prefs.low_stock_alert_days ?? 5}
                onChange={(e) => setPrefs({ ...prefs, low_stock_alert_days: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Save className="h-4 w-4" /> Save Channels & Timing
          </button>
        </form>
      </div>

      {/* Email & SMTP Delivery Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveEmailSettings} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Mail className="h-4 w-4 text-teal-600" /> Email Alerts & SMTP Configuration
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                emailSettings.smtp_configured
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {emailSettings.smtp_configured ? "SMTP Connected" : "Simulated (Enter SMTP for Gmail/Inbox)"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Receive Alerts At (Recipient Email)
              </label>
              <input
                type="email"
                value={emailSettings.recipient_email || ""}
                onChange={(e) =>
                  setEmailSettings({ ...emailSettings, recipient_email: e.target.value })
                }
                placeholder="your.email@gmail.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">SMTP Host</label>
              <input
                value={emailSettings.smtp_host || ""}
                onChange={(e) => setEmailSettings({ ...emailSettings, smtp_host: e.target.value })}
                placeholder="smtp.gmail.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">SMTP Port</label>
              <input
                type="number"
                value={emailSettings.smtp_port || 587}
                onChange={(e) => setEmailSettings({ ...emailSettings, smtp_port: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                SMTP Username (e.g., Gmail address)
              </label>
              <input
                value={emailSettings.smtp_username || ""}
                onChange={(e) =>
                  setEmailSettings({ ...emailSettings, smtp_username: e.target.value })
                }
                placeholder="sender@gmail.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                SMTP App Password {emailSettings.has_smtp_password ? "(Saved • leave blank to keep)" : ""}
              </label>
              <input
                type="password"
                value={emailSettings.smtp_password || ""}
                onChange={(e) =>
                  setEmailSettings({ ...emailSettings, smtp_password: e.target.value })
                }
                placeholder="16-char Gmail App Password"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!emailSettings.notify_medicine_due}
                onChange={(e) =>
                  setEmailSettings({ ...emailSettings, notify_medicine_due: e.target.checked })
                }
              />
              <span>Email when medicine dose is due</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!emailSettings.notify_refill_request}
                onChange={(e) =>
                  setEmailSettings({ ...emailSettings, notify_refill_request: e.target.checked })
                }
              />
              <span>Email for refill requests</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Save className="h-4 w-4" /> Save Email Settings
            </button>
            <button
              type="button"
              onClick={handleTestEmail}
              className="rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Send className="h-3.5 w-3.5" /> Send Test Email
            </button>
            <button
              type="button"
              onClick={handleSendDueEmails}
              className="rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Mail className="h-3.5 w-3.5" /> Email Due Medicines Now
            </button>
          </div>
        </form>

        {/* Email Outbox Delivery Log */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Mail className="h-4 w-4 text-indigo-600" /> Email Delivery Outbox
          </h2>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {outbox.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No emails dispatched yet. Click &ldquo;Send Test Email&rdquo; or &ldquo;Email Due Medicines Now&rdquo;.
              </p>
            ) : (
              outbox.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 truncate">{item.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        item.delivery_status === "delivered"
                          ? "bg-emerald-100 text-emerald-800"
                          : item.delivery_status === "failed"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {item.delivery_status}
                    </span>
                  </div>
                  <div className="text-slate-500">
                    To: <strong>{item.recipient_email}</strong> • {item.provider}
                  </div>
                  {item.error && <div className="text-rose-600">{item.error}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-600" /> Secure Password Management
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              required
              placeholder="Current Password"
              value={pwdForm.current_password}
              onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="New Password (min 6 chars)"
              value={pwdForm.new_password}
              onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold"
          >
            Update Password
          </button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Laptop className="h-4 w-4 text-teal-600" /> Active Sessions
          </h2>
          <div className="space-y-2 max-h-44 overflow-y-auto">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-800 truncate max-w-[240px]">
                    {s.user_agent || "PillSync Client"}
                  </div>
                  <div className="text-slate-500">
                    IP: {s.ip_address} • {s.revoked ? "Revoked" : "Active"}
                  </div>
                </div>
                {!s.revoked && (
                  <button
                    onClick={() => revokeSession(s.id)}
                    className="text-rose-600 hover:text-rose-700 p-1"
                    title="Revoke session"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
