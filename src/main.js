import "./index.css";
import { api, getStoredToken, setStoredToken } from "./js/api.js";
import {
  escapeHtml,
  iconSvg,
  triggerBrowserNotification,
  formatTime12h,
} from "./js/utils.js";
import { renderAuthView } from "./js/views/authView.js";
import { renderPatientDashboard } from "./js/views/patientDashboardView.js";
import { renderCaregiverDashboard } from "./js/views/caregiverDashboardView.js";
import { renderMedicinesView } from "./js/views/medicinesView.js";
import { renderScheduleView } from "./js/views/scheduleView.js";
import { renderPillboxView } from "./js/views/pillboxView.js";
import { renderHistoryView } from "./js/views/historyView.js";
import { renderOcrView } from "./js/views/ocrView.js";
import { renderAnalyticsView } from "./js/views/analyticsView.js";
import { renderAlertsView } from "./js/views/alertsView.js";
import { renderProfileView } from "./js/views/profileView.js";
import { renderAdminView } from "./js/views/adminView.js";

const PATIENT_NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: "dashboard" },
  { id: "medicines", label: "My Medicines", icon: "pill" },
  { id: "schedule", label: "Medication Schedule", icon: "calendar" },
  { id: "pillbox", label: "Pillbox & Reminders", icon: "clock" },
  { id: "ocr", label: "Upload Prescription", icon: "upload" },
  { id: "history", label: "Medication History", icon: "history" },
  { id: "analytics", label: "Adherence Reports", icon: "chart" },
  { id: "alerts", label: "Reminders", icon: "bell" },
  { id: "profile", label: "My Profile", icon: "user" },
];

const CAREGIVER_NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: "dashboard" },
  { id: "pillbox", label: "Patient Pillbox", icon: "clock" },
  { id: "medicines", label: "Patient Medicines", icon: "pill" },
  { id: "schedule", label: "Medication Schedule", icon: "calendar" },
  { id: "history", label: "Medication History", icon: "history" },
  { id: "analytics", label: "Adherence Reports", icon: "chart" },
  { id: "ocr", label: "Upload Prescription", icon: "upload" },
  { id: "alerts", label: "Alerts & Settings", icon: "bell" },
  { id: "profile", label: "My Profile", icon: "user" },
];

const ADMIN_NAV_ITEMS = [
  { id: "admin", label: "Admin Console", icon: "shield" },
  ...CAREGIVER_NAV_ITEMS,
];

const rootEl = /** @type {HTMLElement} */ (document.getElementById("app"));

const state = {
  user: null,
  settings: null,
  patients: [],
  activePatientId: null,
  medications: [],
  todayDoses: [],
  analytics: null,
  notifications: [],
  caregiverOverview: null,
  activeTab: "dashboard",
  darkMode: false,
  mobileMenuOpen: false,
  addPatientModalOpen: false,
  booting: true,
};

/** @type {(() => void) | null} */
let activeCleanup = null;
/** @type {number | null} */
let reminderTimerId = null;
const notifiedDoseKeys = new Set();

try {
  state.darkMode = localStorage.getItem("pillsync_theme") === "dark";
} catch {
  state.darkMode = false;
}
applyThemeClass();

function applyThemeClass() {
  document.documentElement.classList.toggle("dark", state.darkMode);
}

function toggleTheme() {
  state.darkMode = !state.darkMode;
  applyThemeClass();
  try {
    localStorage.setItem("pillsync_theme", state.darkMode ? "dark" : "light");
  } catch {
    // ignore
  }
  renderApp();
}

function showToast(message, type = "info") {
  let host = document.getElementById("ps-toast-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "ps-toast-host";
    host.className = "fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm";
    document.body.appendChild(host);
  }
  const el = document.createElement("div");
  const colorCls =
    type === "success"
      ? "bg-emerald-700 text-white"
      : type === "error"
      ? "bg-rose-700 text-white"
      : "bg-slate-900 dark:bg-slate-800 text-white";
  el.className = `rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg transition-opacity ${colorCls}`;
  el.textContent = message;
  host.appendChild(el);
  window.setTimeout(() => {
    el.style.opacity = "0";
    window.setTimeout(() => el.remove(), 250);
  }, 3200);
}

function getNavItems() {
  if (!state.user) return [];
  if (state.user.role === "admin") return ADMIN_NAV_ITEMS;
  if (state.user.role === "caregiver") return CAREGIVER_NAV_ITEMS;
  return PATIENT_NAV_ITEMS;
}

