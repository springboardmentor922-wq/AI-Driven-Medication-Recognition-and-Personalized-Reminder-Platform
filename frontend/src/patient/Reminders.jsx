
import { useCallback, useEffect, useState } from "react";
import ModuleHeader from "../components/ModuleHeader";
import {
  CalendarClock,
  Clock,
  Pause,
  Play,
  Pencil,
  RefreshCw,
  Save,
  X,
  CalendarDays,
  ExternalLink,
  Unlink,
  CheckCircle2,
  Trash2
} from "lucide-react";

import api from "../api/client";
import DoseList from "../components/DoseList";

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();

  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 10);
};

const emptyForm = {
  medicine: "",
  times: "09:00",
  start_date: today(),
  end_date: "",
  is_active: true
};

const initialGoogleCalendarState = {
  connected: false,
  calendar_id: "primary",
  connected_at: null,
  synced_events: 0
};

function listData(data) {
  return Array.isArray(data) ? data : data?.results || [];
}

function errorMessage(error) {
  const data = error.response?.data;

  if (!data) {
    return error.message || "Unable to connect to the backend.";
  }

  if (typeof data === "string") return data;

  return Object.entries(data)
    .map(([key, value]) =>
      `${key}: ${Array.isArray(value) ? value.join(", ") : value}`
    )
    .join(" | ");
}

