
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
  CalendarDays,
  Repeat,
  ChevronDown,
} from "lucide-react";

import DashboardLayout from "../components/DashboardLayout";
import {
  addMedication,
  getMedications,
  extractMedicineInformation,
  updateMedication,
  deleteMedication,
  addMedicationSchedule,
  getMedicationSchedules,
  updateMedicationSchedule,
  deactivateMedicationSchedule,
  getMedicationRecurrence,
  saveMedicationRecurrence,
  configureMedicationStock,
  getMedicationStock,
  adjustMedicationStock,
  getMedicationStockTransactions,
  updateMedicationLowStockThreshold,
  getMedicationRefillPrediction,
} from "../services/medicationService";


// ==========================================
// CONSTANTS
// ==========================================

const WEEKDAYS = [
  { label: "Monday", short: "Mon", value: 0 },
  { label: "Tuesday", short: "Tue", value: 1 },
  { label: "Wednesday", short: "Wed", value: 2 },
  { label: "Thursday", short: "Thu", value: 3 },
  { label: "Friday", short: "Fri", value: 4 },
  { label: "Saturday", short: "Sat", value: 5 },
  { label: "Sunday", short: "Sun", value: 6 },
];

const DEFAULT_RECURRENCE = {
  recurrence_type: "daily",
  interval_value: "1",
  interval_unit: "days",
  weekdays: [],
  day_of_month: "1",
};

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

// ==========================================
// MEDICATION MANAGEMENT
// ==========================================

