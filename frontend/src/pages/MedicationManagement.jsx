
import { useEffect, useState } from "react";
import {
  Pill,
  Plus,
  Pencil,
  Trash2,
  ClipboardList,
  X,
  Clock,
  Save,
  RotateCcw,
  Sunrise,
  Sun,
  Moon,
} from "lucide-react";

import DashboardLayout from "../components/DashboardLayout";

import {
  addMedication,
  getMedications,
  updateMedication,
  deleteMedication,
  addMedicationSchedule,
  getMedicationSchedules,
  updateMedicationSchedule,
  deactivateMedicationSchedule,
} from "../services/medicationService";

// ==========================================
// FORMAT TIME: 24-HOUR TO 12-HOUR
// ==========================================

const formatTime12Hour = (timeString) => {
  if (!timeString) return "";

  const [hours, minutes] = timeString.split(":");

  const date = new Date();
  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
};

// ==========================================
// GET TIME PERIOD
// ==========================================

const getTimePeriod = (timeString) => {
  if (!timeString) return "Other";

  const hour = Number(timeString.split(":")[0]);

  if (hour >= 5 && hour < 12) return "Morning";
  if (hour >= 12 && hour < 17) return "Afternoon";
  if (hour >= 17 && hour < 21) return "Evening";

  return "Night";
};

// ==========================================
// TIME PERIOD ICON
// ==========================================

const getPeriodIcon = (period) => {
  switch (period) {
    case "Morning":
      return <Sunrise size={17} />;
    case "Afternoon":
      return <Sun size={17} />;
    case "Evening":
    case "Night":
      return <Moon size={17} />;
    default:
      return <Clock size={17} />;
  }
};

