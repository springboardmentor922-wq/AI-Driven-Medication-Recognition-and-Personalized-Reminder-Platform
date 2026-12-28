
import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle,
  XCircle,
  RefreshCw,
  Plus,
  X,
  Pencil,
  CalendarDays,
  Bell,
  Trash2,
  UserRound,
} from "lucide-react";

import api from "../services/api";
import "./Calendar.css";

function formatDateValue(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDatePart(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function formatTime(value) {
  if (!value) return "Time unavailable";

  const timeValue = String(value).trim();
  const timeMatch = timeValue.match(
    /^(\d{1,2}):(\d{2})(?::\d{2})?$/
  );

  if (timeMatch) {
    const date = new Date();
    date.setHours(
      Number(timeMatch[1]),
      Number(timeMatch[2]),
      0,
      0
    );

    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }

  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(timeValue);
  const normalized = timeValue.replace(" ", "T");
  const parsed = new Date(
    hasTimezone ? normalized : `${normalized}Z`
  );

  if (Number.isNaN(parsed.getTime())) {
    return "Time unavailable";
  }

  return parsed.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function getTimeKey(value) {
  if (!value) return "";

  const timeValue = String(value).trim();
  const match = timeValue.match(
    /^(\d{1,2}):(\d{2})(?::\d{2})?$/
  );

  if (match) {
    return `${String(match[1]).padStart(2, "0")}:${match[2]}`;
  }

  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(timeValue);
  const normalized = timeValue.replace(" ", "T");
  const parsed = new Date(
    hasTimezone ? normalized : `${normalized}Z`
  );

  if (Number.isNaN(parsed.getTime())) return "";

  return `${String(parsed.getHours()).padStart(2, "0")}:${String(
    parsed.getMinutes()
  ).padStart(2, "0")}`;
}

// -----------------------------------------
// PERSONAL REMINDER RECURRENCE
// -----------------------------------------

function personalReminderOccursOn(reminder, date) {
  if (reminder.is_active === false) return false;

  const startKey = getDatePart(reminder.reminder_date);

  if (!startKey) return false;

  const startDate = new Date(`${startKey}T00:00:00`);

  const targetDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );

  if (targetDate < startDate) return false;

  const repeat = (reminder.repeat || "none").toLowerCase();

  const difference = Math.round(
    (targetDate - startDate) / (1000 * 60 * 60 * 24)
  );

  if (repeat === "daily") {
    return true;
  }

  if (repeat === "weekly") {
    return difference % 7 === 0;
  }

  if (repeat === "monthly") {
    const lastDay = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth() + 1,
      0
    ).getDate();

    return (
      targetDate.getDate() ===
      Math.min(startDate.getDate(), lastDay)
    );
  }

  return difference === 0;
}

function Calendar() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());

  const [schedules, setSchedules] = useState([]);
  const [doses, setDoses] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [personalReminders, setPersonalReminders] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingDose, setUpdatingDose] = useState(null);
  const [deletingReminder, setDeletingReminder] = useState(null);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [showPersonalForm, setShowPersonalForm] = useState(false);

  const [editingScheduleId, setEditingScheduleId] = useState(null);
  const [editingPersonalId, setEditingPersonalId] = useState(null);

  const [form, setForm] = useState({
    medicine_id: "",
    date: formatDateValue(new Date()),
    time: "09:00",
    frequency: "Daily",
    end_date: "",
  });

  const [personalForm, setPersonalForm] = useState({
    title: "",
    description: "",
    reminder_date: formatDateValue(new Date()),
    reminder_time: "09:00",
    repeat: "none",
    notify_before_minutes: "10",
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const selectedKey = formatDateValue(selectedDate);
  const todayKey = formatDateValue(new Date());

  const loadCalendarData = async () => {
    setLoading(true);
    setError("");

    try {
      const [
        scheduleResponse,
        doseResponse,
        medicineResponse,
        personalResponse,
      ] = await Promise.all([
        api.get("/schedules/"),
        api.get("/doses/"),
        api.get("/medicines/"),
        api.get("/calendar-reminders/"),
      ]);

      setSchedules(
        Array.isArray(scheduleResponse.data)
          ? scheduleResponse.data
          : []
      );

      setDoses(
        Array.isArray(doseResponse.data)
          ? doseResponse.data
          : []
      );

      setMedicines(
        Array.isArray(medicineResponse.data)
          ? medicineResponse.data
          : []
      );

      setPersonalReminders(
        Array.isArray(personalResponse.data)
          ? personalResponse.data
          : []
      );
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to load calendar information."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCalendarData();
  }, []);

  const monthDays = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    const days = [];

    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }

    for (let day = 1; day <= totalDays; day++) {
      days.push(new Date(year, month, day));
    }

    return days;
  }, [year, month]);

  const getDoseDate = (dose) =>
    getDatePart(dose.scheduled_at || dose.scheduled_time);

  const getScheduleTimes = (schedule) => {
    if (Array.isArray(schedule.times) && schedule.times.length) {
      return schedule.times;
    }

    return schedule.time ? [schedule.time] : [];
  };

  const getMedicineName = (schedule) => {
    const medicine = medicines.find(
      (item) =>
        String(item.id) === String(schedule.medicine_id)
    );

    return (
      schedule.medicine_name ||
      schedule.medicine?.name ||
      medicine?.name ||
      "Medicine"
    );
  };

  const scheduleOccursOn = (schedule, date) => {
    if (schedule.is_active === false) return false;

    const dateKey = formatDateValue(date);
    const startKey = getDatePart(schedule.start_date);
    const endKey = getDatePart(schedule.end_date);

    if (!startKey || dateKey < startKey) return false;
    if (endKey && dateKey > endKey) return false;

    const startDate = new Date(`${startKey}T00:00:00`);

    const targetDate = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );

    const difference = Math.floor(
      (targetDate - startDate) / (1000 * 60 * 60 * 24)
    );

    const frequency = (
      schedule.repeat ||
      schedule.frequency ||
      "daily"
    ).toString().toLowerCase();

    if (frequency === "weekly") {
      return difference % 7 === 0;
    }

    if (frequency === "monthly") {
      const lastDay = new Date(
        date.getFullYear(),
        date.getMonth() + 1,
        0
      ).getDate();

      return (
        date.getDate() ===
        Math.min(startDate.getDate(), lastDay)
      );
    }

    return true;
  };

  const getDayReminders = (date) => {
    const dateKey = formatDateValue(date);

    const dayDoses = doses
      .filter((dose) => getDoseDate(dose) === dateKey)
      .map((dose) => {
        const schedule = schedules.find(
          (item) =>
            String(item.id) === String(dose.schedule_id)
        );

        return {
          ...dose,
          reminderType: "dose",
          displayName:
            dose.medicine_name ||
            dose.medicine?.name ||
            (schedule ? getMedicineName(schedule) : "Medicine"),
          displayTime:
            dose.scheduled_at || dose.scheduled_time,
          dosage: dose.dosage || schedule?.dosage || "",
        };
      });

    const recordedTimes = new Set(
      dayDoses.map((dose) => {
        return `${dose.schedule_id}-${getTimeKey(
          dose.displayTime
        )}`;
      })
    );

    const scheduledReminders = schedules
      .filter((schedule) => scheduleOccursOn(schedule, date))
      .flatMap((schedule) =>
        getScheduleTimes(schedule)
          .filter((time) => {
            const key = `${schedule.id}-${getTimeKey(time)}`;
            return !recordedTimes.has(key);
          })
          .map((time, index) => ({
            id: `schedule-${schedule.id}-${dateKey}-${index}`,
            schedule_id: schedule.id,
            reminderType: "schedule",
            displayName: getMedicineName(schedule),
            displayTime: time,
            dosage: schedule.dosage || "",
            status: "pending",
          }))
      );

    // Show personal reminders on every applicable recurrence date.
    const personalDayReminders = personalReminders
      .filter((reminder) =>
        personalReminderOccursOn(reminder, date)
      )
      .map((reminder) => ({
        ...reminder,
        id: `personal-${reminder.id}-${dateKey}`,
        personalReminderId: reminder.id,
        reminderType: "personal",
        displayName: reminder.title,
        displayTime: reminder.reminder_time,
        dosage: reminder.description || "Personal reminder",
        status: "personal",
      }));

    return [
      ...dayDoses,
      ...scheduledReminders,
      ...personalDayReminders,
    ].sort((a, b) =>
      getTimeKey(a.displayTime).localeCompare(
        getTimeKey(b.displayTime)
      )
    );
  };

  const selectedReminders = getDayReminders(selectedDate);

  const getStatusClass = (status) => {
    const value = status?.toLowerCase();

    if (value === "taken") return "calendar-status-taken";
    if (value === "missed") return "calendar-status-missed";
    if (value === "snoozed") return "calendar-status-snoozed";
    if (value === "personal") return "calendar-status-personal";

    return "calendar-status-pending";
  };

  const changeMonth = (amount) => {
    setCurrentDate(new Date(year, month + amount, 1));
  };

  const updateDose = async (doseId, status) => {
    setError("");
    setMessage("");
    setUpdatingDose(doseId);

    try {
      await api.patch(`/doses/${doseId}/${status}`);
      setMessage(`Dose marked as ${status}.`);
      await loadCalendarData();
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to update dose status."
      );
    } finally {
      setUpdatingDose(null);
    }
  };

  // -----------------------------------------
  // MEDICINE REMINDER FORM
  // -----------------------------------------

  const handleEditReminder = (item) => {
    const schedule = schedules.find(
      (s) => String(s.id) === String(item.schedule_id)
    );

    if (!schedule) {
      setError("Schedule details could not be found.");
      return;
    }

    const times = getScheduleTimes(schedule);
    const frequency = (
      schedule.repeat ||
      schedule.frequency ||
      "daily"
    )
      .toString()
      .toLowerCase();

    setForm({
      medicine_id: String(schedule.medicine_id || ""),
      date: getDatePart(schedule.start_date),
      time: String(times[0] || "09:00").slice(0, 5),
      frequency:
        frequency.charAt(0).toUpperCase() + frequency.slice(1),
      end_date: getDatePart(schedule.end_date),
    });

    setEditingScheduleId(schedule.id);
    setError("");
    setMessage("");
    setShowForm(true);
  };

  const openAddForm = () => {
    setError("");
    setMessage("");
    setEditingScheduleId(null);

    setForm({
      medicine_id: "",
      date: formatDateValue(selectedDate),
      time: "09:00",
      frequency: "Daily",
      end_date: "",
    });

    setShowForm(true);
  };

  const handleAddReminder = async (event) => {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!form.medicine_id || !form.date || !form.time) {
      setError("Please select a medicine, date, and time.");
      return;
    }

    if (form.end_date && form.end_date < form.date) {
      setError("End date cannot be earlier than start date.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        medicine_id: Number(form.medicine_id),
        time: form.time,
        frequency: form.frequency,
        start_date: form.date,
        end_date: form.end_date || null,
      };

      if (editingScheduleId) {
        await api.put(
          `/schedules/${editingScheduleId}`,
          payload
        );

        setMessage("Medicine reminder updated successfully!");
      } else {
        await api.post("/schedules/", payload);
        setMessage("Medicine reminder created successfully!");
      }

      const chosenDate = new Date(`${form.date}T00:00:00`);

      setSelectedDate(chosenDate);
      setCurrentDate(
        new Date(
          chosenDate.getFullYear(),
          chosenDate.getMonth(),
          1
        )
      );

      setShowForm(false);
      setEditingScheduleId(null);

      await loadCalendarData();
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to save medicine reminder. Please check your schedule details."
      );
    } finally {
      setSaving(false);
    }
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingScheduleId(null);
    setError("");
  };

  // -----------------------------------------
  // PERSONAL REMINDER FORM
  // -----------------------------------------

  const openPersonalForm = () => {
    setError("");
    setMessage("");
    setEditingPersonalId(null);

    setPersonalForm({
      title: "",
      description: "",
      reminder_date: formatDateValue(selectedDate),
      reminder_time: "09:00",
      repeat: "none",
      notify_before_minutes: "10",
    });

    setShowPersonalForm(true);
  };

  const handleEditPersonalReminder = (item) => {
    setEditingPersonalId(item.personalReminderId);

    setPersonalForm({
      title: item.title || "",
      description: item.description || "",
      reminder_date: getDatePart(item.reminder_date),
      reminder_time: String(item.reminder_time || "09:00").slice(0, 5),
      repeat: item.repeat || "none",
      notify_before_minutes: String(
        item.notify_before_minutes ?? 10
      ),
    });

    setError("");
    setMessage("");
    setShowPersonalForm(true);
  };

  const handleSavePersonalReminder = async (event) => {
    event.preventDefault();

    setError("");
    setMessage("");

    if (
      !personalForm.title.trim() ||
      !personalForm.reminder_date ||
      !personalForm.reminder_time
    ) {
      setError("Please enter a title, date, and time.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        title: personalForm.title.trim(),
        description: personalForm.description.trim() || null,
        reminder_date: personalForm.reminder_date,
        reminder_time: personalForm.reminder_time,
        repeat: personalForm.repeat,
        notify_before_minutes: Number(
          personalForm.notify_before_minutes
        ),
      };

      if (editingPersonalId) {
        await api.put(
          `/calendar-reminders/${editingPersonalId}`,
          payload
        );

        setMessage("Personal reminder updated successfully!");
      } else {
        await api.post("/calendar-reminders/", payload);
        setMessage("Personal reminder created successfully!");
      }

      const chosenDate = new Date(
        `${personalForm.reminder_date}T00:00:00`
      );

      setSelectedDate(chosenDate);
      setCurrentDate(
        new Date(
          chosenDate.getFullYear(),
          chosenDate.getMonth(),
          1
        )
      );

      setShowPersonalForm(false);
      setEditingPersonalId(null);

      await loadCalendarData();
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to save personal reminder."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePersonalReminder = async (reminderId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this personal reminder?"
    );

    if (!confirmed) return;

    setError("");
    setMessage("");
    setDeletingReminder(reminderId);

    try {
      await api.delete(`/calendar-reminders/${reminderId}`);

      setMessage("Personal reminder deleted successfully.");
      await loadCalendarData();
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to delete personal reminder."
      );
    } finally {
      setDeletingReminder(null);
    }
  };

  const closePersonalForm = () => {
    setShowPersonalForm(false);
    setEditingPersonalId(null);
    setError("");
  };

  const takenCount = selectedReminders.filter(
    (item) => item.status?.toLowerCase() === "taken"
  ).length;

  const missedCount = selectedReminders.filter(
    (item) => item.status?.toLowerCase() === "missed"
  ).length;

  const pendingCount = selectedReminders.filter((item) =>
    ["pending", "snoozed"].includes(item.status?.toLowerCase())
  ).length;

  return (
    <div className="med-calendar-page">
      <header className="calendar-page-header">
        <div className="calendar-heading">
          <span className="calendar-eyebrow">
            <CalendarDays size={15} />
            Personal planner
          </span>

          <h1>Calendar</h1>
          <p>
            Organize medication schedules, appointments, and personal reminders.
          </p>
        </div>

        <div className="calendar-header-actions">
          <button
            className="add-reminder-button"
            onClick={openAddForm}
          >
            <Plus size={18} />
            Medicine Reminder
          </button>

          <button
            className="add-personal-reminder-button"
            onClick={openPersonalForm}
          >
            <Plus size={18} />
            Personal Reminder
          </button>
        </div>
      </header>

      {error && <div className="calendar-error">{error}</div>}
      {message && (
        <div className="calendar-success">{message}</div>
      )}

      <section className="calendar-overview">
        <div className="calendar-overview-icon">
          <Bell size={22} />
        </div>

        <div>
          <span>Selected day</span>
          <h2>
            {selectedDate.toLocaleDateString("en-US", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </h2>
          <p>
            {selectedReminders.length} calendar event
            {selectedReminders.length === 1 ? "" : "s"} for this date
          </p>
        </div>
      </section>

      {/* MEDICINE REMINDER MODAL */}

      {showForm && (
        <div className="reminder-modal-overlay">
          <section className="reminder-modal">
            <div className="reminder-modal-header">
              <div>
                <span className="calendar-eyebrow">
                  Medication scheduling
                </span>

                <h2>
                  {editingScheduleId
                    ? "Edit Medicine Reminder"
                    : "Add Medicine Reminder"}
                </h2>

                <p>
                  {editingScheduleId
                    ? "Update your medicine schedule."
                    : "Create a new medicine schedule."}
                </p>
              </div>

              <button
                type="button"
                className="close-reminder-button"
                onClick={closeForm}
                aria-label="Close reminder form"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleAddReminder}>
              <label>Medicine</label>

              <select
                value={form.medicine_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    medicine_id: e.target.value,
                  })
                }
                required
              >
                <option value="">Select medicine</option>

                {medicines.map((medicine) => (
                  <option key={medicine.id} value={medicine.id}>
                    {medicine.name}
                  </option>
                ))}
              </select>

              <label>Start Date</label>

              <input
                type="date"
                value={form.date}
                onChange={(e) =>
                  setForm({ ...form, date: e.target.value })
                }
                required
              />

              <label>Reminder Time</label>

              <input
                type="time"
                value={form.time}
                onChange={(e) =>
                  setForm({ ...form, time: e.target.value })
                }
                required
              />

              <label>Frequency</label>

              <select
                value={form.frequency}
                onChange={(e) =>
                  setForm({
                    ...form,
                    frequency: e.target.value,
                  })
                }
              >
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>

              <label>End Date (Optional)</label>

              <input
                type="date"
                value={form.end_date}
                min={form.date}
                onChange={(e) =>
                  setForm({
                    ...form,
                    end_date: e.target.value,
                  })
                }
              />

              <div className="reminder-form-actions">
                <button
                  type="button"
                  className="cancel-reminder-button"
                  onClick={closeForm}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save-reminder-button"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingScheduleId
                      ? "Update Reminder"
                      : "Save Reminder"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* PERSONAL REMINDER MODAL */}

      {showPersonalForm && (
        <div className="reminder-modal-overlay">
          <section className="reminder-modal personal-reminder-modal">
            <div className="reminder-modal-header">
              <div>
                <span className="calendar-eyebrow">
                  <UserRound size={14} />
                  Personal planning
                </span>

                <h2>
                  {editingPersonalId
                    ? "Edit Personal Reminder"
                    : "Create Personal Reminder"}
                </h2>

                <p>
                  Add an appointment, checkup, follow-up, or personal task.
                </p>
              </div>

              <button
                type="button"
                className="close-reminder-button"
                onClick={closePersonalForm}
                aria-label="Close personal reminder form"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSavePersonalReminder}>
              <label>Reminder Title</label>

              <input
                type="text"
                placeholder="Example: Doctor appointment"
                maxLength={200}
                value={personalForm.title}
                onChange={(e) =>
                  setPersonalForm({
                    ...personalForm,
                    title: e.target.value,
                  })
                }
                required
              />

              <label>Description (Optional)</label>

              <textarea
                rows={3}
                placeholder="Add some details..."
                value={personalForm.description}
                onChange={(e) =>
                  setPersonalForm({
                    ...personalForm,
                    description: e.target.value,
                  })
                }
              />

              <div className="personal-form-row">
                <div>
                  <label>Date</label>

                  <input
                    type="date"
                    value={personalForm.reminder_date}
                    onChange={(e) =>
                      setPersonalForm({
                        ...personalForm,
                        reminder_date: e.target.value,
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label>Time</label>

                  <input
                    type="time"
                    value={personalForm.reminder_time}
                    onChange={(e) =>
                      setPersonalForm({
                        ...personalForm,
                        reminder_time: e.target.value,
                      })
                    }
                    required
                  />
                </div>
              </div>

              <label>Repeat</label>

              <select
                value={personalForm.repeat}
                onChange={(e) =>
                  setPersonalForm({
                    ...personalForm,
                    repeat: e.target.value,
                  })
                }
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Every day</option>
                <option value="weekly">Every week</option>
                <option value="monthly">Every month</option>
              </select>

              <label>Notify Me</label>

              <select
                value={personalForm.notify_before_minutes}
                onChange={(e) =>
                  setPersonalForm({
                    ...personalForm,
                    notify_before_minutes: e.target.value,
                  })
                }
              >
                <option value="0">At event time</option>
                <option value="5">5 minutes before</option>
                <option value="10">10 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
              </select>

              <p className="personal-reminder-help">
                PillSync will send one notification at your selected time.
              </p>

              <div className="reminder-form-actions">
                <button
                  type="button"
                  className="cancel-reminder-button"
                  onClick={closePersonalForm}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save-reminder-button"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingPersonalId
                      ? "Update Personal Reminder"
                      : "Save Personal Reminder"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <div className="calendar-main-grid">
        <section className="calendar-card calendar-month-card">
          <div className="calendar-section-heading">
            <div>
              <span className="calendar-eyebrow">
                Monthly overview
              </span>

              <h2>Calendar</h2>
            </div>

            <div className="calendar-navigation">
              <button
                onClick={() => changeMonth(-1)}
                aria-label="Previous month"
              >
                <ChevronLeft size={19} />
              </button>

              <button
                onClick={() => changeMonth(1)}
                aria-label="Next month"
              >
                <ChevronRight size={19} />
              </button>
            </div>
          </div>

          <h3 className="calendar-current-month">
            {currentDate.toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </h3>

          <div className="calendar-weekdays">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
              (day) => (
                <div key={day}>{day}</div>
              )
            )}
          </div>

          <div className="calendar-days">
            {monthDays.map((date, index) => {
              if (!date) {
                return (
                  <div
                    className="calendar-empty-cell"
                    key={`empty-${index}`}
                  />
                );
              }

              const dayReminders = getDayReminders(date);
              const dateKey = formatDateValue(date);
              const isSelected = dateKey === selectedKey;
              const isToday = dateKey === todayKey;

              return (
                <button
                  key={dateKey}
                  className={`calendar-day ${
                    isSelected ? "selected" : ""
                  } ${isToday ? "today" : ""}`}
                  onClick={() => setSelectedDate(date)}
                  aria-label={`${dateKey}, ${dayReminders.length} reminders`}
                >
                  <span className="calendar-day-number">
                    {date.getDate()}
                  </span>

                  {dayReminders.length > 0 && (
                    <div className="calendar-day-dots">
                      {dayReminders.slice(0, 4).map((item, i) => (
                        <span
                          key={`${item.id}-${i}`}
                          className={`calendar-dot ${
                            item.reminderType === "personal"
                              ? "personal"
                              : item.status?.toLowerCase() || "pending"
                          }`}
                        />
                      ))}

                      {dayReminders.length > 4 && (
                        <small>+{dayReminders.length - 4}</small>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="calendar-legend">
            <span>
              <i className="legend-taken" /> Taken
            </span>

            <span>
              <i className="legend-pending" /> Pending
            </span>

            <span>
              <i className="legend-missed" /> Missed
            </span>

            <span>
              <i className="legend-personal" /> Personal
            </span>
          </div>
        </section>

        <section className="calendar-card daily-card">
          <div className="daily-header">
            <div>
              <span className="calendar-eyebrow">
                Daily schedule
              </span>

              <h2>Daily Reminders</h2>

              <p>
                {selectedDate.toLocaleDateString("en-US", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            </div>

            <button
              className="calendar-refresh"
              onClick={loadCalendarData}
              disabled={loading}
              title="Refresh reminders"
              aria-label="Refresh reminders"
            >
              <RefreshCw
                size={18}
                className={loading ? "calendar-spinning" : ""}
              />
            </button>
          </div>

          <div className="daily-stats">
            <div>
              <CheckCircle />
              <strong>{takenCount}</strong>
              <span>Taken</span>
            </div>

            <div>
              <Clock />
              <strong>{pendingCount}</strong>
              <span>Pending</span>
            </div>

            <div>
              <XCircle />
              <strong>{missedCount}</strong>
              <span>Missed</span>
            </div>
          </div>

          {loading ? (
            <p className="calendar-empty">
              Loading reminders...
            </p>
          ) : selectedReminders.length === 0 ? (
            <div className="calendar-empty-state">
              <CalendarDays size={34} />
              <h3>No reminders scheduled</h3>
              <p>
                There are no reminders or personal events for this date.
              </p>

              <button
                type="button"
                className="add-personal-reminder-button"
                onClick={openPersonalForm}
              >
                <Plus size={16} />
                Personal Reminder
              </button>
            </div>
          ) : (
            <div className="daily-reminder-list">
              {selectedReminders.map((item) => {
                const status = item.status?.toLowerCase();
                const isUpdating = updatingDose === item.id;
                const isPersonal = item.reminderType === "personal";

                return (
                  <article
                    className={`daily-reminder ${
                      isPersonal ? "personal-daily-reminder" : ""
                    }`}
                    key={item.id}
                  >
                    <div className="reminder-time">
                      <Clock size={17} />
                      <span>{formatTime(item.displayTime)}</span>
                    </div>

                    <div className="reminder-details">
                      <h3>{item.displayName}</h3>

                      <p>
                        {item.dosage ||
                          (isPersonal
                            ? "Personal reminder"
                            : "Scheduled dose")}
                      </p>

                      <span className={getStatusClass(status)}>
                        {isPersonal
                          ? "Personal"
                          : item.status || "Pending"}
                      </span>
                    </div>

                    <div className="reminder-actions">
                      {isPersonal ? (
                        <>
                          <button
                            type="button"
                            className="edit-reminder-action"
                            onClick={() =>
                              handleEditPersonalReminder(item)
                            }
                          >
                            <Pencil size={14} />
                            Edit
                          </button>

                          <button
                            type="button"
                            className="delete-personal-reminder-action"
                            disabled={
                              deletingReminder === item.personalReminderId
                            }
                            onClick={() =>
                              handleDeletePersonalReminder(
                                item.personalReminderId
                              )
                            }
                          >
                            <Trash2 size={14} />
                            {deletingReminder === item.personalReminderId
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        </>
                      ) : (
                        <>
                          {item.schedule_id && (
                            <button
                              type="button"
                              className="edit-reminder-action"
                              onClick={() => handleEditReminder(item)}
                            >
                              <Pencil size={14} />
                              Edit
                            </button>
                          )}

                          {item.reminderType === "dose" &&
                            status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  className="taken-reminder-action"
                                  disabled={isUpdating}
                                  onClick={() =>
                                    updateDose(item.id, "taken")
                                  }
                                >
                                  Taken
                                </button>

                                <button
                                  type="button"
                                  className="missed-reminder-action"
                                  disabled={isUpdating}
                                  onClick={() =>
                                    updateDose(item.id, "missed")
                                  }
                                >
                                  Missed
                                </button>
                              </>
                            )}
                        </>
                      )}

                      {isUpdating && (
                        <span className="reminder-updating">
                          Updating...
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default Calendar;