async function checkDueReminders(silent = false) {
  if (!state.user) return null;
  try {
    const res = await api.checkDueReminders(
      state.user.role === "patient" ? state.activePatientId : null
    );
    const due = res?.due_reminders || [];
    for (const item of due) {
      const key = `${item.dose_id}:${item.scheduled_time}`;
      if (!notifiedDoseKeys.has(key)) {
        notifiedDoseKeys.add(key);
        triggerBrowserNotification(
          `PillSync Dose Due: ${item.medication_name}`,
          `${item.dosage} scheduled at ${formatTime12h(item.scheduled_time)}`
        );
      }
    }
    if ((res?.generated || 0) > 0 && !silent) {
      await loadWorkspaceData(state.activePatientId);
      renderApp();
    }
    return res;
  } catch {
    return null;
  }
}

function startReminderPolling() {
  if (reminderTimerId) window.clearInterval(reminderTimerId);
  reminderTimerId = window.setInterval(() => {
    checkDueReminders(false);
  }, 60000);
}

function stopReminderPolling() {
  if (reminderTimerId) {
    window.clearInterval(reminderTimerId);
    reminderTimerId = null;
  }
}

async function loadWorkspaceData(preferredPatientId = null) {
  if (!state.user) return;
  const [meRes, patRes] = await Promise.all([api.getMe(), api.getPatients()]);
  state.user = meRes.user;
  state.settings = meRes.notification_settings;
  state.patients = patRes.patients || [];

  let nextPid = preferredPatientId ?? state.activePatientId;
  if (!nextPid || !state.patients.some((p) => p.id === nextPid)) {
    nextPid = state.patients[0]?.id ?? null;
  }
  state.activePatientId = nextPid;

  if (state.user.role === "caregiver" || state.user.role === "admin") {
    state.caregiverOverview = await api.getCaregiverOverview();
  } else {
    state.caregiverOverview = null;
  }

  if (nextPid) {
    const [medsRes, dosesRes, analyticsRes, notifRes] = await Promise.all([
      api.getMedications(nextPid, { status: "all" }),
      api.getTodayDoses(nextPid),
      api.getAnalytics(nextPid),
      api.getNotifications(nextPid),
    ]);
    state.medications = medsRes.medications || [];
    state.todayDoses = dosesRes.doses || [];
    state.analytics = analyticsRes;
    state.notifications = notifRes.notifications || [];
  } else {
    state.medications = [];
    state.todayDoses = [];
    state.analytics = null;
    state.notifications = [];
  }
}

async function handleDoseAction(doseId, action) {
  try {
    await api.actOnDose(doseId, action);
    const labelMap = {
      taken: "Dose marked Taken",
      missed: "Dose marked Missed",
      snoozed: "Reminder Snoozed",
      pending: "Dose status reset to Pending",
    };
    showToast(labelMap[action] || "Updated dose status", action === "missed" ? "info" : "success");
    await loadWorkspaceData(state.activePatientId);
    renderApp();
  } catch (err) {
    showToast(err?.message || "Could not update dose status", "error");
  }
}

async function handleRefillMed(medId) {
  try {
    await api.refillMedication(medId, 30);
    showToast("Refill (+30 units) logged", "success");
    await loadWorkspaceData(state.activePatientId);
    renderApp();
  } catch (err) {
    showToast(err?.message || "Failed to log refill", "error");
  }
}

function handleLogout() {
  stopReminderPolling();
  setStoredToken("");
  state.user = null;
  state.patients = [];
  state.activePatientId = null;
  state.medications = [];
  state.todayDoses = [];
  state.analytics = null;
  state.notifications = [];
  state.caregiverOverview = null;
  state.activeTab = "dashboard";
  renderApp();
}

