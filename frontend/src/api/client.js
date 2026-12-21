
import axios from "axios";

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    "http://127.0.0.1:8000/api",
});

// Prevent multiple simultaneous refresh requests.
let refreshPromise = null;


// =====================================================
// GLOBAL SUCCESS NOTIFICATION
// =====================================================

function getSuccessMessage(response) {
  const data = response?.data;

  // Prefer a meaningful message returned by the backend.
  if (typeof data?.message === "string" && data.message.trim()) {
    return data.message;
  }

  const method = response?.config?.method?.toLowerCase();

  switch (method) {
    case "post":
      return "Submitted successfully!";
    case "put":
    case "patch":
      return "Changes saved successfully!";
    case "delete":
      return "Deleted successfully!";
    default:
      return "Operation completed successfully!";
  }
}

function notifySuccessfulTransaction(response) {
  const config = response?.config;
  if (!config) return;

  const method = config.method?.toLowerCase();

  // GET requests must never produce success popups.
  if (!["post", "put", "patch", "delete"].includes(method)) {
    return;
  }

  // Allow individual requests to opt out when necessary.
  if (config.skipSuccessToast) return;

  const requestUrl = config.url || "";

  // Authentication requests are not ordinary transactions.
  if (
    requestUrl.includes("/auth/token/") ||
    requestUrl.includes("/auth/token/refresh/") ||
    requestUrl.includes("/auth/register/") ||
    requestUrl.includes("/auth/google/")
  ) {
    return;
  }

  // Dispatch an event for the global Toast Provider.
  window.dispatchEvent(
    new CustomEvent("pillsync:success", {
      detail: {
        message: getSuccessMessage(response),
        type: "success",
      },
    })
  );
}


// =====================================================
// 1. REQUEST INTERCEPTOR
// Automatically attaches the access token.
// =====================================================

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("pillsync_access");

    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);


// =====================================================
// 2. RESPONSE INTERCEPTOR
// Handles success notifications and token refresh.
// =====================================================

api.interceptors.response.use(
  (response) => {
    notifySuccessfulTransaction(response);
    return response;
  },

  async (error) => {
    const originalRequest = error.config;

    // Only handle unauthorized responses.
    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry
    ) {
      return Promise.reject(error);
    }

    // Do not refresh login, registration, or refresh requests.
    const requestUrl = originalRequest.url || "";

    if (
      requestUrl.includes("/auth/token/") ||
      requestUrl.includes("/auth/register/")
    ) {
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem("pillsync_refresh");

    // No refresh token available.
    if (!refreshToken) {
      logout();

      window.dispatchEvent(
        new Event("pillsync:session-expired")
      );

      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      // Share one refresh request between simultaneous API failures.
      if (!refreshPromise) {
        const baseURL = api.defaults.baseURL.replace(/\/+$/, "");

        refreshPromise = axios
          .post(`${baseURL}/auth/token/refresh/`, {
            refresh: refreshToken,
          })
          .then(({ data }) => {
            localStorage.setItem(
              "pillsync_access",
              data.access
            );

            if (data.refresh) {
              localStorage.setItem(
                "pillsync_refresh",
                data.refresh
              );
            }

            return data.access;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newAccessToken = await refreshPromise;

      originalRequest.headers =
        originalRequest.headers || {};

      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      // The successful retry triggers the success notification once.
      return api(originalRequest);

    } catch (refreshError) {
      logout();

      window.dispatchEvent(
        new Event("pillsync:session-expired")
      );

      return Promise.reject(refreshError);
    }
  }
);


// =====================================================
// 3. LOGIN
// =====================================================

export async function login(email, password) {
  const { data } = await api.post("/auth/token/", {
    email,
    password,
  });

  localStorage.setItem("pillsync_access", data.access);
  localStorage.setItem("pillsync_refresh", data.refresh);
  localStorage.setItem(
    "pillsync_user",
    JSON.stringify(data.user)
  );

  return data;
}


// =====================================================
// GOOGLE SIGN-IN
// =====================================================

export async function googleLogin(credential) {
  const { data } = await api.post("/auth/google/", {
    credential,
  });

  localStorage.setItem("pillsync_access", data.access);
  localStorage.setItem("pillsync_refresh", data.refresh);
  localStorage.setItem(
    "pillsync_user",
    JSON.stringify(data.user)
  );

  return data;
}


// =====================================================
// 4. REGISTER
// =====================================================

export async function register(payload) {
  const { data } = await api.post(
    "/auth/register/",
    payload
  );

  return data;
}


// =====================================================
// 5. LOGOUT
// =====================================================

export function logout() {
  localStorage.removeItem("pillsync_access");
  localStorage.removeItem("pillsync_refresh");
  localStorage.removeItem("pillsync_user");
}


export default api;
