import { useEffect, useMemo, useState } from "react";
import api from "../api";
import { loadAccessiblePatients } from "../api/patients";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";

const emptyForm = {
  name: "",
  description: "",
  dosage: "",
  quantity: "",
  stock_unit: "tablet",
  disease: "",
  start_date: "",
  end_date: "",
  expiry_date: "",
};

function errorText(error) {
  const detail = error.response?.data?.detail;
  return Array.isArray(detail)
    ? detail.map((item) => item.msg).join(", ")
    : detail || "The request could not be completed.";
}

export default function MedicinesPage() {
  const { user } = useAuth();
  const [medicines, setMedicines] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [refillPredictions, setRefillPredictions] = useState([]);
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [diseaseFilter, setDiseaseFilter] = useState("all");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [medicineResponse, scheduleResponse, reminderResponse, refillResponse] =
        await Promise.all([
          api.get("/medicines"),
          api.get("/schedules"),
          api.get("/reminders/today"),
          api.get("/refills"),
        ]);
      setMedicines(medicineResponse.data);
      setSchedules(scheduleResponse.data);
      setReminders(reminderResponse.data);
      setRefillPredictions(refillResponse.data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    Promise.all([load(), loadAccessiblePatients(user)])
      .then(([, patientOptions]) => {
        setPatients(patientOptions);
        if (patientOptions.length) setPatientId(String(patientOptions[0].id));
      })
      .catch((requestError) => setError(errorText(requestError)));
  }, [user]);

  const diseases = useMemo(
    () => [...new Set(medicines.map((item) => item.disease).filter(Boolean))],
    [medicines],
  );
  const visibleMedicines =
    diseaseFilter === "all"
      ? medicines
      : medicines.filter((item) => item.disease === diseaseFilter);

  function updateField(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  function beginEdit(medicine) {
    setEditingId(medicine.id);
    setForm({
      name: medicine.name,
      description: medicine.description || "",
      dosage: medicine.dosage,
      quantity: String(medicine.quantity),
      stock_unit: medicine.stock_unit,
      disease: medicine.disease || "",
      start_date: medicine.start_date || "",
      end_date: medicine.end_date || "",
      expiry_date: medicine.expiry_date || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      ...form,
      quantity: Number(form.quantity),
      description: form.description || null,
      disease: form.disease || null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      expiry_date: form.expiry_date || null,
      ...(user.role === "patient" ? {} : { patient_id: Number(patientId) }),
    };
    try {
      if (editingId) {
        await api.patch(`/medicines/${editingId}`, payload);
      } else {
        await api.post("/medicines", payload);
      }
      setForm(emptyForm);
      setEditingId(null);
      await load();
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function remove(medicineId) {
    if (!window.confirm("Remove this medicine? Its history and dose logs remain.")) {
      return;
    }
    try {
      await api.delete(`/medicines/${medicineId}`);
      await load();
    } catch (requestError) {
      setError(errorText(requestError));
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR CARE PLAN</p>
          <h1>My medicines</h1>
          <p className="intro">Keep your treatment details and available stock up to date.</p>
        </div>
        <div className="medicine-count">
          <span>{medicines.length}</span> medicines on file
        </div>
      </div>
      <div className="content-grid">
        <form className="panel form-stack" onSubmit={submit}>
          <div className="form-panel-heading">
            <span className="section-icon"><Icon name="medicine" size={19} /></span>
            <div>
              <p className="eyebrow">{editingId ? "UPDATE DETAILS" : "NEW MEDICATION"}</p>
              <h2>{editingId ? "Edit medicine" : "Add a medicine"}</h2>
            </div>
          </div>
          {user.role !== "patient" && (
            <label>
              Patient
              <select required value={patientId} onChange={(event) => setPatientId(event.target.value)}>
                {patients.map((patient) => (
                  <option value={patient.id} key={patient.id}>{patient.full_name}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Medicine name
            <input name="name" required maxLength="160" value={form.name} onChange={updateField} />
          </label>
          <label>
            Dosage information
            <input name="dosage" required maxLength="120" placeholder="As written on the label" value={form.dosage} onChange={updateField} />
          </label>
          <div className="form-two-columns">
            <label>
              Quantity
              <input name="quantity" type="number" min="0" step="0.01" required value={form.quantity} onChange={updateField} />
            </label>
            <label>
              Stock unit
              <input name="stock_unit" required maxLength="32" value={form.stock_unit} onChange={updateField} />
            </label>
          </div>
          <label>
            Disease or condition
            <input name="disease" maxLength="160" value={form.disease} onChange={updateField} />
          </label>
          <label>
            Description
            <textarea name="description" rows="3" maxLength="4000" value={form.description} onChange={updateField} />
          </label>
          <div className="form-two-columns">
            <label>
              Start date
              <input name="start_date" type="date" value={form.start_date} onChange={updateField} />
            </label>
            <label>
              End date
              <input name="end_date" type="date" value={form.end_date} onChange={updateField} />
            </label>
          </div>
          <label>
            Expiry date
            <input name="expiry_date" type="date" value={form.expiry_date} onChange={updateField} />
          </label>
          {error && <p className="error-message">{error}</p>}
          <div className="form-actions">
            <button className="button-primary" disabled={saving || (user.role !== "patient" && !patientId)}>
              {saving ? "Saving…" : editingId ? "Save changes" : "Add medicine"}
            </button>
            {editingId && (
              <button
                type="button"
                className="button-secondary"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">MEDICATION LIST</p>
              <h2>Your medicines</h2>
            </div>
            <label className="compact-filter">
              <span className="sr-only">Filter by condition</span>
              <select
                aria-label="Filter by disease"
                value={diseaseFilter}
                onChange={(event) => setDiseaseFilter(event.target.value)}
              >
                <option value="all">All conditions</option>
                {diseases.map((disease) => (
                  <option key={disease} value={disease}>{disease}</option>
                ))}
              </select>
            </label>
          </div>
          {loading ? (
            <p className="loading-message">Loading your medicines…</p>
          ) : visibleMedicines.length ? (
            <div className="medicine-grid">
              {visibleMedicines.map((medicine) => {
                const activeSchedules = schedules.filter(
                  (schedule) =>
                    schedule.medicine_id === medicine.id && schedule.is_active,
                );
                const dosesPerWeek = activeSchedules.reduce(
                  (total, schedule) =>
                    total + schedule.days_of_week.length,
                  0,
                );
                const nextReminder = reminders
                  .filter(
                    (reminder) =>
                      reminder.medicine_id === medicine.id &&
                      ["pending", "snoozed"].includes(reminder.status),
                  )
                  .sort(
                    (left, right) =>
                      new Date(left.snoozed_until || left.scheduled_for) -
                      new Date(right.snoozed_until || right.scheduled_for),
                  )[0];
                const prediction = refillPredictions.find(
                  (item) => item.medicine_id === medicine.id,
                );
                return (
                  <article className="medicine-card" key={medicine.id}>
                    <div className="medicine-card-top">
                      <span className="medicine-card-icon">
                        <Icon name="capsule" size={21} />
                      </span>
                      <span
                        className={`status-pill ${
                          activeSchedules.length ? "status-taken" : "status-neutral"
                        }`}
                      >
                        {activeSchedules.length ? "Active" : "No schedule"}
                      </span>
                      <div className="medicine-card-actions">
                        <button
                          className="icon-button"
                          type="button"
                          aria-label={`Edit ${medicine.name}`}
                          onClick={() => beginEdit(medicine)}
                        >
                          <Icon name="edit" size={17} />
                        </button>
                        <button
                          className="icon-button danger-icon"
                          type="button"
                          aria-label={`Delete ${medicine.name}`}
                          onClick={() => remove(medicine.id)}
                        >
                          <Icon name="trash" size={17} />
                        </button>
                      </div>
                    </div>
                    <h3>{medicine.name}</h3>
                    <p className="medicine-dosage">{medicine.dosage}</p>
                    {medicine.disease && (
                      <span className="condition-tag">{medicine.disease}</span>
                    )}
                    <div className="medicine-card-details">
                      <div>
                        <span>Remaining stock</span>
                        <strong
                          className={prediction?.low_stock ? "stock-value-low" : ""}
                        >
                          {medicine.quantity} {medicine.stock_unit}
                        </strong>
                      </div>
                      <div>
                        <span>Frequency</span>
                        <strong>
                          {dosesPerWeek
                            ? `${dosesPerWeek} ${dosesPerWeek === 1 ? "dose" : "doses"} / week`
                            : "Not scheduled"}
                        </strong>
                      </div>
                    </div>
                    <div className="medicine-next-dose">
                      <Icon name="clock" size={15} />
                      <span>
                        {nextReminder
                          ? `Next dose ${new Date(
                              nextReminder.snoozed_until ||
                                nextReminder.scheduled_for,
                            ).toLocaleString()}`
                          : "No upcoming dose today"}
                      </span>
                    </div>
                    {medicine.expiry_date && (
                      <p className="medicine-expiry">
                        Expires {medicine.expiry_date}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-state medicine-empty">
              <span className="empty-icon"><Icon name="medicine" size={22} /></span>
              <strong>
                {medicines.length
                  ? "No medicines match this condition"
                  : "Your medicine list is ready"}
              </strong>
              <span>
                {medicines.length
                  ? "Choose another filter to see your medicines."
                  : "Add a medicine to keep your stock and schedule in one place."}
              </span>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