export default function Reminders() {
  const [medicines, setMedicines] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [doses, setDoses] = useState([]);

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // =========================================
  // GOOGLE CALENDAR STATE
  // =========================================

  const [googleCalendar, setGoogleCalendar] = useState(
    initialGoogleCalendarState
  );

  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarAction, setCalendarAction] = useState("");
  const [calendarError, setCalendarError] = useState("");

  // =========================================
  // LOAD MEDICINES, SCHEDULES AND DOSES
  // =========================================

  const loadData = useCallback(async () => {
    try {
      setError("");

      const [medicineRes, scheduleRes, doseRes] = await Promise.all([
        api.get("/medicines/"),
        api.get("/schedules/"),
        api.get("/doses/today/")
      ]);

      setMedicines(listData(medicineRes.data));
      setSchedules(listData(scheduleRes.data));
      setDoses(listData(doseRes.data));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // =========================================
  // GOOGLE CALENDAR: LOAD CONNECTION STATUS
  // =========================================

  const loadGoogleCalendarStatus = useCallback(async () => {
    try {
      setCalendarError("");

      const response = await api.get("/google-calendar/status/");

      setGoogleCalendar({
        ...initialGoogleCalendarState,
        ...response.data
      });
    } catch (err) {
      setCalendarError(errorMessage(err));
    } finally {
      setCalendarLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGoogleCalendarStatus();
  }, [loadGoogleCalendarStatus]);

  // =========================================
  // GOOGLE CALENDAR: CONNECT
  // =========================================

  async function connectGoogleCalendar() {
    try {
      setCalendarError("");
      setCalendarAction("connect");

      const response = await api.get("/google-calendar/connect/");

      const authorizationUrl = response.data.authorization_url;

      if (!authorizationUrl) {
        throw new Error(
          "Google authorization URL was not returned by the backend."
        );
      }

      // Redirect the browser to Google's OAuth authorization page.
      window.location.assign(authorizationUrl);

    } catch (err) {
      setCalendarError(errorMessage(err));
      setCalendarAction("");
    }
  }

  // =========================================
  // GOOGLE CALENDAR: SYNCHRONIZE
  // =========================================

  async function syncGoogleCalendar() {
    try {
      setCalendarError("");
      setSuccess("");
      setCalendarAction("sync");

      const response = await api.post("/google-calendar/sync/");

      const data = response.data;

      setSuccess(
        `Google Calendar synchronization completed. Created: ${
          data.created ?? 0
        }, Updated: ${data.updated ?? 0}, Deleted: ${data.deleted ?? 0}.`
      );

      await loadGoogleCalendarStatus();

    } catch (err) {
      setCalendarError(errorMessage(err));
    } finally {
      setCalendarAction("");
    }
  }

  // =========================================
  // GOOGLE CALENDAR: DISCONNECT
  // =========================================

  async function disconnectGoogleCalendar() {
    const confirmed = window.confirm(
      "Are you sure you want to disconnect Google Calendar? " +
      "Your synchronized PillSync calendar events will also be removed."
    );

    if (!confirmed) return;

    try {
      setCalendarError("");
      setSuccess("");
      setCalendarAction("disconnect");

      const response = await api.post("/google-calendar/disconnect/");

      setSuccess(
        response.data.message ||
        "Google Calendar disconnected successfully."
      );

      await loadGoogleCalendarStatus();

    } catch (err) {
      setCalendarError(errorMessage(err));
    } finally {
      setCalendarAction("");
    }
  }

  // =========================================
  // GOOGLE CALENDAR: OPEN
  // =========================================

  function openGoogleCalendar() {
    window.open(
      "https://calendar.google.com/calendar/u/0/r",
      "_blank",
      "noopener,noreferrer"
    );
  }

  // =========================================
  // DOSAGE FORM HANDLERS
  // =========================================

  function updateField(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  function parseTimes(value) {
    const values = value
      .split(",")
      .map(item => item.trim())
      .filter(Boolean);

    if (!values.length) {
      throw new Error("Enter at least one dosage time.");
    }

    const valid = values.every(time =>
      /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    );

    if (!valid) {
      throw new Error(
        "Use valid 24-hour times, such as 09:00,21:00."
      );
    }

    if (new Set(values).size !== values.length) {
      throw new Error("Remove duplicate dosage times.");
    }

    return values;
  }

  // =========================================
  // CREATE / UPDATE DOSAGE SCHEDULE
  // =========================================

  async function submitSchedule(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    let times;

    try {
      times = parseTimes(form.times);
    } catch (err) {
      setError(err.message);
      return;
    }

    if (!form.medicine) {
      setError("Please select a medicine.");
      return;
    }

    if (form.end_date && form.end_date < form.start_date) {
      setError("End date cannot be before start date.");
      return;
    }

    const payload = {
      medicine: Number(form.medicine),
      times,
      start_date: form.start_date,
      end_date: form.end_date || null,
      is_active: form.is_active
    };

    setSaving(true);

    try {
      if (editingId) {
        await api.patch(`/schedules/${editingId}/`, payload);

        setSuccess("Dosage schedule updated.");
      } else {
        await api.post("/schedules/", payload);

        setSuccess("Dosage schedule created.");
      }

      resetForm();
      await loadData();

    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // =========================================
  // EDIT DOSAGE SCHEDULE
  // =========================================

  function editSchedule(schedule) {
    setEditingId(schedule.id);

    setForm({
      medicine: String(schedule.medicine),
      times: Array.isArray(schedule.times)
        ? schedule.times.join(",")
        : "",
      start_date: schedule.start_date || today(),
      end_date: schedule.end_date || "",
      is_active: schedule.is_active
    });

    setError("");
    setSuccess("");

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  // =========================================
  // PAUSE / RESUME DOSAGE SCHEDULE
  // =========================================

  async function toggleSchedule(schedule) {
    const action = schedule.is_active ? "pause" : "resume";

    try {
      setError("");
      setSuccess("");

      await api.patch(`/schedules/${schedule.id}/`, {
        is_active: !schedule.is_active
      });

      setSuccess(`Schedule ${action}d successfully.`);

      await loadData();

    } catch (err) {
      setError(errorMessage(err));
    }
  }
  // =========================================
// DELETE DOSAGE SCHEDULE
// =========================================

async function deleteSchedule(schedule) {
  const medicine = medicines.find(
    item => item.id === schedule.medicine
  );

  const medicineName =
    medicine?.name ||
    schedule.medicine_name ||
    `Medicine #${schedule.medicine}`;

  const confirmed = window.confirm(
    `Are you sure you want to permanently delete the dosage schedule for ${medicineName}?\n\nThis action cannot be undone.`
  );

  if (!confirmed) return;

  try {
    setError("");
    setSuccess("");

    await api.delete(`/schedules/${schedule.id}/`);

    if (editingId === schedule.id) {
      resetForm();
    }

    setSuccess(
      `Dosage schedule for ${medicineName} deleted successfully.`
    );

    await loadData();

  } catch (err) {
    setError(errorMessage(err));
  }
}
  // =========================================
  // RECORD DOSE
  // =========================================

  async function recordDose(id, status) {
    try {
      setError("");
      setSuccess("");

      await api.post(`/doses/${id}/log/`, { status });

      setSuccess(
        status === "taken"
          ? "Dose recorded as taken."
          : "Dose recorded as skipped."
      );

      await loadData();

    } catch (err) {
      setError(errorMessage(err));
    }
  }

  // =========================================
  // DASHBOARD COUNTS
  // =========================================

  const activeCount = schedules.filter(
    item => item.is_active
  ).length;

  const pausedCount = schedules.length - activeCount;

  // =========================================
  // RENDER
  // =========================================

  return (
    <section className="dashboard-content">

      {/* PAGE HEADING */}

      
{/* PREMIUM MODULE HEADER */}

<ModuleHeader
  badge="MEDICATION SCHEDULE"
  title="Medication Reminders"
  description="Create schedules, manage dosage timings and track your daily medication activity."
  icon={CalendarClock}
  actions={
    <button
      type="button"
      className="refresh-button"
      onClick={loadData}
    >
      <RefreshCw size={16} />
      Refresh
    </button>
  }
/>


      {/* GENERAL ERROR */}

      {error && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* SUCCESS MESSAGE */}

      {success && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {success}
        </div>
      )}

      {/* METRIC CARDS */}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">

        <div className="metric-card">
          <div className="metric-icon">
            <CalendarClock size={21} />
          </div>

          <p>Total schedules</p>

          <h2>{schedules.length}</h2>

          <span>Configured dosage schedules</span>
        </div>

        <div className="metric-card">
          <div className="metric-icon">
            <Play size={21} />
          </div>

          <p>Active schedules</p>

          <h2>{activeCount}</h2>

          <span>Currently enabled schedules</span>
        </div>

        <div className="metric-card">
          <div className="metric-icon">
            <Pause size={21} />
          </div>

          <p>Paused schedules</p>

          <h2>{pausedCount}</h2>

          <span>Currently disabled schedules</span>
        </div>

      </div>

      {/* MAIN CONTENT */}

      <div className="grid items-start gap-6 xl:grid-cols-[0.9fr_1.3fr]">

        {/* LEFT COLUMN */}

        <div className="space-y-6">

          {/* CREATE / EDIT DOSAGE SCHEDULE */}

          <form
            onSubmit={submitSchedule}
            className="dashboard-panel space-y-4"
          >

            <div className="flex items-center justify-between">

              <h2 className="text-lg font-semibold">
                {editingId
                  ? "Edit dosage schedule"
                  : "Create dosage schedule"}
              </h2>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  aria-label="Cancel editing"
                >
                  <X size={18} />
                </button>
              )}

            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Select medicine *
              </label>

              <select
                className="field"
                name="medicine"
                value={form.medicine}
                onChange={updateField}
                required
              >
                <option value="">Choose medicine</option>

                {medicines.map(medicine => (
                  <option
                    key={medicine.id}
                    value={medicine.id}
                  >
                    {medicine.name} {medicine.strength}
                  </option>
                ))}

              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Dosage times *
              </label>

              <input
                className="field"
                name="times"
                value={form.times}
                onChange={updateField}
                placeholder="09:00,21:00"
                required
              />

              <p className="mt-1 text-xs text-slate-500">
                Enter 24-hour times separated by commas.
                Example: 08:00,14:00,21:00.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Start date *
              </label>

              <input
                className="field"
                type="date"
                name="start_date"
                value={form.start_date}
                onChange={updateField}
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                End date (optional)
              </label>

              <input
                className="field"
                type="date"
                name="end_date"
                value={form.end_date}
                onChange={updateField}
                min={form.start_date}
              />
            </div>

            <button
              type="submit"
              disabled={saving || medicines.length === 0}
              className="primary flex w-full items-center justify-center gap-2"
            >
              <Save size={17} />

              {saving
                ? "Saving..."
                : editingId
                ? "Update schedule"
                : "Save schedule"}
            </button>

            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="refresh-button w-full justify-center"
              >
                Cancel editing
              </button>
            )}

            {medicines.length === 0 && (
              <p className="text-sm text-amber-700">
                Add a medicine before creating a dosage schedule.
              </p>
            )}

          </form>

          {/* =========================================
              GOOGLE CALENDAR INTEGRATION
          ========================================= */}

          <section className="dashboard-panel space-y-4">

            {/* CARD HEADER */}

            <div className="flex items-center justify-between gap-3">

              <div className="flex items-center gap-3">

                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <CalendarDays size={23} />
                </div>

                <div>
                  <h2 className="text-lg font-semibold">
                    Google Calendar
                  </h2>

                  <p className="text-xs text-slate-500">
                    Medication schedule synchronization
                  </p>
                </div>

              </div>

              {!calendarLoading && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    googleCalendar.connected
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {googleCalendar.connected
                    ? "Connected"
                    : "Not connected"}
                </span>
              )}

            </div>

            <p className="text-sm text-slate-600">
              Keep your medication reminders organized by
              synchronizing your PillSync dosage schedules
              with Google Calendar.
            </p>

            {/* GOOGLE CALENDAR ERROR */}

            {calendarError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {calendarError}
              </div>
            )}

            {calendarLoading ? (

              <div className="py-5 text-center text-sm text-slate-500">
                Checking Google Calendar connection...
              </div>

            ) : (

              <>

                {/* CONNECTED STATE */}

                {googleCalendar.connected ? (

                  <>

                    <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">

                      <div className="flex items-center gap-2 text-emerald-700">

                        <CheckCircle2 size={18} />

                        <span className="text-sm font-semibold">
                          Google Calendar is connected
                        </span>

                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3">

                        <div className="rounded-lg bg-white p-3">
                          <p className="text-xs text-slate-500">
                            Calendar
                          </p>

                          <p className="mt-1 font-semibold text-slate-800">
                            {googleCalendar.calendar_id || "Primary"}
                          </p>
                        </div>

                        <div className="rounded-lg bg-white p-3">
                          <p className="text-xs text-slate-500">
                            Synced events
                          </p>

                          <p className="mt-1 font-semibold text-slate-800">
                            {googleCalendar.synced_events ?? 0}
                          </p>
                        </div>

                      </div>

                      {googleCalendar.connected_at && (
                        <p className="mt-3 text-xs text-slate-500">
                          Connected on:{" "}
                          {new Date(
                            googleCalendar.connected_at
                          ).toLocaleString()}
                        </p>
                      )}

                    </div>

                    {/* SYNC AND OPEN BUTTONS */}

                    <div className="flex flex-wrap gap-2">

                      <button
                        type="button"
                        onClick={syncGoogleCalendar}
                        disabled={Boolean(calendarAction)}
                        className="primary flex flex-1 items-center justify-center gap-2"
                      >
                        <RefreshCw
                          size={16}
                          className={
                            calendarAction === "sync"
                              ? "animate-spin"
                              : ""
                          }
                        />

                        {calendarAction === "sync"
                          ? "Synchronizing..."
                          : "Sync Now"}
                      </button>

                      <button
                        type="button"
                        onClick={openGoogleCalendar}
                        disabled={Boolean(calendarAction)}
                        className="refresh-button justify-center"
                      >
                        <ExternalLink size={16} />
                        Open Calendar
                      </button>

                    </div>

                    {/* DISCONNECT BUTTON */}

                    <button
                      type="button"
                      onClick={disconnectGoogleCalendar}
                      disabled={Boolean(calendarAction)}
                      className="small-button secondary w-full justify-center"
                    >
                      <Unlink size={15} />

                      {calendarAction === "disconnect"
                        ? "Disconnecting..."
                        : "Disconnect Google Calendar"}
                    </button>

                  </>

                ) : (

                  /* NOT CONNECTED STATE */

                  <div className="space-y-3">

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">

                      <div className="flex items-center gap-2 text-slate-700">

                        <CalendarDays size={19} />

                        <span className="text-sm font-semibold">
                          Connect your Google account
                        </span>

                      </div>

                      <p className="mt-2 text-sm text-slate-500">
                        Authorize PillSync to create and manage
                        medication reminder events in your
                        Google Calendar.
                      </p>

                    </div>

                    <button
                      type="button"
                      onClick={connectGoogleCalendar}
                      disabled={Boolean(calendarAction)}
                      className="primary flex w-full items-center justify-center gap-2"
                    >
                      <CalendarDays size={17} />

                      {calendarAction === "connect"
                        ? "Connecting..."
                        : "Connect Google Calendar"}
                    </button>

                  </div>

                )}

              </>

            )}

            {/* REFRESH CONNECTION STATUS */}

            <button
              type="button"
              onClick={loadGoogleCalendarStatus}
              disabled={Boolean(calendarAction) || calendarLoading}
              className="refresh-button w-full justify-center"
            >
              <RefreshCw size={15} />
              Refresh connection status
            </button>

          </section>

        </div>

        {/* RIGHT COLUMN */}

        <div className="space-y-6">

          {/* YOUR SCHEDULES */}

          <section className="dashboard-panel">

            <div className="mb-4 flex items-center justify-between">

              <h2 className="text-lg font-semibold">
                Your schedules
              </h2>

              <span className="text-sm text-slate-500">
                {schedules.length} total
              </span>

            </div>

            {loading ? (

              <p className="py-6 text-center text-sm text-slate-500">
                Loading schedules...
              </p>

            ) : schedules.length === 0 ? (

              <p className="py-8 text-center text-sm text-slate-500">
                No dosage schedules created yet.
              </p>

            ) : (

              <div className="space-y-3">

                {schedules.map(schedule => {

                  const medicine = medicines.find(
                    item => item.id === schedule.medicine
                  );

                  return (

                    <article
                      key={schedule.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >

                      <div className="flex flex-wrap items-start justify-between gap-3">

                        <div>
                          <h3 className="font-semibold text-slate-800">
                            {medicine?.name ||
                              schedule.medicine_name ||
                              `Medicine #${schedule.medicine}`}
                          </h3>

                          <p className="mt-1 text-sm text-slate-500">
                            {medicine?.strength || ""}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            schedule.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {schedule.is_active
                            ? "Active"
                            : "Paused"}
                        </span>

                      </div>

                      <div className="mt-3 flex items-center gap-2 text-sm text-slate-600">
                        <Clock size={16} />

                        {(schedule.times || []).join(" · ")}
                      </div>

                      <p className="mt-2 text-xs text-slate-500">
                        {schedule.start_date}

                        {schedule.end_date
                          ? ` — ${schedule.end_date}`
                          : " — No end date"}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">

                        <button
                          type="button"
                          onClick={() => editSchedule(schedule)}
                          className="small-button"
                        >
                          <Pencil size={14} />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleSchedule(schedule)}
                          className="small-button secondary"
                        >
                          {schedule.is_active ? (
                            <>
                              <Pause size={14} />
                              Pause
                            </>
                          ) : (
                            <>
                              <Play size={14} />
                              Resume
                            </>
                          )}
                        </button>
                        <button
  type="button"
  onClick={() => deleteSchedule(schedule)}
  className="small-button schedule-delete-button"
>
  <Trash2 size={14} />
  Delete
</button>
                      </div>

                    </article>

                  );

                })}

              </div>

            )}

          </section>

          {/* TODAY'S DOSES */}

          <DoseList
            doses={doses}
            onLog={recordDose}
          />

        </div>

      </div>

    </section>
  );
}
