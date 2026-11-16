import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Bell,
  CalendarCheck2,
  LogOut,
  Menu,
  Moon,
  Pill,
  Plus,
  ScanLine,
  ShieldCheck,
  Sun,
  UserPlus,
  X,
} from "lucide-react";
import { api, getAuthToken, setAuthToken } from "./api/client";
import AdminConsoleView from "./components/AdminConsoleView";
import AlertsCaregiverView from "./components/AlertsCaregiverView";
import AnalyticsView from "./components/AnalyticsView";
import AuthView from "./components/AuthView";
import DailyPillbox from "./components/DailyPillbox";
import MedicationsView from "./components/MedicationsView";
import OcrScannerView from "./components/OcrScannerView";

const NAV_ITEMS = [
  { key: "pillbox", label: "Daily Pillbox", icon: CalendarCheck2 },
  { key: "medications", label: "Medications", icon: Pill },
  { key: "ocr", label: "OCR Scanner", icon: ScanLine },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "alerts", label: "Alerts & Caregiver", icon: Bell },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState("pillbox");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [patients, setPatients] = useState([]);
  const [activePatientId, setActivePatientId] = useState(null);
  const [medications, setMedications] = useState([]);
  const [doses, setDoses] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [notificationSettings, setNotificationSettings] = useState(null);
  const [adminOverview, setAdminOverview] = useState(null);
  const [loadingData, setLoadingData] = useState(false);

  const [toast, setToast] = useState("");
  const [addProfileOpen, setAddProfileOpen] = useState(false);
  const [newProfile, setNewProfile] = useState({
    full_name: "",
    age: "",
    relationship_label: "Family Member",
    primary_condition: "",
    emergency_contact: "",
  });

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? "" : prev));
    }, 3200);
  }

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  // Verify stored JWT session on mount
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    api
      .me()
      .then((res) => {
        setUser(res.user);
        setNotificationSettings(res.notification_settings);
      })
      .catch(() => {
        setAuthToken(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, []);

  const loadWorkspaceData = useCallback(
    async (targetPatientId) => {
      if (!user) return;
      setLoadingData(true);
      try {
        const [medsRes, dosesRes, analyticsRes, notifsRes] = await Promise.all([
          api.getMedications({ patient_id: targetPatientId }),
          api.getTodayDoses(targetPatientId),
          api.getAnalytics(targetPatientId),
          api.getNotifications(targetPatientId),
        ]);
        setMedications(medsRes.medications || []);
        setDoses(dosesRes.doses || []);
        setAnalytics(analyticsRes);
        setNotifications(notifsRes.notifications || []);

        if (user.role === "admin") {
          const adminRes = await api.getAdminOverview();
          setAdminOverview(adminRes);
        }
      } catch (err) {
        console.error("Failed loading PillSync workspace:", err);
      } finally {
        setLoadingData(false);
      }
    },
    [user]
  );

  // Load accessible patient profiles whenever user logs in
  useEffect(() => {
    if (!user) return;
    api
      .getPatients()
      .then((res) => {
        const list = res.patients || [];
        setPatients(list);
        if (list.length > 0) {
          setActivePatientId((prev) =>
            prev && list.some((p) => p.id === prev) ? prev : list[0].id
          );
        }
      })
      .catch(console.error);

    api
      .me()
      .then((res) => setNotificationSettings(res.notification_settings))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (activePatientId) {
      loadWorkspaceData(activePatientId);
    } else {
      setMedications([]);
      setDoses([]);
      setAnalytics(null);
      setNotifications([]);
      if (user.role === "admin") {
        api
          .getAdminOverview()
          .then((adminRes) => setAdminOverview(adminRes))
          .catch(console.error);
      }
    }
  }, [user, activePatientId, loadWorkspaceData]);

  const activePatient = useMemo(
    () => patients.find((p) => p.id === activePatientId) || patients[0] || null,
    [patients, activePatientId]
  );

  const unreadAlertsCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  async function handleDoseAction(doseId, action) {
    await api.actOnDose(doseId, action);
    await loadWorkspaceData(activePatientId);
    const labelMap = {
      taken: "Dose marked taken and stock updated.",
      snoozed: "Reminder snoozed for 30 minutes.",
      missed: "Dose logged as missed.",
      pending: "Dose restored to pending.",
    };
    showToast(labelMap[action] || "Schedule updated.");
  }

  async function handleCreateMedication(payload) {
    await api.createMedication(payload);
    await loadWorkspaceData(activePatientId);
    showToast(`${payload.name} added to medication schedule.`);
  }

  async function handleUpdateMedication(id, payload) {
    await api.updateMedication(id, payload);
    await loadWorkspaceData(activePatientId);
    showToast("Medication schedule updated.");
  }

  async function handleRefillMedication(id, amount) {
    await api.refillMedication(id, amount);
    await loadWorkspaceData(activePatientId);
    showToast(`Added +${amount} units to medication inventory.`);
  }

  async function handleDeleteMedication(id) {
    await api.deleteMedication(id);
    await loadWorkspaceData(activePatientId);
    showToast("Medication removed from active schedule.");
  }

  async function handleMarkNotificationRead(id) {
    await api.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  }

  async function handleSendPing(payload) {
    await api.sendPing(payload);
    await loadWorkspaceData(activePatientId);
    showToast(`Reminder dispatched via ${payload.channel.toUpperCase()}.`);
  }

  async function handleUpdateSettings(payload) {
    await api.updateNotificationSettings(payload);
    setNotificationSettings(payload);
    showToast("Notification schedule preferences updated.");
  }

  async function handleAssignCaregiver(patientId, caregiverId) {
    await api.assignCaregiver(patientId, caregiverId);
    await loadWorkspaceData(activePatientId);
    const pRes = await api.getPatients();
    setPatients(pRes.patients || []);
    showToast("Caregiver assignment updated.");
  }

  async function handleCreateProfile(e) {
    e.preventDefault();
    const res = await api.createPatient({
      ...newProfile,
      age: newProfile.age ? Number(newProfile.age) : null,
    });
    const created = res.patient;
    setPatients((prev) => [...prev, created]);
    setActivePatientId(created.id);
    setAddProfileOpen(false);
    setNewProfile({
      full_name: "",
      age: "",
      relationship_label: "Family Member",
      primary_condition: "",
      emergency_contact: "",
    });
    showToast(`Profile created for ${created.full_name}.`);
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setPatients([]);
    setActivePatientId(null);
    setMedications([]);
    setDoses([]);
    setAnalytics(null);
    setAdminOverview(null);
    setActiveTab("pillbox");
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <p className="font-display text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading PillSync workspace...
        </p>
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthenticated={(u) => setUser(u)} />;
  }

  const navList =
    user.role === "admin"
      ? [...NAV_ITEMS, { key: "admin", label: "Admin Console", icon: ShieldCheck }]
      : NAV_ITEMS;

  const currentTabLabel =
    navList.find((item) => item.key === activeTab)?.label || "Daily Pillbox";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            PillSync
          </span>
          <span className="text-xs font-medium capitalize text-teal-700 dark:text-teal-400">
            {user.role}
          </span>
        </div>

        {/* Active Patient / Family Switcher */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Patient Profile
            </span>
            <button
              type="button"
              onClick={() => setAddProfileOpen(true)}
              aria-label="Add patient profile"
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
            >
              <UserPlus className="w-3 h-3" />
              Add
            </button>
          </div>
          <select
            value={activePatientId || ""}
            onChange={(e) => setActivePatientId(e.target.value ? Number(e.target.value) : null)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            {patients.length === 0 ? (
              <option value="">No patient profiles yet</option>
            ) : (
              patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.relationship_label})
                </option>
              ))
            )}
          </select>
          {activePatient?.primary_condition && (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {activePatient.primary_condition}
            </p>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navList.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.key === "alerts" && unreadAlertsCount > 0 && (
                  <span className="font-mono-tabular text-xs font-semibold text-amber-700 dark:text-amber-400">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom User Profile & Theme Controls */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {user.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Switch Account / Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full p-5 flex flex-col justify-between z-10">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  PillSync
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1.5 text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <select
                value={activePatientId || ""}
                onChange={(e) => setActivePatientId(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.relationship_label})
                  </option>
                ))}
              </select>

              <nav className="space-y-1">
                {navList.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.key);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        active
                          ? "bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{user.name}</span>
                <button
                  type="button"
                  onClick={() => setDarkMode(!darkMode)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header Bar (Breadcrumb + Primary CTA) */}
        <header className="h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">PillSync</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="text-slate-500 dark:text-slate-400 truncate max-w-[160px] sm:max-w-xs">
                {activeTab === "admin" || (activeTab === "alerts" && user.role !== "patient")
                  ? user.name
                  : activePatient
                  ? activePatient.full_name
                  : user.name}
              </span>
              <span className="text-slate-300">/</span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-white truncate">
                {currentTabLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === "ocr" ? "medications" : "ocr")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {activeTab === "ocr" ? (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  Manage Medications
                </>
              ) : (
                <>
                  <ScanLine className="w-3.5 h-3.5" />
                  Scan Prescription
                </>
              )}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === "pillbox" && (
            <DailyPillbox
              doses={doses}
              medications={medications}
              analytics={analytics}
              activePatientId={activePatientId}
              loading={loadingData}
              onDoseAction={handleDoseAction}
              onNavigate={setActiveTab}
              onRefillQuick={(med) => handleRefillMedication(med.id, 30)}
              onAddPatient={() => setAddProfileOpen(true)}
            />
          )}

          {activeTab === "medications" && (
            <MedicationsView
              medications={medications}
              activePatientId={activePatientId}
              onCreateMedication={handleCreateMedication}
              onUpdateMedication={handleUpdateMedication}
              onRefillMedication={handleRefillMedication}
              onDeleteMedication={handleDeleteMedication}
              onAddPatient={() => setAddProfileOpen(true)}
            />
          )}

          {activeTab === "ocr" && (
            <OcrScannerView
              activePatientId={activePatientId}
              onSaveMedication={handleCreateMedication}
              onAddPatient={() => setAddProfileOpen(true)}
            />
          )}

          {activeTab === "analytics" && (
            <AnalyticsView analytics={analytics} loading={loadingData} />
          )}

          {activeTab === "alerts" && (
            <AlertsCaregiverView
              user={user}
              patients={patients}
              activePatientId={activePatientId}
              notifications={notifications}
              notificationSettings={notificationSettings}
              onMarkRead={handleMarkNotificationRead}
              onSendPing={handleSendPing}
              onUpdateSettings={handleUpdateSettings}
            />
          )}

          {activeTab === "admin" && user.role === "admin" && (
            <AdminConsoleView
              overview={adminOverview}
              loading={loadingData}
              onAssignCaregiver={handleAssignCaregiver}
            />
          )}
        </main>
      </div>

      {/* Add Family / Patient Profile Modal */}
      {addProfileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Add Patient / Family Profile
              </h3>
              <button
                type="button"
                onClick={() => setAddProfileOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProfile} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={newProfile.full_name}
                  onChange={(e) => setNewProfile({ ...newProfile, full_name: e.target.value })}
                  placeholder="Enter patient full name"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Age
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={newProfile.age}
                    onChange={(e) => setNewProfile({ ...newProfile, age: e.target.value })}
                    placeholder="72"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Relationship
                  </label>
                  <input
                    type="text"
                    value={newProfile.relationship_label}
                    onChange={(e) =>
                      setNewProfile({ ...newProfile, relationship_label: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Primary Condition
                </label>
                <input
                  type="text"
                  value={newProfile.primary_condition}
                  onChange={(e) =>
                    setNewProfile({ ...newProfile, primary_condition: e.target.value })
                  }
                  placeholder="Hypertension"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Emergency Contact
                </label>
                <input
                  type="text"
                  value={newProfile.emergency_contact}
                  onChange={(e) =>
                    setNewProfile({ ...newProfile, emergency_contact: e.target.value })
                  }
                  placeholder="Contact name · phone number"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddProfileOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Action Confirmation Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
