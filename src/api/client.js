import axios from "axios";

const TOKEN_KEY = "pillsync_jwt_token";

export const apiClient = axios.create({
  baseURL: "/api",
  timeout: 25000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export const api = {
  health: () => apiClient.get("/health").then((r) => r.data),
  login: (payload) => apiClient.post("/auth/login", payload).then((r) => r.data),
  register: (payload) => apiClient.post("/auth/register", payload).then((r) => r.data),
  me: () => apiClient.get("/auth/me").then((r) => r.data),

  getPatients: () => apiClient.get("/patients").then((r) => r.data),
  createPatient: (payload) => apiClient.post("/patients", payload).then((r) => r.data),

  getMedications: (params) => apiClient.get("/medications", { params }).then((r) => r.data),
  createMedication: (payload) => apiClient.post("/medications", payload).then((r) => r.data),
  updateMedication: (id, payload) => apiClient.put(`/medications/${id}`, payload).then((r) => r.data),
  refillMedication: (id, added_quantity) =>
    apiClient.post(`/medications/${id}/refill`, { added_quantity }).then((r) => r.data),
  deleteMedication: (id) => apiClient.delete(`/medications/${id}`).then((r) => r.data),

  getTodayDoses: (patient_id) =>
    apiClient.get("/doses/today", { params: { patient_id } }).then((r) => r.data),
  actOnDose: (dose_id, action) =>
    apiClient.post(`/doses/${dose_id}/action`, { action }).then((r) => r.data),

  extractOcr: (payload) => apiClient.post("/ocr/extract", payload).then((r) => r.data),

  getAnalytics: (patient_id) =>
    apiClient.get("/analytics", { params: { patient_id } }).then((r) => r.data),

  getNotifications: (patient_id) =>
    apiClient.get("/notifications", { params: { patient_id } }).then((r) => r.data),
  sendPing: (payload) => apiClient.post("/notifications/ping", payload).then((r) => r.data),
  markNotificationRead: (id) =>
    apiClient.patch(`/notifications/${id}/read`).then((r) => r.data),
  updateNotificationSettings: (payload) =>
    apiClient.put("/settings/notifications", payload).then((r) => r.data),

  getAdminOverview: () => apiClient.get("/admin/overview").then((r) => r.data),
  assignCaregiver: (patient_id, caregiver_id) =>
    apiClient.patch(`/admin/patients/${patient_id}/assign`, { caregiver_id }).then((r) => r.data),
};
