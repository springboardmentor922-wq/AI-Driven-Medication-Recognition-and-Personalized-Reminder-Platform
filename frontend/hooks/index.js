"use client";
import { useState, useEffect, useCallback } from "react";
import api from "@/services/api";

function getCachedUser() {
  if (typeof window === "undefined") return null;
  try {
    const token = localStorage.getItem("pillsync_token");
    const rawUser = localStorage.getItem("pillsync_user");
    if (token && rawUser) {
      return JSON.parse(rawUser);
    }
  } catch {
    // Ignore malformed cached user
  }
  return null;
}

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    if (typeof window === "undefined") {
      setLoading(false);
      return;
    }

    const token = localStorage.getItem("pillsync_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    // Immediately hydrate from cached user so route transitions never flash logged-out
    const cached = getCachedUser();
    if (cached) {
      setUser((prev) => prev || cached);
    }

    try {
      // Fetch authenticated user profile directly from database
      const currentUser = await api.auth.getMe();
      setUser(currentUser);
    } catch (err) {
      console.warn("[Auth] Session check failed:", err.message);
      if (err?.status === 401 || err?.status === 403) {
        localStorage.removeItem("pillsync_token");
        localStorage.removeItem("pillsync_user");
        setUser(null);
        window.dispatchEvent(new CustomEvent("pillsync-auth-change", { detail: { user: null } }));
      } else if (cached) {
        setUser(cached);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();

    if (typeof window === "undefined") return;

    const handleAuthChange = (event) => {
      if (event?.detail && "user" in event.detail) {
        setUser(event.detail.user);
        setLoading(false);
      } else {
        loadUser();
      }
    };

    const handleStorageChange = (event) => {
      if (
        event.key === null ||
        event.key === "pillsync_token" ||
        event.key === "pillsync_user"
      ) {
        loadUser();
      }
    };

    window.addEventListener("pillsync-auth-change", handleAuthChange);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("pillsync-auth-change", handleAuthChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [loadUser]);

  const login = async (credentials) => {
    const res = await api.auth.login(credentials);
    setUser(res.user);
    return res;
  };

  const register = async (userData) => {
    const res = await api.auth.register(userData);
    setUser(res.user);
    return res;
  };

  const logout = async () => {
    setUser(null);
    setLoading(false);
    await api.auth.logout();
  };

  return {
    user,
    loading,
    role: user?.role || "guest",
    isAuthenticated: !!user,
    login,
    register,
    logout,
    refreshUser: loadUser,
  };
}

export function useMedications() {
  const [medications, setMedications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchMedications = useCallback(async () => {
    try {
      const data = await api.medicines.getAll();
      setMedications(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("[Medications] Fetch error:", err.message);
      setMedications([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMedications();
  }, [fetchMedications]);

  const addMedication = async (medData) => {
    const res = await api.medicines.create(medData);
    await fetchMedications();
    return res;
  };

  const updateMedication = async (id, medData) => {
    const res = await api.medicines.update(id, medData);
    await fetchMedications();
    return res;
  };

  const archiveMedication = async (id) => {
    const res = await api.medicines.archive(id);
    await fetchMedications();
    return res;
  };

  const updateStock = async (id, stock) => {
    const res = await api.medicines.updateStock(id, stock);
    await fetchMedications();
    return res;
  };

  return {
    medications,
    loading,
    refresh: fetchMedications,
    addMedication,
    updateMedication,
    archiveMedication,
    updateStock,
  };
}

export function useSchedule() {
  const [todayDoses, setTodayDoses] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchScheduleData = useCallback(async () => {
    try {
      const [today, hist] = await Promise.all([
        api.schedules.getToday(),
        api.schedules.getHistory(),
      ]);
      setTodayDoses(Array.isArray(today) ? today : []);
      setHistory(Array.isArray(hist) ? hist : []);
    } catch (err) {
      console.error("[Schedule] Fetch error:", err.message);
      setTodayDoses([]);
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchScheduleData();

    if (typeof window === "undefined") return;
    const handleScheduleChange = () => {
      fetchScheduleData();
    };
    window.addEventListener("pillsync-schedule-change", handleScheduleChange);
    return () => window.removeEventListener("pillsync-schedule-change", handleScheduleChange);
  }, [fetchScheduleData]);

  const notifyScheduleChange = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("pillsync-schedule-change"));
    }
  };

  const markTaken = async (doseId, notes) => {
    await api.schedules.recordTaken(doseId, notes);
    await fetchScheduleData();
    notifyScheduleChange();
  };

  const markMissed = async (doseId, notes) => {
    await api.schedules.recordMissed(doseId, notes);
    await fetchScheduleData();
    notifyScheduleChange();
  };

  const snooze = async (doseId, minutes) => {
    await api.schedules.snooze(doseId, minutes);
    await fetchScheduleData();
    notifyScheduleChange();
  };

  return {
    todayDoses,
    history,
    loading,
    refresh: fetchScheduleData,
    markTaken,
    markMissed,
    snooze,
  };
}

export function useRefills() {
  const [refills, setRefills] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchRefills = useCallback(async () => {
    try {
      const data = await api.refills.getAll();
      setRefills(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("[Refills] Fetch error:", err.message);
      setRefills([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRefills();
  }, [fetchRefills]);

  const lowStockCount = refills.filter((r) => r.isLowStock).length;
  const criticalCount = refills.filter((r) => r.isCritical).length;

  return {
    refills,
    lowStockCount,
    criticalCount,
    loading,
    refresh: fetchRefills,
  };
}

export function usePrescriptions() {
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchRx = useCallback(async () => {
    try {
      const data = await api.prescriptions.getAll();
      setPrescriptions(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("[Prescriptions] Fetch error:", err.message);
      setPrescriptions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRx();
  }, [fetchRx]);

  const uploadPrescription = async (fileData) => {
    const res = await api.prescriptions.upload(fileData);
    await fetchRx();
    return res;
  };

  const confirmPrescription = async (id, details) => {
    const res = await api.prescriptions.confirm(id, details);
    await fetchRx();
    return res;
  };

  const deletePrescription = async (id) => {
    try {
      const res = await api.prescriptions.delete(id);
      setPrescriptions((prev) => prev.filter((p) => p.id !== id && p._id !== id));
      return res;
    } catch (err) {
      // If 404 (already deleted or removed from database), purge immediately from UI state
      if (err?.response?.status === 404) {
        setPrescriptions((prev) => prev.filter((p) => p.id !== id && p._id !== id));
        return { success: true, message: "Record removed." };
      }
      throw err;
    }
  };

  return {
    prescriptions,
    loading,
    refresh: fetchRx,
    uploadPrescription,
    confirmPrescription,
    deletePrescription,
  };
}

export function useCaregiver() {
  const [assignments, setAssignments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [invsRes, patsRes] = await Promise.allSettled([
        api.caregiver.getInvitations(),
        api.caregiver.getPatients(),
      ]);
      setAssignments(
        invsRes.status === "fulfilled" && Array.isArray(invsRes.value)
          ? invsRes.value
          : []
      );
      setPatients(
        patsRes.status === "fulfilled" && Array.isArray(patsRes.value)
          ? patsRes.value
          : []
      );
    } catch (err) {
      console.error("[Caregiver] Fetch error:", err.message);
      setAssignments([]);
      setPatients([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const inviteCaregiver = async (email, name) => {
    const res = await api.caregiver.invite(email, name);
    await fetchData();
    return res;
  };

  const acceptInvitation = async (id) => {
    const res = await api.caregiver.accept(id);
    await fetchData();
    return res;
  };

  const revokeAccess = async (id) => {
    const res = await api.caregiver.revoke(id);
    await fetchData();
    return res;
  };

  return {
    assignments,
    patients,
    loading,
    refresh: fetchData,
    inviteCaregiver,
    acceptInvitation,
    revokeAccess,
  };
}

export function useAdmin() {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [activity, setActivity] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchAdminData = useCallback(async () => {
    try {
      const [ov, us, as, ac, an, st] = await Promise.all([
        api.admin.getOverview(),
        api.admin.getUsers(),
        api.admin.getAssignments(),
        api.admin.getActivity(),
        api.admin.getAnalytics().catch(() => null),
        api.admin.getSettings(),
      ]);
      setOverview(ov);
      setUsers(Array.isArray(us) ? us : []);
      setAssignments(Array.isArray(as) ? as : []);
      setActivity(Array.isArray(ac) ? ac : []);
      setAnalytics(an);
      setSettings(st);
    } catch (err) {
      console.error("[Admin] Fetch error:", err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  const toggleUserStatus = async (userId, currentStatus) => {
    const newStatus = currentStatus === "active" ? "inactive" : "active";
    await api.admin.updateUserStatus(userId, newStatus);
    await fetchAdminData();
  };

  const updatePlatformSettings = async (newSettings) => {
    await api.admin.updateSettings(newSettings);
    await fetchAdminData();
  };

  const createAssignment = async (assignmentData) => {
    const res = await api.admin.createAssignment(assignmentData);
    await fetchAdminData();
    return res;
  };

  const updateAssignment = async (id, updateData) => {
    const res = await api.admin.updateAssignment(id, updateData);
    await fetchAdminData();
    return res;
  };

  return {
    overview,
    users,
    assignments,
    activity,
    analytics,
    settings,
    loading,
    refresh: fetchAdminData,
    toggleUserStatus,
    updatePlatformSettings,
    createAssignment,
    updateAssignment,
  };
}
