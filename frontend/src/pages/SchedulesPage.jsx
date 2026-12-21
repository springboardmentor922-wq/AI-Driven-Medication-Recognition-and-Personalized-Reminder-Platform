import { useEffect, useState } from "react";
import api from "../api";
import Icon from "../components/Icon";

const weekdays = [
  ["Mon", 0], ["Tue", 1], ["Wed", 2], ["Thu", 3],
  ["Fri", 4], ["Sat", 5], ["Sun", 6],
];

export default function SchedulesPage() {
  const [medicines, setMedicines] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [form, setForm] = useState({
    medicine_id: "",
    time_of_day: "morning",
    scheduled_time: "08:00",
    units_per_dose: "1",
    days_of_week: weekdays.map(([, day]) => day),
  });
  const [error, setError] = useState("");

  async function load() {
    const [medicineResponse, scheduleResponse] = await Promise.all([
      api.get("/medicines"),
      api.get("/schedules"),
    ]);
    setMedicines(medicineResponse.data);
    setSchedules(scheduleResponse.data);
    if (!form.medicine_id && medicineResponse.data.length) {
      setForm((current) => ({ ...current, medicine_id: String(medicineResponse.data[0].id) }));
    }
  }

  useEffect(() => {
    load().catch((requestError) =>
      setError(requestError.response?.data?.detail || "Schedules could not load."),
    );
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await api.post("/schedules", {
        ...form,
        medicine_id: Number(form.medicine_id),
        units_per_dose: Number(form.units_per_dose),
        scheduled_time: form.scheduled_time.length === 5
          ? `${form.scheduled_time}:00`
          : form.scheduled_time,
      });
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Schedule could not be saved.");
    }
  }

  async function deactivate(id) {
    try {
      await api.delete(`/schedules/${id}`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Schedule could not be updated.");
    }
  }

  function toggleDay(day) {
    setForm((current) => {
      const selected = current.days_of_week.includes(day)
        ? current.days_of_week.filter((item) => item !== day)
        : [...current.days_of_week, day];
      return { ...current, days_of_week: selected.sort() };
    });
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ROUTINE</p>
          <h1>Medication schedule</h1>
          <p className="intro">Create daily or custom weekly schedules from your medication list.</p>
        </div>
      </div>
      <div className="content-grid">
        <form className="panel form-stack" onSubmit={submit}>
          <h2>Create a schedule</h2>
          <label>
            Medicine
            <select
              required
              value={form.medicine_id}
              onChange={(event) => setForm({ ...form, medicine_id: event.target.value })}
            >
              <option value="" disabled>Select a medicine</option>
              {medicines.map((medicine) => (
                <option value={medicine.id} key={medicine.id}>{medicine.name}</option>
              ))}
            </select>
          </label>
          <div className="form-two-columns">
            <label>
              Schedule
              <select
                value={form.time_of_day}
                onChange={(event) => setForm({ ...form, time_of_day: event.target.value })}
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="night">Night</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            <label>
              Time
              <input
                type="time"
                required
                value={form.scheduled_time}
                onChange={(event) => setForm({ ...form, scheduled_time: event.target.value })}
              />
            </label>
          </div>
          <label>
            Units per dose
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={form.units_per_dose}
              onChange={(event) => setForm({ ...form, units_per_dose: event.target.value })}
            />
          </label>
          <fieldset className="weekday-picker">
            <legend>Repeat on</legend>
            {weekdays.map(([label, day]) => (
              <label key={day}>
                <input
                  type="checkbox"
                  checked={form.days_of_week.includes(day)}
                  onChange={() => toggleDay(day)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          {error && <p className="error-message">{error}</p>}
          <button className="button-primary" disabled={!medicines.length}>Save schedule</button>
          {!medicines.length && <small>Add a medicine before creating a schedule.</small>}
        </form>
        <section className="panel">
          <div className="panel-heading"><div><p className="eyebrow">PLAN</p><h2>Schedules</h2></div></div>
          {schedules.length ? (
            <div className="reminder-list">
              {schedules.map((schedule) => {
                const medicine = medicines.find((item) => item.id === schedule.medicine_id);
                return (
                  <div className="reminder-row" key={schedule.id}>
                    <span className="schedule-icon"><Icon name="clock" size={17} /></span>
                    <div>
                      <strong>{medicine?.name || "Medicine"}</strong>
                      <small>{schedule.time_of_day} · {schedule.scheduled_time.slice(0, 5)} · {schedule.units_per_dose} units</small>
                      <small>{schedule.days_of_week.map((day) => weekdays[day][0]).join(", ")}</small>
                    </div>
                    <span className={`status-pill ${schedule.is_active ? "status-taken" : "status-missed"}`}>
                      {schedule.is_active ? "active" : "paused"}
                    </span>
                    {schedule.is_active && (
                      <button className="text-button" onClick={() => deactivate(schedule.id)}>Pause</button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : <p className="empty-state">No schedules yet.</p>}
        </section>
      </div>
    </section>
  );
}
