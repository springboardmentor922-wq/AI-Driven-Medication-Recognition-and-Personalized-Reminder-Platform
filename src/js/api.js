const TOKEN_STORAGE_KEY = "pillsync_jwt_token";

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
}

async function request(method, path, body = null, params = null) {
  let url = `/api${path}`;
  if (params) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== "") {
        qs.set(k, String(v));
      }
    }
    const queryStr = qs.toString();
    if (queryStr) url += `?${queryStr}`;
  }

  /** @type {Record<string, string>} */
  const headers = {};
  const token = getStoredToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  /** @type {RequestInit} */
  const options = { method, headers };
  if (body !== null && method !== "GET" && method !== "HEAD") {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const resp = await fetch(url, options);
  let data = null;
  const contentType = resp.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await resp.json().catch(() => ({}));
  } else {
    const text = await resp.text().catch(() => "");
    data = { message: text };
  }

  if (!resp.ok) {
    const msg =
      (data && (data.error || data.message)) ||
      `Request failed with status ${resp.status}`;
    const err = new Error(msg);
    /** @type {any} */ (err).status = resp.status;
    throw err;
  }

  return data;
}

export const api = {
  getHealth: () => request("GET", "/health"),
  login: (email, password) => request("POST", "/auth/login", { email, password }),
  register: (payload) => request("POST", "/auth/register", payload),
  getMe: () => request("GET", "/auth/me"),

  getProfile: () => request("GET", "/profile"),
  updateProfile: (payload) => request("PUT", "/profile", payload),

  getPatients: () => request("GET", "/patients"),
  createPatient: (payload) => request("POST", "/patients", payload),

  getMedications: (patientId, filters = {}) =>
    request("GET", "/medications", null, {
      patient_id: patientId,
      condition: filters.condition,
      status: filters.status,
      q: filters.q,
    }),
  createMedication: (payload) => request("POST", "/medications", payload),
  updateMedication: (id, payload) => request("PUT", `/medications/${id}`, payload),
  refillMedication: (id, addedQuantity = 30) =>
    request("POST", `/medications/${id}/refill`, { added_quantity: addedQuantity }),
  deleteMedication: (id) => request("DELETE", `/medications/${id}`),

  getTodayDoses: (patientId) =>
    request("GET", "/doses/today", null, { patient_id: patientId }),
  getDoseHistory: (patientId, filters = {}) =>
    request("GET", "/doses/history", null, {
      patient_id: patientId,
      period: filters.period,
      date: filters.date,
      status: filters.status,
    }),
  actOnDose: (doseId, action) =>
    request("POST", `/doses/${doseId}/action`, { action }),
  checkDueReminders: (patientId = null) =>
    request("POST", "/reminders/check-due", { patient_id: patientId }),
  syncGoogleCalendar: (patientId = null) =>
    request("POST", "/calendar/sync", { patient_id: patientId }),

  extractPrescription: (payload) => request("POST", "/ocr/extract", payload),
  getAnalytics: (patientId) =>
    request("GET", "/analytics", null, { patient_id: patientId }),

  getNotifications: (patientId) =>
    request("GET", "/notifications", null, { patient_id: patientId }),
  sendReminderPing: (payload) => request("POST", "/notifications/ping", payload),
  sendEmergencyAlert: (payload) => request("POST", "/alerts/emergency", payload),
  markNotificationRead: (id) => request("PATCH", `/notifications/${id}/read`),
  updateNotificationSettings: (payload) =>
    request("PUT", "/settings/notifications", payload),

  getCaregiverOverview: () => request("GET", "/caregiver/overview"),
  getAdminOverview: () => request("GET", "/admin/overview"),
  getAuditLogs: (limit = 60) =>
    request("GET", "/admin/audit-logs", null, { limit }),
  assignCaregiver: (patientId, caregiverId) =>
    request("PATCH", `/admin/patients/${patientId}/assign`, {
      caregiver_id: caregiverId,
    }),
};
