
import { useEffect, useState } from "react";
import { CalendarDays, Plus, Pencil, Trash2 } from "lucide-react";
import api from "../services/api";
import "./Schedules.css";

function Schedules() {
  const [schedules, setSchedules] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState(null);

  const emptyForm = {
    medicine_id: "",
    time: "",
    frequency: "Daily",
    start_date: "",
    end_date: "",
  };

  const [form, setForm] = useState(emptyForm);

  const loadData = async () => {
    setLoading(true);

    try {
      const [scheduleResponse, medicineResponse] = await Promise.all([
        api.get("/schedules/"),
        api.get("/medicines/"),
      ]);

      const scheduleData = scheduleResponse.data;
      const medicineData = medicineResponse.data;

      const scheduleList = Array.isArray(scheduleData)
        ? scheduleData
        : scheduleData?.items || [];

      const medicineList = Array.isArray(medicineData)
        ? medicineData
        : medicineData?.items || [];

      // Show only active schedules.
      setSchedules(
        scheduleList.filter((schedule) => schedule.is_active !== false)
      );

      setMedicines(
        medicineList.filter((medicine) => medicine.status !== "archived")
      );

      setError("");
    } catch {
      setError("Unable to load schedules or medicines.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    const payload = {
      medicine_id: Number(form.medicine_id),
      time: form.time,
      frequency: form.frequency,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
    };

    try {
      if (editingId) {
        await api.put(`/schedules/${editingId}`, payload);
        setMessage("Schedule updated successfully.");
      } else {
        await api.post("/schedules/", payload);
        setMessage("Schedule created successfully.");
      }

      setForm(emptyForm);
      setEditingId(null);

      await loadData();
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to save schedule. Please check the details."
      );
    }
  };

  const handleEdit = (schedule) => {
    setEditingId(schedule.id);

    setForm({
      medicine_id: String(schedule.medicine_id || ""),
      time: schedule.time || schedule.times?.[0] || "",
      frequency: schedule.frequency || "Daily",
      start_date: schedule.start_date || "",
      end_date: schedule.end_date || "",
    });

    setError("");
    setMessage("");
  };

  const handleDelete = async (id) => {
    if (
      !window.confirm(
        "Deactivate this schedule? Its existing dose history will be preserved."
      )
    ) {
      return;
    }

    setError("");
    setMessage("");

    try {
      await api.delete(`/schedules/${id}`);

      // Remove the deactivated schedule from the active list immediately.
      setSchedules((previousSchedules) =>
        previousSchedules.filter((schedule) => schedule.id !== id)
      );

      // Clear the form if this schedule was being edited.
      if (editingId === id) {
        setEditingId(null);
        setForm(emptyForm);
      }

      setMessage(
        "Schedule deactivated successfully. Dose history is preserved."
      );
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to deactivate schedule."
      );
    }
  };

  const getMedicineName = (schedule) =>
    schedule.medicine_name ||
    medicines.find((medicine) => medicine.id === schedule.medicine_id)?.name ||
    "Medicine";

  return (
    <div className="schedules-page">
      <header className="schedules-header">
        <div>
          <h1>Medication Schedules</h1>
          <p>Organize your medication reminder times.</p>
        </div>

        <CalendarDays size={36} />
      </header>

      <section className="schedule-card">
        <h2>
          <Plus size={20} />
          {editingId ? "Update Schedule" : "Create Schedule"}
        </h2>

        {error && <p className="schedule-error">{error}</p>}
        {message && <p className="schedule-success">{message}</p>}

        <form className="schedule-form" onSubmit={handleSubmit}>
          <label>
            Select Medicine
            <select
              name="medicine_id"
              value={form.medicine_id}
              onChange={handleChange}
              required
            >
              <option value="">Choose medicine</option>

              {medicines.map((medicine) => (
                <option key={medicine.id} value={medicine.id}>
                  {medicine.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Reminder Time
            <input
              type="time"
              name="time"
              value={form.time}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Frequency
            <select
              name="frequency"
              value={form.frequency}
              onChange={handleChange}
            >
              <option value="Daily">Daily</option>
              <option value="Weekly">Weekly</option>
              <option value="Monthly">Monthly</option>
            </select>
          </label>

          <label>
            Start Date
            <input
              type="date"
              name="start_date"
              value={form.start_date}
              onChange={handleChange}
            />
          </label>

          <label>
            End Date
            <input
              type="date"
              name="end_date"
              value={form.end_date}
              onChange={handleChange}
            />
          </label>

          <div className="schedule-actions">
            <button type="submit">
              {editingId ? "Update Schedule" : "Create Schedule"}
            </button>

            {editingId && (
              <button
                type="button"
                className="schedule-cancel"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                  setError("");
                  setMessage("");
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="schedule-card">
        <h2>My Active Schedules ({schedules.length})</h2>

        {loading ? (
          <p>Loading schedules...</p>
        ) : schedules.length === 0 ? (
          <p>No active schedules created yet.</p>
        ) : (
          <div className="schedule-list">
            {schedules.map((schedule) => (
              <div className="schedule-item" key={schedule.id}>
                <div className="schedule-item-icon">
                  <CalendarDays size={22} />
                </div>

                <div className="schedule-item-info">
                  <strong>{getMedicineName(schedule)}</strong>

                  <p>
                    Time:{" "}
                    {schedule.time ||
                      schedule.times?.join(", ") ||
                      "Not set"}
                  </p>

                  <p>Frequency: {schedule.frequency || "Daily"}</p>
                </div>

                <div className="schedule-item-actions">
                  <button
                    type="button"
                    onClick={() => handleEdit(schedule)}
                    title="Edit"
                  >
                    <Pencil size={17} />
                  </button>

                  <button
                    type="button"
                    className="schedule-delete"
                    onClick={() => handleDelete(schedule.id)}
                    title="Deactivate schedule"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default Schedules;