function MedicationManagement() {
  const [medications, setMedications] = useState([]);
  const [schedules, setSchedules] = useState({});
  const [scheduleInputs, setScheduleInputs] = useState({});
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [scheduleMessages, setScheduleMessages] = useState({});

  // Recurrence settings
  const [recurrenceInputs, setRecurrenceInputs] = useState({});
  const [recurrenceMessages, setRecurrenceMessages] = useState({});
  const [savingRecurrence, setSavingRecurrence] = useState({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingId, setEditingId] = useState(null);
  // Stock management
  const [stockData, setStockData] = useState({});
  const [stockInputs, setStockInputs] = useState({});
  const [stockMessages, setStockMessages] = useState({});
  const [stockLoading, setStockLoading] = useState({});
  const [stockTransactions, setStockTransactions] = useState({});
  const [showStockHistory, setShowStockHistory] = useState({});
  const [showStockPanel, setShowStockPanel] = useState({});
  const [showSchedulePanel, setShowSchedulePanel] = useState({});
  const [showRecurrencePanel, setShowRecurrencePanel] = useState({});
    // Low-stock threshold management
  const [thresholdInputs, setThresholdInputs] = useState({});
  const [thresholdLoading, setThresholdLoading] = useState({});
  const [thresholdMessages, setThresholdMessages] = useState({});

  // Medication refill prediction
  const [refillPredictions, setRefillPredictions] = useState({});
  const [refillLoading, setRefillLoading] = useState({});

// Expand one medication card at a time
const [expandedMedicationId, setExpandedMedicationId] = useState(null);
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
// MILESTONE 3: MEDICINE OCR
// ==========================================

const [ocrFile, setOcrFile] = useState(null);
const [ocrLoading, setOcrLoading] = useState(false);
const [ocrError, setOcrError] = useState("");
const [ocrData, setOcrData] = useState(null);
const [ocrExtractedText, setOcrExtractedText] = useState("");
const [ocrMissingFields, setOcrMissingFields] = useState([]);

// ==========================================
// OCR FILE SELECTION
// ==========================================

const handleOcrFileChange = (e) => {
  const file = e.target.files?.[0];

  setOcrFile(file || null);
  setOcrData(null);
  setOcrExtractedText("");
  setOcrMissingFields([]);
  setOcrError("");
};

// ==========================================
// EXTRACT MEDICINE INFORMATION
// ==========================================

const handleOcrExtract = async () => {
  if (!ocrFile) {
    setOcrError("Please select an image or PDF file.");
    return;
  }

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ];

  if (!allowedTypes.includes(ocrFile.type)) {
    setOcrError("Only JPG, PNG, WEBP, and PDF files are allowed.");
    return;
  }

  if (ocrFile.size > 5 * 1024 * 1024) {
    setOcrError("File size must not exceed 5 MB.");
    return;
  }

  try {
    setOcrLoading(true);
    setOcrError("");

    const result = await extractMedicineInformation(ocrFile);

    setOcrData(result.structured_data || {});
    setOcrExtractedText(result.extracted_text || "");
    setOcrMissingFields(result.missing_fields || []);

  } catch (err) {
  const detail = err.response?.data?.detail;

  let errorMessage = "Failed to extract medicine information.";

  if (typeof detail === "string") {
    errorMessage = detail;
  } else if (Array.isArray(detail)) {
    errorMessage = detail
      .map((item) => {
        const location = item.loc?.join(" → ") || "Request";
        return `${location}: ${item.msg || "Invalid input"}`;
      })
      .join("; ");
  } else if (detail && typeof detail === "object") {
    errorMessage = JSON.stringify(detail);
  }

  setOcrError(errorMessage);
  console.error("OCR extraction error:", err.response?.data || err);
}finally {
    setOcrLoading(false);
  }
};

// ==========================================
// UPDATE EXTRACTED OCR FIELD
// ==========================================

const handleOcrFieldChange = (e) => {
  const { name, value } = e.target;

  setOcrData((previous) => ({
    ...previous,
    [name]: value,
  }));

  setOcrMissingFields((previous) =>
    previous.filter((field) => field !== name)
  );
};

// ==========================================
// APPLY REVIEWED OCR DATA TO MEDICATION FORM
// ==========================================

const handleApplyOcrData = () => {
  if (!ocrData) return;

  setFormData((previous) => ({
    ...previous,
    medicine_name:
      ocrData.medicine_name || previous.medicine_name,
    dosage:
      ocrData.dosage || previous.dosage,
    frequency:
      ocrData.frequency || previous.frequency,
  }));

  setSuccess(
    "OCR details transferred. Please review the medication form and complete the required dates."
  );

  setError("");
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

  // ==========================================
  // LOAD MEDICATION RECURRENCE
  // ==========================================

  const loadMedicationRecurrence = async (medicationId) => {
    try {
      const data = await getMedicationRecurrence(medicationId);

      setRecurrenceInputs((previous) => ({
        ...previous,
        [medicationId]: {
          recurrence_type: data.recurrence_type,
          interval_value: String(data.interval_value ?? 1),
          interval_unit: data.interval_unit || "days",
          weekdays: data.weekdays || [],
          day_of_month: String(data.day_of_month ?? 1),
        },
      }));

      setRecurrenceMessages((previous) => ({
        ...previous,
        [medicationId]: {},
      }));
    } catch (err) {
      if (err.response?.status === 404) {
        setRecurrenceInputs((previous) => ({
          ...previous,
          [medicationId]: { ...DEFAULT_RECURRENCE },
        }));
        return;
      }

      setRecurrenceInputs((previous) => ({
        ...previous,
        [medicationId]: { ...DEFAULT_RECURRENCE },
      }));

      setRecurrenceMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to load recurrence settings.",
        },
      }));
    }
  };
  // ==========================================
  // STOCK MANAGEMENT HANDLERS
  // ==========================================

  const loadMedicationStock = async (medicationId) => {
    try {
      setStockLoading((previous) => ({
        ...previous,
        [medicationId]: true,
      }));

      const data = await getMedicationStock(medicationId);

      setStockData((previous) => ({
        ...previous,
        [medicationId]: data,
      }));

      setStockInputs((previous) => ({
        ...previous,
        [medicationId]: {
          ...(previous[medicationId] || {}),
          stock_quantity: data.stock_quantity ?? "",
          stock_unit: data.stock_unit ?? "tablets",
          quantity_per_dose: data.quantity_per_dose ?? "1",
          adjustment_action: "add",
          adjustment_quantity: "",
          adjustment_note: "",
        },
      }));
      setThresholdInputs((previous) => ({
        ...previous,
        [medicationId]:
          previous[medicationId] ??
          String(data.low_stock_threshold ?? ""),
      }));
    } catch (err) {
      setStockMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to load medication stock.",
        },
      }));
    } finally {
      setStockLoading((previous) => ({
        ...previous,
        [medicationId]: false,
      }));
    }
  };

  const handleStockInputChange = (medicationId, field, value) => {
    setStockInputs((previous) => ({
      ...previous,
      [medicationId]: {
        ...previous[medicationId],
        [field]: value,
      },
    }));
  };
  // ==========================================
  // LOW-STOCK THRESHOLD MANAGEMENT
  // ==========================================

  const handleThresholdInputChange = (medicationId, value) => {
    setThresholdInputs((previous) => ({
      ...previous,
      [medicationId]: value,
    }));
  };

  const handleSaveLowStockThreshold = async (medicationId) => {
    try {
      setThresholdLoading((previous) => ({
        ...previous,
        [medicationId]: true,
      }));

      setThresholdMessages((previous) => ({
        ...previous,
        [medicationId]: {},
      }));

      const data = await updateMedicationLowStockThreshold(
        medicationId,
        thresholdInputs[medicationId]
      );

      setStockData((previous) => ({
        ...previous,
        [medicationId]: {
          ...previous[medicationId],
          ...data,
        },
      }));

      setThresholdInputs((previous) => ({
        ...previous,
        [medicationId]: String(data.low_stock_threshold ?? ""),
      }));

      setThresholdMessages((previous) => ({
        ...previous,
        [medicationId]: {
          success: "Low-stock threshold saved successfully.",
        },
      }));
    } catch (err) {
      setThresholdMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to save low-stock threshold.",
        },
      }));
    } finally {
      setThresholdLoading((previous) => ({
        ...previous,
        [medicationId]: false,
      }));
    }
  };

  // ==========================================
  // REFILL PREDICTION
  // ==========================================

  const loadRefillPrediction = async (medicationId) => {
    try {
      setRefillLoading((previous) => ({
        ...previous,
        [medicationId]: true,
      }));

      const data = await getMedicationRefillPrediction(medicationId);

      setRefillPredictions((previous) => ({
        ...previous,
        [medicationId]: data,
      }));
    } catch (err) {
      setRefillPredictions((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to load refill prediction.",
        },
      }));
    } finally {
      setRefillLoading((previous) => ({
        ...previous,
        [medicationId]: false,
      }));
    }
  };
  const handleConfigureStock = async (medicationId) => {
    const inputs = stockInputs[medicationId];

    try {
      setStockLoading((previous) => ({
        ...previous,
        [medicationId]: true,
      }));

      setStockMessages((previous) => ({
        ...previous,
        [medicationId]: {},
      }));

      const data = await configureMedicationStock(medicationId, {
        stock_quantity: inputs.stock_quantity,
        stock_unit: inputs.stock_unit,
        quantity_per_dose: inputs.quantity_per_dose,
      });

      setStockData((previous) => ({
        ...previous,
        [medicationId]: data,
      }));

      setStockMessages((previous) => ({
        ...previous,
        [medicationId]: {
          success: "Initial stock configured successfully.",
        },
      }));

      await loadMedicationStock(medicationId);
    } catch (err) {
      setStockMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to configure medication stock.",
        },
      }));
    } finally {
      setStockLoading((previous) => ({
        ...previous,
        [medicationId]: false,
      }));
    }
  };

  const handleStockAdjustment = async (medicationId) => {
    const inputs = stockInputs[medicationId];

    try {
      setStockLoading((previous) => ({
        ...previous,
        [medicationId]: true,
      }));

      setStockMessages((previous) => ({
        ...previous,
        [medicationId]: {},
      }));

      const data = await adjustMedicationStock(medicationId, {
        action: inputs.adjustment_action,
        quantity: inputs.adjustment_quantity,
        note: inputs.adjustment_note || null,
      });

      setStockData((previous) => ({
        ...previous,
        [medicationId]: data,
      }));

      setStockInputs((previous) => ({
        ...previous,
        [medicationId]: {
          ...previous[medicationId],
          adjustment_quantity: "",
          adjustment_note: "",
        },
      }));

      setStockMessages((previous) => ({
        ...previous,
        [medicationId]: {
          success: "Stock updated successfully.",
        },
      }));

      if (showStockHistory[medicationId]) {
        await loadStockTransactions(medicationId);
      }
    } catch (err) {
      setStockMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to update medication stock.",
        },
      }));
    } finally {
      setStockLoading((previous) => ({
        ...previous,
        [medicationId]: false,
      }));
    }
  };

  const loadStockTransactions = async (medicationId) => {
    try {
      const data = await getMedicationStockTransactions(medicationId);

      setStockTransactions((previous) => ({
        ...previous,
        [medicationId]: data,
      }));
    } catch (err) {
      setStockMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to load stock history.",
        },
      }));
    }
  };

  const toggleStockHistory = async (medicationId) => {
    const shouldShow = !showStockHistory[medicationId];

    setShowStockHistory((previous) => ({
      ...previous,
      [medicationId]: shouldShow,
    }));

    if (shouldShow) {
      await loadStockTransactions(medicationId);
    }
  };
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
        data.flatMap((medication) => [
          loadSchedules(medication.id),
          loadMedicationRecurrence(medication.id),
          loadMedicationStock(medication.id),
        ])
      );
    } catch (err) {
      setError(
        err.response?.data?.detail || "Failed to load medications."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMedications();
  }, []);

  // ==========================================
  // MEDICATION FORM
  // ==========================================

  const handleChange = (e) => {
    setFormData((previous) => ({
      ...previous,
      [e.target.name]: e.target.value,
    }));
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
  // RECURRENCE INPUT HANDLERS
  // ==========================================

  const handleRecurrenceChange = (medicationId, field, value) => {
    setRecurrenceInputs((previous) => ({
      ...previous,
      [medicationId]: {
        ...(previous[medicationId] || DEFAULT_RECURRENCE),
        [field]: value,
      },
    }));
    setRecurrenceMessages((previous) => ({
      ...previous,
      [medicationId]: {},
    }));
  };

  const handleWeekdayToggle = (medicationId, weekday) => {
    const current =
      recurrenceInputs[medicationId] || DEFAULT_RECURRENCE;

    const selected = current.weekdays || [];

    const updated = selected.includes(weekday)
      ? selected.filter((day) => day !== weekday)
      : [...selected, weekday].sort((a, b) => a - b);

    handleRecurrenceChange(
      medicationId,
      "weekdays",
      updated
    );
  };
  // ==========================================
  // SAVE RECURRENCE SETTINGS
  // ==========================================

  const handleSaveRecurrence = async (medicationId) => {
    const input =
      recurrenceInputs[medicationId] || DEFAULT_RECURRENCE;

    const recurrenceType = input.recurrence_type;
    const intervalValue = Number(input.interval_value);

    if (
      !Number.isInteger(intervalValue) ||
      intervalValue < 1 ||
      intervalValue > 365
    ) {
      setRecurrenceMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error: "Interval must be between 1 and 365.",
        },
      }));
      return;
    }

    const payload = {
      recurrence_type: recurrenceType,
      interval_value: intervalValue,
      interval_unit: null,
      weekdays: null,
      day_of_month: null,
    };

    if (recurrenceType === "daily") {
      payload.interval_value = 1;
      payload.interval_unit = "days";
    }

    if (recurrenceType === "interval") {
      payload.interval_unit = input.interval_unit;
    }

    if (recurrenceType === "weekly") {
      if (!input.weekdays || input.weekdays.length === 0) {
        setRecurrenceMessages((previous) => ({
          ...previous,
          [medicationId]: {
            error: "Please select at least one weekday.",
          },
        }));
        return;
      }

      payload.interval_unit = "weeks";
      payload.weekdays = [...input.weekdays].sort(
        (a, b) => a - b
      );
    }

    if (recurrenceType === "monthly") {
      const day = Number(input.day_of_month);

      if (!Number.isInteger(day) || day < 1 || day > 31) {
        setRecurrenceMessages((previous) => ({
          ...previous,
          [medicationId]: {
            error: "Select a valid day between 1 and 31.",
          },
        }));
        return;
      }

      payload.interval_unit = "months";
      payload.day_of_month = day;
    }

    try {
      setSavingRecurrence((previous) => ({
        ...previous,
        [medicationId]: true,
      }));

      setRecurrenceMessages((previous) => ({
        ...previous,
        [medicationId]: {},
      }));

      const saved = await saveMedicationRecurrence(
        medicationId,
        payload
      );

      setRecurrenceInputs((previous) => ({
        ...previous,
        [medicationId]: {
          recurrence_type: saved.recurrence_type,
          interval_value: String(saved.interval_value),
          interval_unit: saved.interval_unit || "days",
          weekdays: saved.weekdays || [],
          day_of_month: String(saved.day_of_month ?? 1),
        },
      }));

      setRecurrenceMessages((previous) => ({
        ...previous,
        [medicationId]: {
          success: "Recurrence settings saved successfully.",
        },
      }));
    } catch (err) {
      setRecurrenceMessages((previous) => ({
        ...previous,
        [medicationId]: {
          error:
            err.response?.data?.detail ||
            "Failed to save recurrence settings.",
        },
      }));
    } finally {
      setSavingRecurrence((previous) => ({
        ...previous,
        [medicationId]: false,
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
{/* ==========================================
    MILESTONE 3: MEDICINE OCR PANEL
========================================== */}
<div className="ocr-panel full-width">
  <div className="ocr-panel-heading">
    <div className="ocr-icon">
      <ClipboardList size={20} />
    </div>
    <div>
      <h4>Scan Medicine / Prescription</h4>
      <p>
        Upload a medicine package or printed prescription
        image or PDF to extract medicine details.
      </p>
    </div>
  </div>

  <div className="ocr-upload-area">
    <input
      type="file"
      id="medicine-ocr-file"
      accept=".jpg,.jpeg,.png,.webp,.pdf"
      onChange={handleOcrFileChange}
      disabled={ocrLoading}
    />

    {ocrFile && (
      <p className="ocr-file-name">
        Selected: {ocrFile.name}
      </p>
    )}

    <button
      type="button"
      className="primary-button"
      onClick={handleOcrExtract}
      disabled={!ocrFile || ocrLoading}
    >
      {ocrLoading ? (
        <>
          <Clock size={16} /> Extracting...
        </>
      ) : (
        <>
          <ClipboardList size={16} /> Extract Medicine Details
        </>
      )}
    </button>
  </div>

  {ocrError && (
    <div className="feedback-message error-message">
      {ocrError}
    </div>
  )}

  {ocrData && (
    <div className="ocr-review-section">
      <div className="ocr-review-heading">
        <h4>Review Extracted Information</h4>
        <p>
          Verify and correct these fields before transferring
          the details to your medication form.
        </p>
      </div>

      <div className="ocr-review-grid">
        {[
          { name: "medicine_name", label: "Medicine Name" },
          { name: "brand_name", label: "Brand Name" },
          { name: "strength", label: "Strength" },
          { name: "form", label: "Medicine Form" },
          { name: "dosage", label: "Dosage" },
          { name: "frequency", label: "Frequency" },
          { name: "duration", label: "Duration" },
          { name: "route", label: "Route" },
        ].map((field) => (
          <div className="form-field" key={field.name}>
            <label htmlFor={`ocr-${field.name}`}>
              {field.label}
            </label>
            <input
              id={`ocr-${field.name}`}
              type="text"
              name={field.name}
              value={ocrData[field.name] || ""}
              onChange={handleOcrFieldChange}
              placeholder={`Enter ${field.label.toLowerCase()}`}
            />
          </div>
        ))}
      </div>

      {ocrMissingFields.length > 0 && (
        <p className="ocr-warning">
          Some information could not be extracted.
          Please verify the fields and fill in missing details.
        </p>
      )}

      <button
        type="button"
        className="primary-button"
        onClick={handleApplyOcrData}
        disabled={!ocrData.medicine_name}
      >
        <ClipboardList size={16} />
        Use Reviewed Details
      </button>

      <details className="ocr-raw-text">
        <summary>View Original Extracted Text</summary>
        <pre>{ocrExtractedText}</pre>
      </details>

      <p className="ocr-disclaimer">
        OCR results may contain errors. Always verify the
        information against your original prescription.
        This feature does not validate medical instructions.
      </p>
    </div>
  )}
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

                const recurrence =
                  recurrenceInputs[medication.id] ||
                  DEFAULT_RECURRENCE;

                const isSavingRecurrence =
                  savingRecurrence[medication.id] || false;

                const isEditingThisSchedule =
                  editingSchedule?.medicationId === medication.id;

                  const isExpanded = expandedMedicationId === medication.id;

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
                    <button
  type="button"
  className="medication-item-top medication-expand-trigger"
  onClick={() =>
    setExpandedMedicationId((previous) =>
      previous === medication.id ? null : medication.id
    )
  }
  aria-expanded={isExpanded}
>
  <div className="medicine-icon">
    <Pill size={20} />
  </div>

  <div className="medicine-title">
    <h4>{medication.medicine_name}</h4>
    <span>{medication.dosage}</span>
    <small>{medication.frequency}</small>
  </div>

  <ChevronDown
    className={`medication-expand-icon ${
      isExpanded ? "expanded" : ""
    }`}
    size={22}
  />
</button>

{isExpanded && (
  <div className="medication-item-expanded">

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


{/* STOCK MANAGEMENT */}
<div className="medication-stock-section">
  <div className="stock-heading">
    <div>
      <h4>Stock Management</h4>
      <p>Track remaining medicine quantity.</p>
    </div>

    <button
      type="button"
      className="stock-history-button"
      onClick={() =>
        setShowStockPanel((previous) => ({
          ...previous,
          [medication.id]: !previous[medication.id],
        }))
      }
    >
      {showStockPanel[medication.id] ? "Hide Details" : "Manage Stock"}
    </button>
  </div>


  {stockLoading[medication.id] ? (
    <p>Loading stock information...</p>
  ) : (
    <>
      {stockData[medication.id]?.stock_quantity == null ? (
        <div className="stock-current">
          <span>Available Stock</span>
          <strong>Not configured</strong>
        </div>
      ) : (
        <div className="stock-configured">
          <div className="stock-current">
            <span>Available Stock</span>
            <strong>
              {stockData[medication.id].stock_quantity}{" "}
              {stockData[medication.id].stock_unit}
            </strong>
          </div>

          <p>
            Quantity per dose:{" "}
            <strong>
              {stockData[medication.id].quantity_per_dose}{" "}
              {stockData[medication.id].stock_unit}
            </strong>
          </p>
        </div>
      )}

      {showStockPanel[medication.id] && (
        <div className="stock-management-details">
          {stockData[medication.id]?.stock_quantity == null ? (
            <div className="stock-config-form">
              <h5>Configure Initial Stock</h5>

              <div className="stock-form-grid">
                <label>
                  Initial Quantity
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={stockInputs[medication.id]?.stock_quantity ?? ""}
                    onChange={(e) =>
                      handleStockInputChange(
                        medication.id,
                        "stock_quantity",
                        e.target.value
                      )
                    }
                    placeholder="e.g. 30"
                  />
                </label>

                <label>
                  Unit
                  <input
                    type="text"
                    maxLength="30"
                    value={stockInputs[medication.id]?.stock_unit ?? "tablets"}
                    onChange={(e) =>
                      handleStockInputChange(
                        medication.id,
                        "stock_unit",
                        e.target.value
                      )
                    }
                    placeholder="tablets, capsules, ml"
                  />
                </label>

                <label>
                  Quantity Per Dose
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={stockInputs[medication.id]?.quantity_per_dose ?? "1"}
                    onChange={(e) =>
                      handleStockInputChange(
                        medication.id,
                        "quantity_per_dose",
                        e.target.value
                      )
                    }
                    placeholder="e.g. 1"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => handleConfigureStock(medication.id)}
                disabled={stockLoading[medication.id]}
              >
                Configure Stock
              </button>
            </div>
          ) : (
            <>
              <div className="stock-adjustment-form">
                <h5>Adjust Stock</h5>

                <select
                  value={stockInputs[medication.id]?.adjustment_action ?? "add"}
                  onChange={(e) =>
                    handleStockInputChange(
                      medication.id,
                      "adjustment_action",
                      e.target.value
                    )
                  }
                >
                  <option value="add">Add Stock</option>
                  <option value="remove">Remove Stock</option>
                </select>

                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Quantity"
                  value={stockInputs[medication.id]?.adjustment_quantity ?? ""}
                  onChange={(e) =>
                    handleStockInputChange(
                      medication.id,
                      "adjustment_quantity",
                      e.target.value
                    )
                  }
                />

                <input
                  type="text"
                  maxLength="255"
                  placeholder="Note (optional)"
                  value={stockInputs[medication.id]?.adjustment_note ?? ""}
                  onChange={(e) =>
                    handleStockInputChange(
                      medication.id,
                      "adjustment_note",
                      e.target.value
                    )
                  }
                />

                <button
                  type="button"
                  onClick={() => handleStockAdjustment(medication.id)}
                  disabled={stockLoading[medication.id]}
                >
                  Update Stock
                </button>
              </div>
                            {/* LOW-STOCK ALERT CONFIGURATION */}
              <div className="stock-threshold-panel">
                <h5>Low-Stock Alert</h5>
                <p>
                  Receive a notification when available stock reaches this
                  quantity or falls below it.
                </p>

                <div className="stock-threshold-form">
                  <label>
                    Alert Threshold ({stockData[medication.id]?.stock_unit})
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Enter threshold"
                      value={thresholdInputs[medication.id] ?? ""}
                      onChange={(e) =>
                        handleThresholdInputChange(
                          medication.id,
                          e.target.value
                        )
                      }
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      handleSaveLowStockThreshold(medication.id)
                    }
                    disabled={
                      thresholdLoading[medication.id] ||
                      thresholdInputs[medication.id] === ""
                    }
                  >
                    {thresholdLoading[medication.id]
                      ? "Saving..."
                      : "Save Threshold"}
                  </button>
                </div>

                {stockData[medication.id]?.low_stock_threshold != null && (
                  <p className="stock-threshold-status">
                    Current threshold:{" "}
                    <strong>
                      {stockData[medication.id].low_stock_threshold}{" "}
                      {stockData[medication.id].stock_unit}
                    </strong>
                    {" — "}
                    {Number(stockData[medication.id].stock_quantity) <=
                    Number(stockData[medication.id].low_stock_threshold)
                      ? "Stock is at or below the threshold."
                      : "Stock level is healthy."}
                  </p>
                )}

                {thresholdMessages[medication.id]?.error && (
                  <p className="stock-error">
                    {thresholdMessages[medication.id].error}
                  </p>
                )}

                {thresholdMessages[medication.id]?.success && (
                  <p className="stock-success">
                    {thresholdMessages[medication.id].success}
                  </p>
                )}
              </div>
                            {/* REFILL PREDICTION */}
              <div className="refill-prediction-panel">
                <h5>Refill Prediction</h5>
                <p>
                  Estimate when this medicine may run out using recorded
                  consumption history.
                </p>

                <button
                  type="button"
                  className="stock-history-button"
                  onClick={() => loadRefillPrediction(medication.id)}
                  disabled={refillLoading[medication.id]}
                >
                  {refillLoading[medication.id]
                    ? "Calculating..."
                    : "Check Refill Prediction"}
                </button>

                {refillPredictions[medication.id]?.error && (
                  <p className="stock-error">
                    {refillPredictions[medication.id].error}
                  </p>
                )}

                {refillPredictions[medication.id] &&
                  !refillPredictions[medication.id].error && (
                    <div className="refill-prediction-result">
                      <p>
                        {refillPredictions[medication.id].message}
                      </p>

                      {refillPredictions[medication.id].prediction_status ===
                        "predicted" && (
                        <>
                          <p>
                            Average daily consumption:{" "}
                            <strong>
                              {
                                refillPredictions[medication.id]
                                  .average_daily_consumption
                              }{" "}
                              {refillPredictions[medication.id].stock_unit}
                            </strong>
                          </p>

                          <p>
                            Estimated days remaining:{" "}
                            <strong>
                              {
                                refillPredictions[medication.id]
                                  .estimated_days_remaining
                              } days
                            </strong>
                          </p>

                          <p>
                            Predicted depletion date:{" "}
                            <strong>
                              {
                                refillPredictions[medication.id]
                                  .predicted_depletion_date
                              }
                            </strong>
                          </p>

                          <p>
                            Recommended refill date:{" "}
                            <strong>
                              {
                                refillPredictions[medication.id]
                                  .recommended_refill_date
                              }
                            </strong>
                          </p>
                        </>
                      )}
                    </div>
                  )}
              </div>

              <button
                type="button"
                className="stock-history-button"
                onClick={() => toggleStockHistory(medication.id)}
              >
                {showStockHistory[medication.id]
                  ? "Hide Stock History"
                  : "View Stock History"}
              </button>

              {showStockHistory[medication.id] && (
                <div className="stock-history-list">
                  <h5>Stock Transactions</h5>

                  {stockTransactions[medication.id]?.length > 0 ? (
                    stockTransactions[medication.id].map((transaction) => (
                      <div key={transaction.id} className="stock-history-item">
                        <strong>
                          {transaction.transaction_type.replaceAll("_", " ")}
                        </strong>
                        <span>
                          {transaction.quantity_change > 0 ? "+" : ""}
                          {transaction.quantity_change}{" "}
                          {stockData[medication.id].stock_unit}
                        </span>
                        <small>
                          {transaction.previous_quantity} →{" "}
                          {transaction.new_quantity}
                        </small>
                      </div>
                    ))
                  ) : (
                    <p>No stock transactions found.</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {stockMessages[medication.id]?.error && (
        <p className="stock-error">
          {stockMessages[medication.id].error}
        </p>
      )}

      {stockMessages[medication.id]?.success && (
        <p className="stock-success">
          {stockMessages[medication.id].success}
        </p>
      )}
    </>
  )}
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

    <button
      type="button"
      className="stock-history-button"
      onClick={() =>
        setShowSchedulePanel((previous) => ({
          ...previous,
          [medication.id]: !previous[medication.id],
        }))
      }
    >
      {showSchedulePanel[medication.id]
        ? "Hide Schedule"
        : "Manage Schedule"}
    </button>
  </div>

  {showSchedulePanel[medication.id] && (
    <>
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
    </>
  )}
</div>

{/* REPEAT SCHEDULE */}

<div className="recurrence-settings">
  <div className="recurrence-heading">
    <div className="section-icon">
      <Repeat size={18} />
    </div>

    <div>
      <h4>Repeat Schedule</h4>
      <p>
        Choose which days this medicine should be scheduled.
      </p>
    </div>

    <button
      type="button"
      className="stock-history-button"
      onClick={() =>
        setShowRecurrencePanel((previous) => ({
          ...previous,
          [medication.id]: !previous[medication.id],
        }))
      }
    >
      {showRecurrencePanel[medication.id]
        ? "Hide Repeat Settings"
        : "Manage Repeat"}
    </button>
  </div>

  {showRecurrencePanel[medication.id] && (
    <>
      <div className="form-field">
        <label>Recurrence Type</label>

        <select
          value={recurrence.recurrence_type}
          onChange={(e) =>
            handleRecurrenceChange(
              medication.id,
              "recurrence_type",
              e.target.value
            )
          }
        >
          <option value="daily">Every day</option>
          <option value="weekly">Selected weekdays</option>
          <option value="monthly">Monthly</option>
          <option value="interval">Custom interval</option>
        </select>
      </div>

      {/* WEEKLY OPTIONS */}

      {recurrence.recurrence_type === "weekly" && (
        <>
          <div className="form-field">
            <label>Repeat every (weeks)</label>

            <input
              type="number"
              min="1"
              max="365"
              value={recurrence.interval_value}
              onChange={(e) =>
                handleRecurrenceChange(
                  medication.id,
                  "interval_value",
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-field">
            <label>Select weekdays *</label>

            <div className="weekday-options">
              {WEEKDAYS.map((day) => {
                const selected =
                  recurrence.weekdays?.includes(day.value);

                return (
                  <button
                    key={day.value}
                    type="button"
                    className={`weekday-option ${
                      selected ? "selected" : ""
                    }`}
                    aria-pressed={Boolean(selected)}
                    onClick={() =>
                      handleWeekdayToggle(
                        medication.id,
                        day.value
                      )
                    }
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* MONTHLY OPTIONS */}

      {recurrence.recurrence_type === "monthly" && (
        <>
          <div className="form-field">
            <label>Repeat every (months)</label>

            <input
              type="number"
              min="1"
              max="365"
              value={recurrence.interval_value}
              onChange={(e) =>
                handleRecurrenceChange(
                  medication.id,
                  "interval_value",
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-field">
            <label>Day of the month</label>

            <input
              type="number"
              min="1"
              max="31"
              value={recurrence.day_of_month}
              onChange={(e) =>
                handleRecurrenceChange(
                  medication.id,
                  "day_of_month",
                  e.target.value
                )
              }
            />

            <small>
              If a month has fewer days, the last day of that
              month will be used.
            </small>
          </div>
        </>
      )}

      {/* CUSTOM INTERVAL OPTIONS */}

      {recurrence.recurrence_type === "interval" && (
        <>
          <div className="form-field">
            <label>Repeat after</label>

            <input
              type="number"
              min="1"
              max="365"
              value={recurrence.interval_value}
              onChange={(e) =>
                handleRecurrenceChange(
                  medication.id,
                  "interval_value",
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-field">
            <label>Interval Unit</label>

            <select
              value={recurrence.interval_unit}
              onChange={(e) =>
                handleRecurrenceChange(
                  medication.id,
                  "interval_unit",
                  e.target.value
                )
              }
            >
              <option value="days">Days</option>
              <option value="weeks">Weeks</option>
              <option value="months">Months</option>
            </select>
          </div>
        </>
      )}

      {recurrence.recurrence_type === "daily" && (
        <p className="recurrence-description">
          This medicine will be scheduled every day within
          its prescribed start and end dates.
        </p>
      )}

      <div className="recurrence-save-actions">
        <button
          type="button"
          className="primary-button"
          disabled={isSavingRecurrence}
          onClick={() =>
            handleSaveRecurrence(medication.id)
          }
        >
          {isSavingRecurrence ? (
            "Saving..."
          ) : (
            <>
              <Save size={15} />
              Save Recurrence
            </>
          )}
        </button>
      </div>

      {recurrenceMessages[medication.id]?.error && (
        <div className="feedback-message error-message">
          {recurrenceMessages[medication.id].error}
        </div>
      )}

      {recurrenceMessages[medication.id]?.success && (
        <div className="feedback-message success-message">
          {recurrenceMessages[medication.id].success}
        </div>
      )}
    </>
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
                  </div>
                )}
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
