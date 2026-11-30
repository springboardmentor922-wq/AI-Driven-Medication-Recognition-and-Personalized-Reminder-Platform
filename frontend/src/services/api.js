const API_BASE = import.meta.env.VITE_API_URL || "/api";

const STORAGE_KEYS = {
  ACCESS: "pillsync_access_token",
  REFRESH: "pillsync_refresh_token",
  USER: "pillsync_user",
};

export function getStoredTokens() {
  return {
    access: localStorage.getItem(STORAGE_KEYS.ACCESS),
    refresh: localStorage.getItem(STORAGE_KEYS.REFRESH),
  };
}

export function setStoredSession(user, tokens) {
  if (tokens?.access) localStorage.setItem(STORAGE_KEYS.ACCESS, tokens.access);
  if (tokens?.refresh) localStorage.setItem(STORAGE_KEYS.REFRESH, tokens.refresh);
  if (user) localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
}

export function clearStoredSession() {
  localStorage.removeItem(STORAGE_KEYS.ACCESS);
  localStorage.removeItem(STORAGE_KEYS.REFRESH);
  localStorage.removeItem(STORAGE_KEYS.USER);
}

export function getStoredUser() {
  const raw = localStorage.getItem(STORAGE_KEYS.USER);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

let refreshPromise = null;

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  const { refresh } = getStoredTokens();
  if (!refresh) return null;

  refreshPromise = fetch(`${API_BASE}/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  })
    .then(async (res) => {
      if (!res.ok) {
        clearStoredSession();
        return null;
      }
      const data = await res.json();
      setStoredSession(null, { access: data.access, refresh: data.refresh || refresh });
      return data.access;
    })
    .catch(() => {
      clearStoredSession();
      return null;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

export function extractErrorMessage(data, fallback = "Request failed") {
  if (!data) return fallback;
  if (typeof data === "string") return data;
  if (data.detail) {
    return Array.isArray(data.detail) ? data.detail[0] : String(data.detail);
  }
  const firstKey = Object.keys(data)[0];
  if (firstKey) {
    const val = data[firstKey];
    if (Array.isArray(val)) return `${firstKey}: ${val[0]}`;
    if (typeof val === "string") return `${firstKey}: ${val}`;
  }
  return fallback;
}

export async function apiRequest(path, options = {}) {
  const { method = "GET", body, isMultipart = false, auth = true, responseType = "json" } = options;
  const headers = {};
  if (!isMultipart) {
    headers["Content-Type"] = "application/json";
  }

  let { access } = getStoredTokens();
  if (auth && access) {
    headers["Authorization"] = `Bearer ${access}`;
  }

  const doFetch = (hdrs) =>
    fetch(`${API_BASE}${path}`, {
      method,
      headers: hdrs,
      body: body ? (isMultipart ? body : JSON.stringify(body)) : undefined,
    });

  let res = await doFetch(headers);

  if (res.status === 401 && auth) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      headers["Authorization"] = `Bearer ${newAccess}`;
      res = await doFetch(headers);
    }
  }

  if (!res.ok) {
    let errData = null;
    try {
      errData = await res.json();
    } catch {
      errData = { detail: res.statusText };
    }
    const err = new Error(extractErrorMessage(errData, `HTTP ${res.status}`));
    err.status = res.status;
    err.data = errData;
    throw err;
  }

  if (responseType === "blob") {
    return res.blob();
  }
  if (res.status === 204) return null;
  return res.json();
}