function MedicationManagement() {
  const [medications, setMedications] = useState([]);
  const [schedules, setSchedules] = useState({});
  const [scheduleInputs, setScheduleInputs] = useState({});
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [scheduleMessages, setScheduleMessages] = useState({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingId, setEditingId] = useState(null);

  const initialForm = {
    medicine_name: "",
    dosage: "",
    frequency: "",
    start_date: "",
    end_date: "",
    instructions: "",
  };

  const [formData, setFormData] = useState(initialForm);

  // ==========================================
  // LOAD MEDICATIONS
  // ==========================================

  const loadMedications = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getMedications();
      setMedications(data);

      await Promise.all(
        data.map((medication) => loadSchedules(medication.id))
      );
    } catch (err) {
      setError(
        err.response?.data?.detail || "Failed to load medications."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // LOAD SCHEDULES
  // ==========================================

  const loadSchedules = async (medicationId) => {
    try {
      const data = await getMedicationSchedules(medicationId);

      setSchedules((previous) => ({
        ...previous,
        [medicationId]: data,
      }));
    } catch (err) {
      setScheduleMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to load medication schedules.",
        },
      }));
    }
  };

  useEffect(() => {
    loadMedications();
  }, []);

  // ==========================================
  // MEDICATION FORM
  // ==========================================

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setError("");
      setSuccess("");

      const medicationData = {
        ...formData,
        end_date: formData.end_date || null,
        instructions: formData.instructions || null,
      };

      if (editingId) {
        await updateMedication(editingId, medicationData);
        setSuccess("Medication updated successfully.");
      } else {
        await addMedication(medicationData);
        setSuccess("Medication added successfully.");
      }

      setFormData(initialForm);
      setEditingId(null);

      await loadMedications();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Failed to save medication."
      );
    }
  };

  const handleEdit = (medication) => {
    setEditingId(medication.id);

    setFormData({
      medicine_name: medication.medicine_name,
      dosage: medication.dosage,
      frequency: medication.frequency,
      start_date: medication.start_date,
      end_date: medication.end_date || "",
      instructions: medication.instructions || "",
    });

    setError("");
    setSuccess("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (medicationId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this medication?"
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await deleteMedication(medicationId);
      setSuccess("Medication deleted successfully.");

      await loadMedications();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Failed to delete medication."
      );
    }
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setFormData(initialForm);
    setError("");
    setSuccess("");
  };

  // ==========================================
  // SCHEDULE INPUT
  // ==========================================

  const handleScheduleTimeChange = (medicationId, value) => {
    setScheduleInputs((previous) => ({
      ...previous,
      [medicationId]: value,
    }));
  };

  // ==========================================
  // ADD SCHEDULE
  // ==========================================

  const handleAddSchedule = async (e, medicationId) => {
    e.preventDefault();

    const scheduledTime = scheduleInputs[medicationId];

    if (!scheduledTime) {
      setScheduleMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error: "Please select a reminder time.",
        },
      }));
      return;
    }

    try {
      setScheduleMessages((previous) => ({
        ...previous,
        [medicationId]: {},
      }));

      await addMedicationSchedule(medicationId, scheduledTime);

      setScheduleInputs((previous) => ({
        ...previous,
        [medicationId]: "",
      }));

      await loadSchedules(medicationId);

      setScheduleMessages((previous) => ({
        ...previous,
        [medicationId]: {
          success: "Reminder time added successfully.",
        },
      }));
    } catch (err) {
      setScheduleMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to add reminder time.",
        },
      }));
    }
  };

  // ==========================================
  // EDIT SCHEDULE
  // ==========================================

  const handleEditSchedule = (medicationId, schedule) => {
    setEditingSchedule({
      medicationId,
      scheduleId: schedule.id,
    });

    setScheduleInputs((previous) => ({
      ...previous,
      [medicationId]: schedule.scheduled_time.slice(0, 5),
    }));

    setScheduleMessages((previous) => ({
      ...previous,
      [medicationId]: {},
    }));
  };

  // ==========================================
  // UPDATE SCHEDULE
  // ==========================================

  const handleUpdateSchedule = async (e, medicationId) => {
    e.preventDefault();

    const scheduledTime = scheduleInputs[medicationId];

    if (!scheduledTime || !editingSchedule) return;

    try {
      await updateMedicationSchedule(
        medicationId,
        editingSchedule.scheduleId,
        scheduledTime
      );

      setEditingSchedule(null);

      setScheduleInputs((previous) => ({
        ...previous,
        [medicationId]: "",
      }));

      await loadSchedules(medicationId);

      setScheduleMessages((previous) => ({
        ...previous,
        [medicationId]: {
          success: "Reminder time updated successfully.",
        },
      }));
    } catch (err) {
      setScheduleMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to update reminder time.",
        },
      }));
    }
  };

  // ==========================================
  // CANCEL SCHEDULE EDIT
  // ==========================================

  const handleCancelScheduleEdit = (medicationId) => {
    setEditingSchedule(null);

    setScheduleInputs((previous) => ({
      ...previous,
      [medicationId]: "",
    }));

    setScheduleMessages((previous) => ({
      ...previous,
      [medicationId]: {},
    }));
  };

  // ==========================================
  // DEACTIVATE SCHEDULE
  // ==========================================

  const handleDeactivateSchedule = async (
    medicationId,
    scheduleId
  ) => {
    const confirmed = window.confirm(
      "Are you sure you want to deactivate this reminder time?"
    );

    if (!confirmed) return;

    try {
      await deactivateMedicationSchedule(
        medicationId,
        scheduleId
      );

      if (
        editingSchedule?.medicationId === medicationId &&
        editingSchedule?.scheduleId === scheduleId
      ) {
        setEditingSchedule(null);
      }

      await loadSchedules(medicationId);

      setScheduleMessages((previous) => ({
        ...previous,
        [medicationId]: {
          success: "Reminder time deactivated successfully.",
        },
      }));
    } catch (err) {
      setScheduleMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to deactivate reminder time.",
        },
      }));
    }
  };

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <DashboardLayout
      title="Medication Management"
      subtitle="Manage your prescribed medicines"
    >
      <div className="medication-intro">
        <div className="medication-intro-icon">
          <Pill size={25} />
        </div>

        <div>
          <h2>My Medications</h2>
          <p>
            Keep your prescribed medication information organized.
          </p>
        </div>
      </div>

      <div className="medication-page-grid">

        {/* ADD / UPDATE MEDICATION */}

        <section className="content-card medication-form-card">
          <div className="medication-section-heading">
            <div className="section-icon">
              {editingId ? <Pencil size={19} /> : <Plus size={20} />}
            </div>

            <div>
              <h3>
                {editingId ? "Update Medication" : "Add New Medication"}
              </h3>
              <p>
                {editingId
                  ? "Update the details of your medicine."
                  : "Enter your prescribed medicine details below."}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="modern-medication-form"
          >
            <div className="form-field full-width">
              <label htmlFor="medicine_name">Medicine Name *</label>
              <input
                id="medicine_name"
                type="text"
                name="medicine_name"
                placeholder="Example: Paracetamol"
                value={formData.medicine_name}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="dosage">Dosage *</label>
              <input
                id="dosage"
                type="text"
                name="dosage"
                placeholder="Example: 500 mg"
                value={formData.dosage}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="frequency">Frequency *</label>
              <input
                id="frequency"
                type="text"
                name="frequency"
                placeholder="Example: Twice a day"
                value={formData.frequency}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="start_date">Start Date *</label>
              <input
                id="start_date"
                type="date"
                name="start_date"
                value={formData.start_date}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="end_date">
                End Date (Optional)
              </label>
              <input
                id="end_date"
                type="date"
                name="end_date"
                value={formData.end_date}
                onChange={handleChange}
                min={formData.start_date || undefined}
              />
            </div>

            <div className="form-field full-width">
              <label htmlFor="instructions">
                Instructions (Optional)
              </label>
              <textarea
                id="instructions"
                name="instructions"
                placeholder="Example: Take after food, as prescribed"
                value={formData.instructions}
                onChange={handleChange}
                rows={3}
              />
            </div>

            <p className="required-note">* Required fields</p>

            <div className="form-actions full-width">
              <button type="submit" className="primary-button">
                {editingId ? (
                  <>
                    <Pencil size={16} /> Update Medication
                  </>
                ) : (
                  <>
                    <Plus size={17} /> Add Medication
                  </>
                )}
              </button>

              {editingId && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleCancelEdit}
                >
                  <X size={16} /> Cancel Edit
                </button>
              )}
            </div>
          </form>

          {error && (
            <div className="feedback-message error-message">
              {error}
            </div>
          )}

          {success && (
            <div className="feedback-message success-message">
              {success}
            </div>
          )}
        </section>

        {/* MEDICATION LIST */}

        <section className="content-card medication-list-card">
          <div className="medication-section-heading">
            <div className="section-icon">
              <ClipboardList size={20} />
            </div>

            <div>
              <h3>My Medication List</h3>
              <p>Your currently saved medication records.</p>
            </div>

            <span className="medication-count">
              {medications.length}
            </span>
          </div>

          {loading ? (
            <div className="medication-empty-state">
              Loading medications...
            </div>
          ) : medications.length === 0 ? (
            <div className="medication-empty-state">
              <Pill size={35} />
              <h4>No medications yet</h4>
              <p>Your added medications will appear here.</p>
            </div>
          ) : (
            <div className="medication-list">
              {medications.map((medication) => {
                const medicationSchedules =
                  schedules[medication.id] || [];

                const isEditingThisSchedule =
                  editingSchedule?.medicationId === medication.id;

                const activeSchedules = medicationSchedules
                  .filter((schedule) => schedule.is_active)
                  .sort((a, b) =>
                    a.scheduled_time.localeCompare(b.scheduled_time)
                  );

                const inactiveSchedules = medicationSchedules
                  .filter((schedule) => !schedule.is_active)
                  .sort((a, b) =>
                    a.scheduled_time.localeCompare(b.scheduled_time)
                  );

                return (
                  <article
                    className="medication-item"
                    key={medication.id}
                  >
                    <div className="medication-item-top">
                      <div className="medicine-icon">
                        <Pill size={20} />
                      </div>

                      <div className="medicine-title">
                        <h4>{medication.medicine_name}</h4>
                        <span>{medication.dosage}</span>
                      </div>
                    </div>

                    <div className="medication-details">
                      <div>
                        <span>Frequency</span>
                        <strong>{medication.frequency}</strong>
                      </div>

                      <div>
                        <span>Start Date</span>
                        <strong>{medication.start_date}</strong>
                      </div>

                      <div>
                        <span>End Date</span>
                        <strong>
                          {medication.end_date || "Not specified"}
                        </strong>
                      </div>

                      <div className="instruction-detail">
                        <span>Instructions</span>
                        <strong>
                          {medication.instructions || "None"}
                        </strong>
                      </div>
                    </div>

                    {/* REMINDER SCHEDULE */}

                    <div className="medication-schedule-section">
                      <div className="schedule-heading">
                        <div className="section-icon">
                          <Clock size={18} />
                        </div>

                        <div>
                          <h4>Reminder Schedule</h4>
                          <p>
                            Set the times when you need to take this medicine.
                          </p>
                        </div>
                      </div>

                      {activeSchedules.length === 0 ? (
                        <div className="schedule-empty">
                          <Clock size={20} />
                          <span>
                            No active reminder times. Add a time below.
                          </span>
                        </div>
                      ) : (
                        <div className="schedule-list">
                          {activeSchedules.map((schedule) => {
                            const period = getTimePeriod(
                              schedule.scheduled_time
                            );

                            return (
                              <div
                                className="schedule-item"
                                key={schedule.id}
                              >
                                <div className="schedule-time">
                                  <span className="schedule-period-icon">
                                    {getPeriodIcon(period)}
                                  </span>

                                  <div>
                                    <strong>
                                      {formatTime12Hour(
                                        schedule.scheduled_time
                                      )}
                                    </strong>
                                    <span>{period}</span>
                                  </div>
                                </div>

                                <div className="schedule-actions">
                                  <button
                                    type="button"
                                    className="edit-action"
                                    title="Edit reminder time"
                                    onClick={() =>
                                      handleEditSchedule(
                                        medication.id,
                                        schedule
                                      )
                                    }
                                  >
                                    <Pencil size={14} />
                                    Edit
                                  </button>

                                  <button
                                    type="button"
                                    className="delete-action"
                                    onClick={() =>
                                      handleDeactivateSchedule(
                                        medication.id,
                                        schedule.id
                                      )
                                    }
                                  >
                                    <RotateCcw size={14} />
                                    Deactivate
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {inactiveSchedules.length > 0 && (
                        <div className="inactive-schedule-section">
                          <p>
                            Inactive reminder times:{" "}
                            {inactiveSchedules
                              .map((schedule) =>
                                formatTime12Hour(schedule.scheduled_time)
                              )
                              .join(", ")}
                          </p>
                        </div>
                      )}

                      {/* ADD / EDIT TIME FORM */}

                      <form
                        className="schedule-form"
                        onSubmit={(e) =>
                          isEditingThisSchedule
                            ? handleUpdateSchedule(e, medication.id)
                            : handleAddSchedule(e, medication.id)
                        }
                      >
                        <div className="form-field">
                          <label>
                            {isEditingThisSchedule
                              ? "Update Reminder Time"
                              : "Add Reminder Time"}
                          </label>

                          <input
                            type="time"
                            value={scheduleInputs[medication.id] || ""}
                            onChange={(e) =>
                              handleScheduleTimeChange(
                                medication.id,
                                e.target.value
                              )
                            }
                            required
                          />
                        </div>

                        <div className="schedule-form-actions">
                          <button
                            type="submit"
                            className="primary-button"
                          >
                            {isEditingThisSchedule ? (
                              <>
                                <Save size={15} /> Save Time
                              </>
                            ) : (
                              <>
                                <Plus size={15} /> Add Time
                              </>
                            )}
                          </button>

                          {isEditingThisSchedule && (
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() =>
                                handleCancelScheduleEdit(medication.id)
                              }
                            >
                              <X size={15} /> Cancel
                            </button>
                          )}
                        </div>
                      </form>

                      {scheduleMessages[medication.id]?.error && (
                        <div className="feedback-message error-message">
                          {scheduleMessages[medication.id].error}
                        </div>
                      )}

                      {scheduleMessages[medication.id]?.success && (
                        <div className="feedback-message success-message">
                          {scheduleMessages[medication.id].success}
                        </div>
                      )}
                    </div>

                    {/* MEDICATION ACTIONS */}

                    <div className="medication-item-actions">
                      <button
                        type="button"
                        className="edit-action"
                        onClick={() => handleEdit(medication)}
                      >
                        <Pencil size={15} /> Edit
                      </button>

                      <button
                        type="button"
                        className="delete-action"
                        onClick={() => handleDelete(medication.id)}
                      >
                        <Trash2 size={15} /> Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}

export default MedicationManagement;
