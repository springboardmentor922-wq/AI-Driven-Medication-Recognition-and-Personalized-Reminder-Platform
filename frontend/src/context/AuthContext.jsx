import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api from "../services/api.js";
import { unregisterFirebaseDevice } from "../services/firebaseMessaging.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("pillsync_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
      return data;
    } catch {
      localStorage.removeItem("pillsync_token");
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const clearSession = () => setUser(null);
    window.addEventListener("pillsync:unauthorized", clearSession);
    return () => window.removeEventListener("pillsync:unauthorized", clearSession);
  }, []);

  const login = async (credentials) => {
    const { data } = await api.post("/auth/login", credentials);
    const token = data.access_token || data.accessToken;
    if (!token) throw new Error("The API did not return an access token.");
    localStorage.setItem("pillsync_token", token);
    const account = data.user || (await api.get("/auth/me")).data;
    setUser(account);
    return account;
  };

  const loginAsRole = async (role) => {
    const { data } = await api.post(`/auth/showcase-login?role=${role}`);
    const token = data.access_token || data.accessToken;
    if (!token) throw new Error("The API did not return an access token.");
    localStorage.setItem("pillsync_token", token);
    const account = data.user || (await api.get("/auth/me")).data;
    setUser(account);
    return account;
  };

  const logout = async () => {
    try {
      try {
        await unregisterFirebaseDevice();
      } catch (pushError) {
        console.error("Could not unregister this device from Firebase notifications.", pushError);
      }
      if (localStorage.getItem("pillsync_token")) await api.post("/auth/logout");
    } finally {
      localStorage.removeItem("pillsync_token");
      setUser(null);
    }
  };

  const value = useMemo(() => ({ user, loading, login, loginAsRole, logout, refreshUser }), [user, loading, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}