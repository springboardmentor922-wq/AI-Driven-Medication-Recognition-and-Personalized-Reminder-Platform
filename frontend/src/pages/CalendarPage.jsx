import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Mail,
  Package,
  Pill,
  XCircle,
} from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function CalendarPage() {
  const { activeProfileId } = useAuth();
  const { showToast, fetchNotifications } = useNotifications();
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(() => toIsoDate(new Date()));
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sendingEmail, setSendingEmail] = useState(false);

  const monthRange = useMemo(() => {
    const start = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
    const end = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0);
    return { start: toIsoDate(start), end: toIsoDate(end) };
  }, [currentMonth]);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        start_date: monthRange.start,
        end_date: monthRange.end,
      });
      if (activeProfileId) params.set("patient_profile_id", String(activeProfileId));
      const res = await api.get(`/calendar/events?${params.toString()}`);
      setEvents(res.data.events || []);
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to load calendar events", "error");
    } finally {
      setLoading(false);
    }
  }, [activeProfileId, monthRange, showToast]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const eventsByDay = useMemo(() => {
    const map = {};
    for (const ev of events) {
      if (!map[ev.date]) map[ev.date] = [];
      map[ev.date].push(ev);
    }
    return map;
  }, [events]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
    const lastDay = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0);
    const leadingBlanks = firstDay.getDay();
    const cells = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push(null);
    for (let day = 1; day <= lastDay.getDate(); day++) {
      const d = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
      cells.push({ day, iso: toIsoDate(d) });
    }
    return cells;
  }, [currentMonth]);

  const selectedEvents = eventsByDay[selectedDate] || [];

  const handleDownloadIcs = async () => {
    try {
      const q = activeProfileId ? `?patient_profile_id=${activeProfileId}` : "";
      const res = await api.get(`/calendar/export.ics${q}`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/calendar" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "pillsync_schedule.ics");
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast("Downloaded pillsync_schedule.ics! Import into Google/Apple/Outlook Calendar.");
    } catch {
      showToast("Failed to export calendar file", "error");
    }
  };

  const handleSendDueEmails = async () => {
    setSendingEmail(true);
    try {
      const q = activeProfileId ? `?patient_profile_id=${activeProfileId}&include_all_today=true` : "?include_all_today=true";
      const res = await api.post(`/notifications/send-due-reminders${q}`);
      showToast(`Sent ${res.data.dispatched_count} medicine reminder notification(s)!`);
      fetchNotifications();
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to send reminder emails", "error");
    } finally {
      setSendingEmail(false);
    }
  };

  const handleReminderAction = async (reminderId, action) => {
    try {
      await api.post(`/reminders/${reminderId}/action`, { action, snooze_minutes: 15 });
      showToast(`Dose marked as ${action}`);
      await Promise.all([loadEvents(), fetchNotifications()]);
    } catch (err) {
      showToast(err.response?.data?.detail || "Action failed", "error");
    }
  };

  const handleSendRefillEmail = async (medicineId, medicineName) => {
    try {
      const res = await api.post(`/refill/request-email/${medicineId}`, {});
      showToast(`Refill request email (${res.data.delivery_status}) for ${medicineName}`);
      fetchNotifications();
    } catch (err) {
      showToast(err.response?.data?.detail || "Refill email failed", "error");
    }
  };

  const monthTitle = currentMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const todayIso = toIsoDate(new Date());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Medication & Refill Calendar</h1>
          <p className="text-sm text-slate-500">
            View scheduled doses & refill dates, sync with Google/Outlook/Apple Calendar (.ics), and trigger email alerts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleSendDueEmails}
            disabled={sendingEmail}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-60"
          >
            <Mail className="h-4 w-4" />
            {sendingEmail ? "Sending..." : "Email Today's Reminders"}
          </button>
          <button
            onClick={handleDownloadIcs}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Download className="h-4 w-4" /> Download .ics Calendar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Calendar Grid */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-teal-600" />
              {monthTitle}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() =>
                  setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))
                }
                className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  const now = new Date();
                  setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                  setSelectedDate(todayIso);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                Today
              </button>
              <button
                onClick={() =>
                  setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))
                }
                className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500 mb-2">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`blank-${idx}`} className="h-24 rounded-xl bg-slate-50/50" />;
              }
              const dayEvents = eventsByDay[cell.iso] || [];
              const doseEvents = dayEvents.filter((e) => e.event_type === "dose");
              const refillEvents = dayEvents.filter((e) => e.event_type === "refill");
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === todayIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso)}
                  className={`h-24 rounded-xl border p-1.5 text-left flex flex-col justify-between transition ${
                    isSelected
                      ? "border-teal-600 bg-teal-50/50 ring-2 ring-teal-500/30"
                      : isToday
                      ? "border-indigo-300 bg-indigo-50/30"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-bold ${
                        isToday ? "text-indigo-700" : "text-slate-800"
                      }`}
                    >
                      {cell.day}
                    </span>
                    {refillEvents.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                        Refill
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 overflow-hidden">
                    {doseEvents.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className={`truncate rounded px-1 py-0.5 text-[10px] font-semibold ${
                          ev.status === "taken"
                            ? "bg-emerald-100 text-emerald-800"
                            : ev.status === "missed"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-teal-100 text-teal-800"
                        }`}
                      >
                        {ev.time} {ev.medicine_name}
                      </div>
                    ))}
                    {doseEvents.length > 2 && (
                      <div className="text-[10px] font-semibold text-slate-500 pl-0.5">
                        +{doseEvents.length - 2} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          {loading && <div className="text-xs text-slate-400 mt-3">Refreshing calendar...</div>}
        </div>

        {/* Selected Day Agenda */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Schedule for {selectedDate}
            </h2>
            <p className="text-xs text-slate-500">
              {selectedEvents.length} scheduled event(s)
            </p>
          </div>

          {selectedEvents.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No medicine doses or refill alerts on this date.
            </div>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {selectedEvents.map((ev) => (
                <div
                  key={ev.id}
                  className={`rounded-xl border p-3.5 space-y-2.5 ${
                    ev.event_type === "refill"
                      ? "border-amber-200 bg-amber-50/40"
                      : "border-slate-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {ev.event_type === "refill" ? (
                        <Package className="h-4 w-4 text-amber-600 shrink-0" />
                      ) : (
                        <Pill className="h-4 w-4 text-teal-600 shrink-0" />
                      )}
                      <div>
                        <div className="text-sm font-bold text-slate-900">{ev.title}</div>
                        <div className="text-xs text-slate-500">
                          {ev.event_type === "refill"
                            ? `Refill Recommended • ${ev.days_remaining}d remaining`
                            : `${ev.time_slot.toUpperCase()} (${ev.time}) • ${ev.disease_category}`}
                        </div>
                      </div>
                    </div>

                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold capitalize">
                      {ev.status}
                    </span>
                  </div>

                  {ev.reminder_id && ["pending", "sent", "snoozed"].includes(ev.status) && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => handleReminderAction(ev.reminder_id, "taken")}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold flex items-center gap-1"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Taken
                      </button>
                      <button
                        onClick={() => handleReminderAction(ev.reminder_id, "snooze")}
                        className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-semibold"
                      >
                        Snooze
                      </button>
                      <button
                        onClick={() => handleReminderAction(ev.reminder_id, "missed")}
                        className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <XCircle className="h-3 w-3" /> Missed
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={ev.google_calendar_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                    >
                      <ExternalLink className="h-3 w-3 text-teal-600" /> Add to Google Calendar
                    </a>
                    {ev.event_type === "refill" && (
                      <button
                        type="button"
                        onClick={() => handleSendRefillEmail(ev.medicine_id, ev.medicine_name)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <Mail className="h-3 w-3" /> Email Refill Request
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
