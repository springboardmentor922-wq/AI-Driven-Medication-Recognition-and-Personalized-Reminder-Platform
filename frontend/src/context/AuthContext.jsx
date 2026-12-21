import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUserAndProfiles = useCallback(async () => {
    const token = localStorage.getItem("pillsync_access_token");
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const [meRes, profRes] = await Promise.all([api.get("/auth/me"), api.get("/profiles")]);
      setUser(meRes.data);
      setProfiles(profRes.data);
      if (profRes.data.length > 0) {
        setActiveProfileId((prev) =>
          prev && profRes.data.some((p) => p.id === prev) ? prev : profRes.data[0].id
        );
      } else {
        setActiveProfileId(null);
      }
    } catch {
      localStorage.removeItem("pillsync_access_token");
      localStorage.removeItem("pillsync_refresh_token");
      setUser(null);
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUserAndProfiles();
  }, [loadUserAndProfiles]);

  const saveTokens = (data) => {
    localStorage.setItem("pillsync_access_token", data.access_token);
    localStorage.setItem("pillsync_refresh_token", data.refresh_token);
    if (
      typeof window !== "undefined" &&
      (window.location.pathname.startsWith("/login") ||
        window.location.pathname.startsWith("/auth/google/callback"))
    ) {
      window.history.replaceState({}, "", "/");
    }
    setUser(data.user);
  };

  const login = async (email, password, expectedRole = null) => {
    const res = await api.post("/auth/login", { email, password });
    const actualRole = res.data?.user?.role;
    if (expectedRole && actualRole !== expectedRole) {
      const err = new Error(
        `Access denied for this portal. This account has the "${actualRole}" role; please sign in using the ${actualRole} login page.`
      );
      err.isRoleMismatch = true;
      throw err;
    }
    saveTokens(res.data);
    await loadUserAndProfiles();
    return res.data;
  };

  const register = async (payload) => {
    const res = await api.post("/auth/register", payload);
    saveTokens(res.data);
    await loadUserAndProfiles();
    return res.data;
  };

  const oauthLogin = async (payload) => {
    const res = await api.post("/auth/oauth", payload);
    saveTokens(res.data);
    await loadUserAndProfiles();
    return res.data;
  };

  const startGoogleLogin = async (portalRole) => {
    const redirectUri = `${window.location.origin}/auth/google/callback`;
    const res = await api.get("/auth/google/login", {
      params: { portal_role: portalRole, redirect_uri: redirectUri },
    });
    window.location.assign(res.data.auth_url);
  };

  const completeGoogleCallback = async (code, state) => {
    const res = await api.post("/auth/google/callback", { code, state });
    saveTokens(res.data);
    await loadUserAndProfiles();
    return res.data;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // ignore network error during logout
    }
    localStorage.removeItem("pillsync_access_token");
    localStorage.removeItem("pillsync_refresh_token");
    setUser(null);
    setProfiles([]);
    setActiveProfileId(null);
  };

  const refreshProfiles = async () => {
    const profRes = await api.get("/profiles");
    setProfiles(profRes.data);
    if (profRes.data.length > 0 && !profRes.data.some((p) => p.id === activeProfileId)) {
      setActiveProfileId(profRes.data[0].id);
    }
    return profRes.data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profiles,
        activeProfileId,
        setActiveProfileId,
        loading,
        login,
        register,
        oauthLogin,
        startGoogleLogin,
        completeGoogleCallback,
        logout,
        refreshUser: loadUserAndProfiles,
        refreshProfiles,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
