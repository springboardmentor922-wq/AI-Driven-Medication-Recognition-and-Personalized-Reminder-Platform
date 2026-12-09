// PillSync API Client Service
// Follows Sections 7.3 and 8.3 of PillSync MVP Requirements
// Connected directly to the backend database & services (No static mock data)
import axios from "axios";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000/api";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Attach JWT token from localStorage if present
apiClient.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("pillsync_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Format and expose clean error messages from backend responses
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const backendMessage =
      error.response?.data?.error ||
      error.response?.data?.message ||
      (error.response?.status === 403
        ? "Access forbidden: you do not have permission for this action."
        : error.response?.status === 401
        ? "Session expired or unauthenticated. Please sign in."
        : error.message || "Network request failed. Is the backend service running?");
    const formattedError = new Error(backendMessage);
    formattedError.status = error.response?.status;
    formattedError.response = error.response;
    return Promise.reject(formattedError);
  }
);

const dispatchAuthChange = (user = null) => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("pillsync-auth-change", { detail: { user } }));
  }
};

export const api = {
  // ----------------------------------------------------
  // Authentication & Profile (Section 3.1 & 8.3)
  // ----------------------------------------------------
  auth: {
    login: async (credentials) => {
      const res = await apiClient.post("/auth/login", credentials);
      if (res.data?.token && typeof window !== "undefined") {
        localStorage.setItem("pillsync_token", res.data.token);
        localStorage.setItem("pillsync_user", JSON.stringify(res.data.user));
        dispatchAuthChange(res.data.user);
      }
      return res.data;
    },

    register: async (userData) => {
      const res = await apiClient.post("/auth/register", userData);
      if (res.data?.token && typeof window !== "undefined") {
        localStorage.setItem("pillsync_token", res.data.token);
        localStorage.setItem("pillsync_user", JSON.stringify(res.data.user));
        dispatchAuthChange(res.data.user);
      }
      return res.data;
    },

    logout: async () => {
      if (typeof window !== "undefined") {
        localStorage.removeItem("pillsync_token");
        localStorage.removeItem("pillsync_user");
        dispatchAuthChange(null);
      }
      try {
        await apiClient.post("/auth/logout");
      } catch (e) {
        // Continue clearing client storage regardless
      }
      return { success: true };
    },

    getMe: async () => {
      const res = await apiClient.get("/auth/me");
      if (res.data && typeof window !== "undefined") {
        localStorage.setItem("pillsync_user", JSON.stringify(res.data));
      }
      return res.data;
    },

    updateProfile: async (profileData) => {
      const res = await apiClient.patch("/patients/me", profileData);
      if (res.data && typeof window !== "undefined") {
        localStorage.setItem("pillsync_user", JSON.stringify(res.data));
      }
      return res.data;
    },
  },

  // ----------------------------------------------------
  // Medicines Management (Section 3.3 & 8.3)
  // ----------------------------------------------------
  medicines: {
    getAll: async () => {
      const res = await apiClient.get("/medicines");
      return Array.isArray(res.data) ? res.data : [];
    },

    getById: async (id) => {
      const res = await apiClient.get(`/medicines/${id}`);
      return res.data;
    },

    create: async (medicineData) => {
      const res = await apiClient.post("/medicines", medicineData);
      return res.data;
    },

    update: async (id, updateData) => {
      const res = await apiClient.patch(`/medicines/${id}`, updateData);
      return res.data;
    },

    archive: async (id) => {
      const res = await apiClient.delete(`/medicines/${id}`);
      return res.data;
    },

    updateStock: async (id, stock) => {
      const res = await apiClient.patch(`/medicines/${id}/stock`, {
        currentStock: Number(stock),
      });
      return res.data;
    },

    getRefillEstimate: async (id) => {
      const res = await apiClient.get(`/medicines/${id}/refill-estimate`);
      return res.data;
    },
  },

  // ----------------------------------------------------
  // Prescription OCR & Confirmation (Section 3.4 & 8.3)
  // ----------------------------------------------------
  prescriptions: {
    upload: async (fileOrFormData) => {
      const config = {
        timeout: 90000,
        ...(typeof FormData !== "undefined" && fileOrFormData instanceof FormData
          ? { headers: { "Content-Type": "multipart/form-data" } }
          : {}),
      };
      const res = await apiClient.post("/prescriptions/upload", fileOrFormData, config);
      return res.data;
    },

    getAll: async () => {
      const res = await apiClient.get("/prescriptions");
      return Array.isArray(res.data) ? res.data : [];
    },

    getById: async (id) => {
      const res = await apiClient.get(`/prescriptions/${id}`);
      return res.data;
    },

    process: async (id) => {
      const res = await apiClient.post(`/prescriptions/${id}/process`, {}, { timeout: 90000 });
      return res.data;
    },

    confirm: async (id, confirmedDetails) => {
      const res = await apiClient.post(`/prescriptions/${id}/confirm`, confirmedDetails);
      return res.data;
    },

    delete: async (id) => {
      const res = await apiClient.delete(`/prescriptions/${id}`);
      return res.data;
    },
  },

  // ----------------------------------------------------
  // Schedules & Doses (Section 3.5 & 8.3)
  // ----------------------------------------------------
  schedules: {
    getAll: async () => {
      const res = await apiClient.get("/schedules");
      return Array.isArray(res.data) ? res.data : [];
    },

    create: async (scheduleData) => {
      const res = await apiClient.post("/schedules", scheduleData);
      return res.data;
    },

    update: async (id, updateData) => {
      const res = await apiClient.patch(`/schedules/${id}`, updateData);
      return res.data;
    },

    getToday: async () => {
      const res = await apiClient.get("/schedules/today");
      return Array.isArray(res.data) ? res.data : [];
    },

    recordTaken: async (doseId, notes) => {
      const res = await apiClient.post(`/doses/${doseId}/taken`, { notes });
      return res.data;
    },

    recordMissed: async (doseId, notes) => {
      const res = await apiClient.post(`/doses/${doseId}/missed`, { notes });
      return res.data;
    },

    snooze: async (doseId, minutes = 15) => {
      const res = await apiClient.post(`/doses/${doseId}/snooze`, { minutes });
      return res.data;
    },

    getHistory: async () => {
      const res = await apiClient.get("/doses/history");
      return Array.isArray(res.data) ? res.data : [];
    },
  },

  // ----------------------------------------------------
  // Refills & Inventory (Section 3.7 & 8.3)
  // ----------------------------------------------------
  refills: {
    getAll: async () => {
      const res = await apiClient.get("/refills");
      return Array.isArray(res.data) ? res.data : [];
    },
  },

  // ----------------------------------------------------
  // Caregiver Access & Oversight (Section 3.8 & 8.3)
  // ----------------------------------------------------
  caregiver: {
    getInvitations: async () => {
      const res = await apiClient.get("/caregiver/invitations");
      return Array.isArray(res.data) ? res.data : [];
    },

    invite: async (email, name) => {
      const res = await apiClient.post("/caregiver/invitations", { email, name });
      return res.data;
    },

    accept: async (id) => {
      const res = await apiClient.post(`/caregiver/invitations/${id}/accept`);
      return res.data;
    },

    revoke: async (id) => {
      const res = await apiClient.post(`/caregiver/invitations/${id}/revoke`);
      return res.data;
    },

    getPatients: async () => {
      const res = await apiClient.get("/caregiver/patients");
      return Array.isArray(res.data) ? res.data : [];
    },

    getPatientMedications: async (patientId) => {
      const res = await apiClient.get(`/caregiver/patients/${patientId}/medications`);
      return Array.isArray(res.data) ? res.data : [];
    },

    getPatientAdherence: async (patientId, daysWindow = 7) => {
      const res = await apiClient.get(`/caregiver/patients/${patientId}/adherence?daysWindow=${daysWindow}`);
      return res.data;
    },
  },

  // ----------------------------------------------------
  // Admin Operations (Section 3.9 & 8.3)
  // ----------------------------------------------------
  admin: {
    getOverview: async () => {
      const res = await apiClient.get("/admin/overview");
      return res.data;
    },

    getUsers: async () => {
      const res = await apiClient.get("/admin/users");
      return Array.isArray(res.data) ? res.data : [];
    },

    getUserById: async (id) => {
      const res = await apiClient.get(`/admin/users/${id}`);
      return res.data;
    },

    updateUserStatus: async (userId, newStatus) => {
      const res = await apiClient.patch(`/admin/users/${userId}/status`, {
        status: newStatus,
      });
      return res.data;
    },

    getAssignments: async () => {
      const res = await apiClient.get("/admin/assignments");
      return Array.isArray(res.data) ? res.data : [];
    },

    createAssignment: async (assignmentData) => {
      const res = await apiClient.post("/admin/assignments", assignmentData);
      return res.data;
    },

    updateAssignment: async (id, updateData) => {
      const res = await apiClient.patch(`/admin/assignments/${id}`, updateData);
      return res.data;
    },

    getActivity: async () => {
      const res = await apiClient.get("/admin/activity");
      return Array.isArray(res.data) ? res.data : [];
    },

    getAnalytics: async () => {
      const res = await apiClient.get("/admin/analytics");
      return res.data;
    },

    getSettings: async () => {
      const res = await apiClient.get("/admin/settings");
      return res.data;
    },

    updateSettings: async (newSettings) => {
      const res = await apiClient.patch("/admin/settings", newSettings);
      return res.data;
    },
  },
};

export default api;
