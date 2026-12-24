
import api from "./api";

// Add medication
export const addMedication = async (medicationData) => {
  const response = await api.post("/medications/", medicationData);
  return response.data;
};

// Get all medications of logged-in patient
export const getMedications = async () => {
  const response = await api.get("/medications/");
  return response.data;
};

// Update medication
export const updateMedication = async (medicationId, medicationData) => {
  const response = await api.put(
    `/medications/${medicationId}`,
    medicationData
  );

  return response.data;
};

// Delete medication
export const deleteMedication = async (medicationId) => {
  const response = await api.delete(`/medications/${medicationId}`);
  return response.data;
};

// Get medications of an assigned patient (Caregiver)
export const getPatientMedications = async (patientId) => {
  const response = await api.get(`/medications/patient/${patientId}`);
  return response.data;
};

// ==========================================
// MILESTONE 2: MEDICATION SCHEDULES
// ==========================================

// Add a medication schedule
export const addMedicationSchedule = async (
  medicationId,
  scheduledTime
) => {
  const response = await api.post(
    `/medications/${medicationId}/schedules`,
    { scheduled_time: scheduledTime }
  );

  return response.data;
};

// Get schedules for a medication
export const getMedicationSchedules = async (medicationId) => {
  const response = await api.get(
    `/medications/${medicationId}/schedules`
  );

  return response.data;
};

// Update a medication schedule
export const updateMedicationSchedule = async (
  medicationId,
  scheduleId,
  scheduledTime
) => {
  const response = await api.put(
    `/medications/${medicationId}/schedules/${scheduleId}`,
    { scheduled_time: scheduledTime }
  );

  return response.data;
};

// Deactivate a medication schedule
export const deactivateMedicationSchedule = async (
  medicationId,
  scheduleId
) => {
  const response = await api.delete(
    `/medications/${medicationId}/schedules/${scheduleId}`
  );

  return response.data;
};
// ==========================================
// MILESTONE 2: MEDICATION RECURRENCE
// ==========================================

// Get recurrence settings for a medication
export const getMedicationRecurrence = async (medicationId) => {
  const response = await api.get(
    `/medications/${medicationId}/recurrence`
  );

  return response.data;
};

// Create or update recurrence settings
export const saveMedicationRecurrence = async (
  medicationId,
  recurrenceData
) => {
  const response = await api.post(
    `/medications/${medicationId}/recurrence`,
    recurrenceData
  );

  return response.data;
};


// ==========================================
// MILESTONE 2: DOSE MANAGEMENT
// ==========================================

// Generate doses for a selected date
export const generateDoses = async (targetDate) => {
  const response = await api.post(
    "/medications/generate-doses",
    null,
    {
      params: { target_date: targetDate },
    }
  );

  return response.data;
};

// Get doses for a selected date
export const getDoses = async (targetDate = null, period = null) => {
  const response = await api.get("/medications/doses", {
    params: {
      ...(targetDate ? { target_date: targetDate } : {}),
      ...(period ? { period } : {}),
    },
  });

  return response.data;
};

// Mark a dose as taken, missed, or snooze
export const updateDoseAction = async (
  doseId,
  action,
  snoozeMinutes = null
) => {
  const response = await api.patch(
    `/medications/doses/${doseId}/action`,
    {
      action,
      ...(snoozeMinutes !== null
        ? { snooze_minutes: snoozeMinutes }
        : {}),
    }
  );

  return response.data;
};
// ==========================================
// MILESTONE 3: MEDICATION STOCK MANAGEMENT
// ==========================================

// Configure initial stock for a medication
export const configureMedicationStock = async (
  medicationId,
  stockData
) => {
  const response = await api.put(
    `/medications/${medicationId}/stock`,
    stockData
  );

  return response.data;
};

// Get current medication stock
export const getMedicationStock = async (medicationId) => {
  const response = await api.get(
    `/medications/${medicationId}/stock`
  );

  return response.data;
};

// Add or remove medication stock
export const adjustMedicationStock = async (
  medicationId,
  adjustmentData
) => {
  const response = await api.post(
    `/medications/${medicationId}/stock/adjustments`,
    adjustmentData
  );

  return response.data;
};

// Get medication stock transaction history
export const getMedicationStockTransactions = async (
  medicationId
) => {
  const response = await api.get(
    `/medications/${medicationId}/stock/transactions`
  );

  return response.data;
};

// ==========================================
// MILESTONE 3: MEDICINE OCR
// ==========================================

// Extract medicine information from an image or PDF
export const extractMedicineInformation = async (file) => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api.post("/ocr/extract", formData, {
    headers: {
      "Content-Type": undefined,
    },
  });

  return response.data;
};

// ==========================================
// MILESTONE 3: LOW-STOCK NOTIFICATIONS
// ==========================================

// Configure low-stock alert threshold
export const updateMedicationLowStockThreshold = async (
  medicationId,
  threshold
) => {
  const response = await api.put(
    `/medications/${medicationId}/stock/threshold`,
    {
      low_stock_threshold: threshold,
    }
  );

  return response.data;
};

// ==========================================
// MILESTONE 3: REFILL PREDICTION
// ==========================================

// Get medication refill prediction
export const getMedicationRefillPrediction = async (medicationId) => {
  const response = await api.get(
    `/medications/${medicationId}/refill-prediction`
  );

  return response.data;
};

// Get medication adherence analytics
export const getMedicationAdherence = async (
  period = "monthly",
  targetDate = null
) => {
  const response = await api.get(
    "/medications/analytics/adherence",
    {
      params: {
        period,
        ...(targetDate ? { target_date: targetDate } : {}),
      },
    }
  );

  return response.data;
};

// ==========================================
// CAREGIVER: PATIENT MONITORING
// ==========================================

// Get assigned patient's medication schedules
export const getAssignedPatientSchedules = async (patientId) => {
  const response = await api.get(
    `/medications/patient/${patientId}/schedules`
  );
  return response.data;
};

// Get assigned patient's dose history
export const getAssignedPatientDoses = async (
  patientId,
  targetDate = null,
  period = null
) => {
  const response = await api.get(
    `/medications/patient/${patientId}/doses`,
    {
      params: {
        ...(targetDate ? { target_date: targetDate } : {}),
        ...(period ? { period } : {}),
      },
    }
  );
  return response.data;
};

// Get assigned patient's adherence analytics
export const getAssignedPatientAdherence = async (
  patientId,
  period = "monthly",
  targetDate = null
) => {
  const response = await api.get(
    `/medications/patient/${patientId}/analytics/adherence`,
    {
      params: {
        period,
        ...(targetDate ? { target_date: targetDate } : {}),
      },
    }
  );
  return response.data;
};

// Get assigned patient's medication stock
export const getAssignedPatientStock = async (patientId) => {
  const response = await api.get(
    `/medications/patient/${patientId}/stock`
  );
  return response.data;
};