function renderActiveTabContent(contentEl) {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  const tab = state.activeTab;

  if (tab === "dashboard") {
    if (state.user.role === "caregiver" || state.user.role === "admin") {
      renderCaregiverDashboard(contentEl, {
        overview: state.caregiverOverview,
        onSelectPatient: async (pid, targetTab = "pillbox") => {
          state.activePatientId = pid;
          state.activeTab = targetTab;
          await loadWorkspaceData(pid);
          renderApp();
        },
        onDoseAction: handleDoseAction,
        onOpenAddPatient: () => {
          state.addPatientModalOpen = true;
          renderApp();
        },
        onNavigate: (nextTab) => {
          state.activeTab = nextTab;
          renderApp();
        },
      });
      return;
    }

    renderPatientDashboard(contentEl, {
      user: state.user,
      medications: state.medications,
      todayDoses: state.todayDoses,
      analytics: state.analytics,
      onDoseAction: handleDoseAction,
      onNavigate: (nextTab) => {
        state.activeTab = nextTab;
        renderApp();
      },
      onRefillMed: handleRefillMed,
    });
    return;
  }

  if (tab === "medicines") {
    renderMedicinesView(contentEl, {
      activePatientId: state.activePatientId,
      medications: state.medications,
      onRefresh: async () => {
        await loadWorkspaceData(state.activePatientId);
        renderApp();
      },
      showToast,
    });
    return;
  }

  if (tab === "schedule") {
    renderScheduleView(contentEl, {
      medications: state.medications,
      todayDoses: state.todayDoses,
      onRefresh: async () => {
        await loadWorkspaceData(state.activePatientId);
        renderApp();
      },
      showToast,
    });
    return;
  }

  if (tab === "pillbox") {
    renderPillboxView(contentEl, {
      todayDoses: state.todayDoses,
      medications: state.medications,
      onDoseAction: handleDoseAction,
      onRefillMed: handleRefillMed,
      onCheckDueReminders: () => checkDueReminders(false),
      showToast,
    });
    return;
  }

  if (tab === "history") {
    renderHistoryView(contentEl, {
      activePatientId: state.activePatientId,
      showToast,
    });
    return;
  }

  if (tab === "ocr") {
    activeCleanup = renderOcrView(contentEl, {
      activePatientId: state.activePatientId,
      onSaved: async () => {
        await loadWorkspaceData(state.activePatientId);
        state.activeTab = "medicines";
        renderApp();
      },
      showToast,
    });
    return;
  }

  if (tab === "analytics") {
    renderAnalyticsView(contentEl, {
      analytics: state.analytics,
    });
    return;
  }

  if (tab === "alerts") {
    renderAlertsView(contentEl, {
      user: state.user,
      patients: state.patients,
      activePatientId: state.activePatientId,
      notifications: state.notifications,
      settings: state.settings,
      onRefresh: async () => {
        await loadWorkspaceData(state.activePatientId);
        renderApp();
      },
      onCheckDueReminders: () => checkDueReminders(false),
      showToast,
    });
    return;
  }

  if (tab === "profile") {
    renderProfileView(contentEl, {
      user: state.user,
      onProfileUpdated: async () => {
        await loadWorkspaceData(state.activePatientId);
        renderApp();
      },
      showToast,
    });
    return;
  }

  if (tab === "admin" && state.user.role === "admin") {
    renderAdminView(contentEl, {
      showToast,
      onRefreshAll: async () => {
        await loadWorkspaceData(state.activePatientId);
        renderApp();
      },
    });
    return;
  }

  state.activeTab = "dashboard";
  renderActiveTabContent(contentEl);
}

