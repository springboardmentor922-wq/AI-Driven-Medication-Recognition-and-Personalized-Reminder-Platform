import { apiRequest } from "./api";

export const patientService = {
  getDashboard: () => apiRequest("/patient/dashboard/"),

  getProfile: () => apiRequest("/patient/profile/"),
  updateProfile: (data) => apiRequest("/patient/profile/", { method: "PUT", body: data }),

  getConditions: () => apiRequest("/patient/conditions/"),
  addCondition: (data) => apiRequest("/patient/conditions/", { method: "POST", body: data }),
  deleteCondition: (id) => apiRequest(`/patient/conditions/${id}/`, { method: "DELETE" }),

  getMedicines: (status = "") =>
    apiRequest(`/medicines/${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  createMedicine: (data) => apiRequest("/medicines/", { method: "POST", body: data }),
  updateMedicine: (id, data) => apiRequest(`/medicines/${id}/`, { method: "PUT", body: data }),
  discontinueMedicine: (id) => apiRequest(`/medicines/${id}/`, { method: "DELETE" }),
  getMedicineSchedules: (id) => apiRequest(`/medicines/${id}/schedules/`),

  getSchedules: (medicineId = "") =>
    apiRequest(`/schedules/${medicineId ? `?medicine_id=${medicineId}` : ""}`),
  createSchedule: (data) => apiRequest("/schedules/", { method: "POST", body: data }),
  updateSchedule: (id, data) => apiRequest(`/schedules/${id}/`, { method: "PATCH", body: data }),
  deleteSchedule: (id) => apiRequest(`/schedules/${id}/`, { method: "DELETE" }),

  getDosesForDate: (dateStr = "", status = "") => {
    const params = new URLSearchParams();
    if (dateStr) params.set("date", dateStr);
    if (status) params.set("status", status);
    const qs = params.toString();
    return apiRequest(`/doses/${qs ? `?${qs}` : ""}`);
  },
  markDoseTaken: (doseId) => apiRequest(`/doses/${doseId}/taken/`, { method: "POST", body: {} }),

  getDoseHistory: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    const qs = params.toString();
    return apiRequest(`/dose-history/${qs ? `?${qs}` : ""}`);
  },

  getStock: () => apiRequest("/stock/"),
  updateStock: (id, data) => apiRequest(`/stock/${id}/`, { method: "PATCH", body: data }),

  getAdherence: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => Boolean(v))
    ).toString();
    return apiRequest(`/adherence/${qs ? `?${qs}` : ""}`);
  },

  getPrescriptions: () => apiRequest("/prescriptions/"),
  uploadPrescription: (formData) =>
    apiRequest("/prescriptions/upload/", { method: "POST", body: formData, isMultipart: true }),
  getPrescriptionDetail: (id) => apiRequest(`/prescriptions/${id}/`),
  fetchPrescriptionBlob: (id) =>
    apiRequest(`/prescriptions/${id}/file/`, { responseType: "blob" }),
  confirmPrescription: (id, items) =>
    apiRequest(`/prescriptions/${id}/confirm/`, { method: "POST", body: { items } }),

  getNotifications: () => apiRequest("/notifications/"),
  markNotificationRead: (id) =>
    apiRequest(`/notifications/${id}/read/`, { method: "PATCH", body: {} }),
  markAllNotificationsRead: () =>
    apiRequest("/notifications/read-all/", { method: "POST", body: {} }),
};
