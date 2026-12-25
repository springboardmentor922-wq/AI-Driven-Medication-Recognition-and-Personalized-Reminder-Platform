import { useCallback, useEffect, useState } from "react";
import { BellRing, CalendarDays, CheckCircle2, Clock, Mail, Moon, Settings, Sun, Sunset, XCircle } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

export default function RemindersPage({ onNavigate }) {
  const { activeProfileId } = useAuth();
  const { showToast, fetchNotifications } = useNotifications();
  const [reminders, setReminders] = useState([]);
  const [slotFilter, setSlotFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const loadReminders = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (activeProfileId) params.set("patient_profile_id", activeProfileId);
      if (slotFilter !== "all") params.set("time_slot", slotFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await api.get(`/reminders?${params.toString()}`);
      setReminders(res.data);
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to load reminders", "error");
    }
  }, [activeProfileId, slotFilter, statusFilter, showToast]);

  useEffect(() => {
    loadReminders();
  }, [loadReminders]);

  const handleAction = async (id, action) => {
    try {
      await api.post(`/reminders/${id}/action`, { action, snooze_minutes: 15 });
      showToast(`Reminder marked as ${action}`);
      await Promise.all([loadReminders(), fetchNotifications()]);
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to update reminder", "error");
    }
  };

  const triggerTestNotification = async () => {
    try {
      const res = await api.post("/notifications/test-dispatch");
      showToast(`Dispatched via: ${res.data.dispatched_channels.join(", ")}`);
      fetchNotifications();
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "granted") {
          new Notification("PillSync Reminder", {
            body: "Time to take your scheduled medicine.",
          });
        } else if (Notification.permission !== "denied") {
          Notification.requestPermission();
        }
      }
    } catch (err) {
      showToast(err.response?.data?.detail || "Dispatch failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Smart Reminder System</h1>
          <p className="text-sm text-slate-500">
            Morning, Afternoon & Night reminders with repeat snooze and multi-channel notifications.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onNavigate && (
            <>
              <button
                onClick={() => onNavigate("calendar")}
                className="rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5"
              >
                <CalendarDays className="h-4 w-4" /> View in Calendar
              </button>
              <button
                onClick={() => onNavigate("settings")}
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5"
              >
                <Settings className="h-4 w-4" /> Email & Notification Settings
              </button>
            </>
          )}
          <button
            onClick={triggerTestNotification}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <BellRing className="h-4 w-4" /> Test Push / Email / SMS Alert
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: "All Slots", icon: Clock },
            { id: "morning", label: "Morning", icon: Sun },
            { id: "afternoon", label: "Afternoon", icon: Sunset },
            { id: "night", label: "Night", icon: Moon },
          ].map((slot) => {
            const Icon = slot.icon;
            return (
              <button
                key={slot.id}
                onClick={() => setSlotFilter(slot.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                  slotFilter === slot.id
                    ? "bg-teal-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {slot.label}
              </button>
            );
          })}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="snoozed">Snoozed</option>
          <option value="taken">Taken</option>
          <option value="missed">Missed</option>
        </select>
      </div>

      <div className="space-y-3">
        {reminders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No reminders match your filter.
          </div>
        ) : (
          reminders.map((rem) => (
            <div
              key={rem.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 text-xs font-bold capitalize">
                    {rem.time_slot} • {rem.scheduled_time}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                      rem.status === "taken"
                        ? "bg-emerald-100 text-emerald-800"
                        : rem.status === "missed"
                        ? "bg-rose-100 text-rose-800"
                        : rem.status === "snoozed"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-indigo-100 text-indigo-800"
                    }`}
                  >
                    {rem.status}
                  </span>
                  {rem.repeat_count > 0 && (
                    <span className="text-[11px] text-amber-700 font-medium">
                      Snoozed {rem.repeat_count}x
                    </span>
                  )}
                </div>
                <div className="font-bold text-slate-900 mt-1.5">
                  {rem.medicine_name}{" "}
                  <span className="font-normal text-slate-500">({rem.dosage})</span>
                </div>
                <div className="text-xs text-slate-500">
                  {rem.disease_category} • {rem.quantity_per_dose} unit(s) per dose
                </div>
              </div>

              {["pending", "sent", "snoozed"].includes(rem.status) && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleAction(rem.id, "taken")}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Medicine Taken
                  </button>
                  <button
                    onClick={() => handleAction(rem.id, "snooze")}
                    className="px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold"
                  >
                    Snooze +15m
                  </button>
                  <button
                    onClick={() => handleAction(rem.id, "missed")}
                    className="px-3 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-1"
                  >
                    <XCircle className="h-4 w-4" /> Medicine Missed
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