function renderApp() {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  if (state.booting) {
    rootEl.innerHTML = `
      <div class="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div class="text-sm font-semibold text-slate-500">Loading PillSync...</div>
      </div>
    `;
    return;
  }

  if (!state.user) {
    renderAuthView(rootEl, {
      darkMode: state.darkMode,
      toggleTheme,
      showToast,
      onSuccess: async (res) => {
        setStoredToken(res.token);
        state.user = res.user;
        state.activeTab = res.user.role === "admin" ? "admin" : "dashboard";
        await loadWorkspaceData();
        startReminderPolling();
        checkDueReminders(true);
        renderApp();
      },
    });
    return;
  }

  const navItems = getNavItems();
  const isCaregiverOrAdmin =
    state.user.role === "caregiver" || state.user.role === "admin";
  const unreadCount = (state.notifications || []).filter((n) => !n.is_read).length;

  const navLinksHtml = navItems
    .map((item) => {
      const active = state.activeTab === item.id;
      return `
        <button type="button" data-nav-item="${item.id}"
          class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
            active
              ? "bg-teal-600 text-white shadow-xs"
              : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
          }">
          <span class="inline-flex items-center gap-2.5">
            ${iconSvg(item.icon, "w-4 h-4")}
            <span>${escapeHtml(item.label)}</span>
          </span>
          ${
            item.id === "alerts" && unreadCount > 0
              ? `<span class="rounded-full bg-rose-500 text-white px-1.5 py-0.5 text-[10px] font-bold">${unreadCount}</span>`
              : ""
          }
        </button>
      `;
    })
    .join("");

  rootEl.innerHTML = `
    <div class="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <!-- Desktop Sidebar -->
      <aside class="hidden lg:flex lg:flex-col w-64 shrink-0 bg-slate-900 text-slate-100 p-4 justify-between border-r border-slate-800">
        <div class="space-y-6">
          <div class="flex items-center gap-2.5 px-2 pt-1">
            <div class="h-9 w-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              ${iconSvg("pill", "w-5 h-5")}
            </div>
            <span class="font-display text-lg font-bold tracking-tight text-white">PillSync</span>
          </div>

          <!-- User Card -->
          <div class="rounded-2xl bg-slate-800/70 p-3.5 flex items-center gap-3">
            <div class="h-10 w-10 rounded-full bg-teal-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
              ${escapeHtml((state.user.name || "U").slice(0, 2).toUpperCase())}
            </div>
            <div class="min-w-0">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-teal-400">${escapeHtml(state.user.role)}</div>
              <div class="text-sm font-bold text-white truncate">${escapeHtml(state.user.name)}</div>
            </div>
          </div>

          <nav class="space-y-1">
            ${navLinksHtml}
          </nav>
        </div>

        <button type="button" id="sidebar-logout"
          class="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
          ${iconSvg("logout", "w-4 h-4")} Sign Out
        </button>
      </aside>

      <!-- Mobile Drawer -->
      ${
        state.mobileMenuOpen
          ? `
        <div class="fixed inset-0 z-50 lg:hidden flex">
          <div id="mobile-backdrop" class="fixed inset-0 bg-slate-950/60"></div>
          <aside class="relative z-10 w-64 bg-slate-900 text-slate-100 p-4 flex flex-col justify-between">
            <div class="space-y-5">
              <div class="flex items-center justify-between">
                <span class="font-display text-lg font-bold text-white">PillSync</span>
                <button type="button" id="mobile-close" class="text-xs text-slate-400 cursor-pointer">Close</button>
              </div>
              <nav class="space-y-1">${navLinksHtml}</nav>
            </div>
            <button type="button" id="mobile-logout"
              class="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer">
              ${iconSvg("logout", "w-4 h-4")} Sign Out
            </button>
          </aside>
        </div>
      `
          : ""
      }

      <!-- Main Column -->
      <div class="flex-1 flex flex-col min-w-0">
        <!-- Top Bar -->
        <header class="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <button type="button" id="mobile-menu-btn" class="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
              ${iconSvg("menu", "w-4 h-4")}
            </button>

            ${
              isCaregiverOrAdmin && state.patients.length > 0
                ? `
              <div class="flex items-center gap-2">
                <span class="hidden sm:inline text-xs font-semibold text-slate-500">Active Patient:</span>
                <select id="header-patient-select" class="ps-input !w-auto !py-1.5 text-xs font-semibold">
                  ${state.patients
                    .map(
                      (p) =>
                        `<option value="${p.id}" ${
                          p.id === state.activePatientId ? "selected" : ""
                        }>${escapeHtml(p.full_name)}</option>`
                    )
                    .join("")}
                </select>
                <button type="button" id="header-add-patient"
                  class="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 text-xs font-semibold cursor-pointer">
                  ${iconSvg("plus", "w-3.5 h-3.5")} Patient
                </button>
              </div>
            `
                : `
              <div class="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                Welcome back, <span class="text-slate-900 dark:text-white font-bold">${escapeHtml(state.user.name)}</span>
              </div>
            `
            }
          </div>

          <div class="flex items-center gap-2">
            <button type="button" id="header-alerts-btn" title="Notifications"
              class="relative h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              ${iconSvg("bell", "w-4 h-4")}
              ${
                unreadCount > 0
                  ? `<span class="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">${unreadCount}</span>`
                  : ""
              }
            </button>

            <button type="button" id="header-theme-btn"
              class="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              ${state.darkMode ? iconSvg("sun", "w-4 h-4") : iconSvg("moon", "w-4 h-4")}
              <span class="hidden sm:inline">${state.darkMode ? "Light" : "Dark"}</span>
            </button>

            <button type="button" id="header-profile-btn"
              class="hidden sm:inline-flex items-center gap-2 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              ${iconSvg("user", "w-4 h-4")} ${escapeHtml(state.user.name)}
            </button>
          </div>
        </header>

        <!-- Main View Container -->
        <main id="main-content" class="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto"></main>
      </div>
    </div>

    ${
      state.addPatientModalOpen && isCaregiverOrAdmin
        ? `
      <div class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="ps-card w-full max-w-md p-6 shadow-xl">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">Add Assigned Patient</h3>
            <button type="button" id="add-pat-close" class="text-xs font-semibold text-slate-400 hover:text-slate-700 cursor-pointer">Close</button>
          </div>
          <form id="add-pat-form" class="space-y-3.5">
            <div>
              <label class="block text-xs font-semibold mb-1">Patient Full Name *</label>
              <input name="full_name" required placeholder="e.g. John Peterson" class="ps-input" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold mb-1">Age</label>
                <input name="age" type="number" min="1" max="120" placeholder="72" class="ps-input" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">Relationship</label>
                <input name="relationship_label" value="Assigned Patient" class="ps-input" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Primary Health Condition</label>
              <input name="primary_condition" placeholder="e.g. Hypertension, Diabetes" class="ps-input" />
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Emergency Contact</label>
              <input name="emergency_contact" placeholder="Name · +1 555 0199" class="ps-input" />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" id="add-pat-cancel" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" class="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer">Save Patient</button>
            </div>
          </form>
        </div>
      </div>
    `
        : ""
    }
  `;

  rootEl.querySelectorAll("[data-nav-item]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("data-nav-item");
      if (next) {
        state.activeTab = next;
        state.mobileMenuOpen = false;
        renderApp();
      }
    });
  });

  rootEl.querySelector("#sidebar-logout")?.addEventListener("click", handleLogout);
  rootEl.querySelector("#mobile-logout")?.addEventListener("click", handleLogout);
  rootEl.querySelector("#mobile-menu-btn")?.addEventListener("click", () => {
    state.mobileMenuOpen = true;
    renderApp();
  });
  rootEl.querySelector("#mobile-close")?.addEventListener("click", () => {
    state.mobileMenuOpen = false;
    renderApp();
  });
  rootEl.querySelector("#mobile-backdrop")?.addEventListener("click", () => {
    state.mobileMenuOpen = false;
    renderApp();
  });

  rootEl.querySelector("#header-theme-btn")?.addEventListener("click", toggleTheme);
  rootEl.querySelector("#header-alerts-btn")?.addEventListener("click", () => {
    state.activeTab = "alerts";
    renderApp();
  });
  rootEl.querySelector("#header-profile-btn")?.addEventListener("click", () => {
    state.activeTab = "profile";
    renderApp();
  });

  rootEl.querySelector("#header-patient-select")?.addEventListener("change", async (e) => {
    const pid = Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value);
    state.activePatientId = pid;
    await loadWorkspaceData(pid);
    renderApp();
  });

  rootEl.querySelector("#header-add-patient")?.addEventListener("click", () => {
    state.addPatientModalOpen = true;
    renderApp();
  });

  rootEl.querySelector("#add-pat-close")?.addEventListener("click", () => {
    state.addPatientModalOpen = false;
    renderApp();
  });
  rootEl.querySelector("#add-pat-cancel")?.addEventListener("click", () => {
    state.addPatientModalOpen = false;
    renderApp();
  });

  rootEl.querySelector("#add-pat-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(/** @type {HTMLFormElement} */ (e.currentTarget));
    try {
      const res = await api.createPatient({
        full_name: String(fd.get("full_name") || "").trim(),
        age: fd.get("age") ? Number(fd.get("age")) : null,
        relationship_label: String(fd.get("relationship_label") || "Assigned Patient"),
        primary_condition: String(fd.get("primary_condition") || "Chronic Care"),
        emergency_contact: String(fd.get("emergency_contact") || "").trim() || null,
      });
      state.addPatientModalOpen = false;
      state.activePatientId = res.patient?.id || state.activePatientId;
      showToast("Patient profile added", "success");
      await loadWorkspaceData(state.activePatientId);
      renderApp();
    } catch (err) {
      showToast(err?.message || "Failed to add patient", "error");
    }
  });

  const mainEl = /** @type {HTMLElement | null} */ (rootEl.querySelector("#main-content"));
  if (mainEl) {
    renderActiveTabContent(mainEl);
  }
}

async function bootstrap() {
  renderApp();
  const token = getStoredToken();
  if (token) {
    try {
      const meRes = await api.getMe();
      state.user = meRes.user;
      state.activeTab = state.user.role === "admin" ? "admin" : "dashboard";
      await loadWorkspaceData();
      startReminderPolling();
      checkDueReminders(true);
    } catch {
      setStoredToken("");
      state.user = null;
    }
  }
  state.booting = false;
  renderApp();
}

bootstrap();
