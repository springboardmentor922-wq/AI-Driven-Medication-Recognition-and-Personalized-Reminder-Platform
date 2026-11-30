import { apiRequest } from "./api";

export const caregiverService = {
  getDashboard: () => apiRequest("/caregiver/dashboard/"),

  getProfile: () => apiRequest("/caregiver/profile/"),
  updateProfile: (data) => apiRequest("/caregiver/profile/", { method: "PUT", body: data }),

  getAssignedPatients: () => apiRequest("/caregiver/patients/"),
  getPatientDetail: (patientId) => apiRequest(`/caregiver/patients/${patientId}/`),

  getSchedules: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v))
    ).toString();
    return apiRequest(`/caregiver/schedules/${qs ? `?${qs}` : ""}`);
  },

  sendReminder: (doseRecordId, message = "") =>
    apiRequest("/caregiver/reminders/", {
      method: "POST",
      body: { dose_record_id: doseRecordId, message },
    }),

  getStock: (patientId = "") =>
    apiRequest(`/caregiver/stock/${patientId ? `?patient_id=${patientId}` : ""}`),

  getAdherence: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v))
    ).toString();
    return apiRequest(`/caregiver/adherence/${qs ? `?${qs}` : ""}`);
  },
};

export const adminService = {
  getUsers: () => apiRequest("/admin/users/"),
  createUser: (data) => apiRequest("/admin/users/", { method: "POST", body: data }),
  toggleUserActive: (id, isActive) =>
    apiRequest(`/admin/users/${id}/`, { method: "PATCH", body: { is_active: isActive } }),
  getPatients: () => apiRequest("/admin/patients/"),
  getCaregivers: () => apiRequest("/admin/caregivers/"),
  getAssignments: () => apiRequest("/admin/assignments/"),
  createAssignment: (caregiverId, patientId) =>
    apiRequest("/admin/assignments/", {
      method: "POST",
      body: { caregiver: caregiverId, patient: patientId },
    }),
  updateAssignmentStatus: (id, status) =>
    apiRequest(`/admin/assignments/${id}/`, { method: "PATCH", body: { status } }),
  deleteAssignment: (id) =>
    apiRequest(`/admin/assignments/${id}/`, { method: "DELETE" }),
};
