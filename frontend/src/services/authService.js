import { apiRequest, clearStoredSession, getStoredTokens, setStoredSession } from "./api";

export const authService = {
  async login(payload) {
    const data = await apiRequest("/auth/login/", {
      method: "POST",
      body: payload,
      auth: false,
    });
    setStoredSession(data.user, data.tokens);
    return data;
  },

  async register(payload) {
    const data = await apiRequest("/auth/register/", {
      method: "POST",
      body: payload,
      auth: false,
    });
    setStoredSession(data.user, data.tokens);
    return data;
  },

  async logout() {
    const { refresh } = getStoredTokens();
    try {
      await apiRequest("/auth/logout/", {
        method: "POST",
        body: { refresh },
      });
    } catch {
      // Clear local session regardless of server response
    } finally {
      clearStoredSession();
    }
  },

  async getMe() {
    return apiRequest("/auth/me/");
  },
};
