import "./index.css";
import { api, getStoredToken, setStoredToken } from "./js/api.js";
import {
  escapeHtml,
  getRoleMeta,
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
import { renderConditionsView } from "./js/views/conditionsView.js";

// Distinct role-specific menu items inside ONE consistent sidebar layout
const PATIENT_NAV_ITEMS = [
  { id: "dashboard", label: "My Dashboard", icon: "dashboard", tab: "dashboard", sub: null },
  { id: "medicines", label: "My Medicines", icon: "pill", tab: "medicines", sub: null },
  { id: "conditions", label: "By Condition", icon: "list", tab: "conditions", sub: null },
  { id: "schedule", label: "Medication Schedule", icon: "calendar", tab: "schedule", sub: null },
  { id: "pillbox", label: "Pillbox & Reminders", icon: "clock", tab: "pillbox", sub: null },
  { id: "ocr", label: "Upload Prescription", icon: "upload", tab: "ocr", sub: null },
  { id: "history", label: "Medication History", icon: "history", tab: "history", sub: null },
  { id: "analytics", label: "Adherence Reports", icon: "chart", tab: "analytics", sub: null },
  { id: "alerts", label: "Reminders & Alerts", icon: "bell", tab: "alerts", sub: null },
  { id: "profile", label: "My Profile", icon: "user", tab: "profile", sub: null },
];

const CAREGIVER_NAV_ITEMS = [
  { id: "dashboard", label: "Caregiver Overview", icon: "dashboard", tab: "dashboard", sub: null },
  { id: "pillbox", label: "Daily Rounds", icon: "clock", tab: "pillbox", sub: null },
  { id: "medicines", label: "Patient Medicines", icon: "pill", tab: "medicines", sub: null },
  { id: "conditions", label: "By Condition", icon: "list", tab: "conditions", sub: null },
  { id: "schedule", label: "Patient Schedules", icon: "calendar", tab: "schedule", sub: null },
  { id: "ocr", label: "Scan Prescription", icon: "upload", tab: "ocr", sub: null },
  { id: "analytics", label: "Adherence Reports", icon: "chart", tab: "analytics", sub: null },
  { id: "history", label: "Dose History", icon: "history", tab: "history", sub: null },
  { id: "alerts", label: "Alerts & Escalation", icon: "bell", tab: "alerts", sub: null },
  { id: "profile", label: "My Profile", icon: "user", tab: "profile", sub: null },
];

const ADMIN_NAV_ITEMS = [
  { id: "admin:overview", label: "Admin Overview", icon: "dashboard", tab: "admin", sub: "overview" },
  { id: "admin:users", label: "User Directory", icon: "users", tab: "admin", sub: "users" },
  { id: "admin:assignments", label: "Caregiver Assignments", icon: "list", tab: "admin", sub: "assignments" },
  { id: "admin:audit", label: "Audit Logs", icon: "shield", tab: "admin", sub: "audit" },
  { id: "alerts", label: "Alert Oversight", icon: "bell", tab: "alerts", sub: null },
  { id: "profile", label: "My Profile", icon: "user", tab: "profile", sub: null },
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
  adminSubTab: "overview",
  darkMode: false,
  mobileMenuOpen: false,
  addPatientModalOpen: false,
  pingModalOpen: false,
  pingPatientId: null,
  quickJumpOpen: false,
  quickJumpQuery: "",
  pendingScheduleMedId: null,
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

function showToast(message, type = "info", action = null) {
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
      ? "bg-teal-700 text-white"
      : type === "error"
      ? "bg-rose-700 text-white"
      : "bg-slate-900 dark:bg-slate-800 text-white border border-slate-700";
  el.className = `ps-toast-enter rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg transition-opacity flex items-center justify-between gap-3 ${colorCls}`;
  const textSpan = document.createElement("span");
  textSpan.textContent = message;
  el.appendChild(textSpan);
  if (action && action.label && typeof action.onClick === "function") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = action.label;
    btn.className = "underline underline-offset-2 font-bold hover:opacity-80 cursor-pointer shrink-0";
    btn.addEventListener("click", () => {
      el.remove();
      action.onClick();
    });
    el.appendChild(btn);
  }
  host.appendChild(el);
  window.setTimeout(() => {
    el.style.opacity = "0";
    window.setTimeout(() => el.remove(), 220);
  }, action ? 4500 : 3000);
}

function getNavItems() {
  if (!state.user) return [];
  if (state.user.role === "admin") return ADMIN_NAV_ITEMS;
  if (state.user.role === "caregiver") return CAREGIVER_NAV_ITEMS;
  return PATIENT_NAV_ITEMS;
}

function buildQuickJumpEntries() {
  const entries = getNavItems().map((item) => ({
    kind: "Menu",
    label: item.label,
    sub: "Open page",
    icon: item.icon,
    run: () => {
      state.activeTab = item.tab;
      if (item.sub) state.adminSubTab = item.sub;
      state.quickJumpOpen = false;
      renderApp();
    },
  }));

  if (state.user?.role === "caregiver" || state.user?.role === "admin") {
    for (const pat of state.patients || []) {
      entries.push({
        kind: "Patient",
        label: pat.full_name,
        sub: pat.primary_condition || "View patient record",
        icon: "user",
        run: async () => {
          state.activePatientId = pat.id;
          state.activeTab = state.user.role === "admin" ? "pillbox" : "dashboard";
          state.quickJumpOpen = false;
          await loadWorkspaceData(pat.id);
          renderApp();
        },
      });
    }
  }

  for (const med of (state.medications || []).slice(0, 15)) {
    entries.push({
      kind: "Medicine",
      label: `${med.name} ${med.dosage || ""}`.trim(),
      sub: `${med.remaining_stock} ${med.unit} remaining`,
      icon: "pill",
      run: () => {
        state.activeTab = "medicines";
        state.quickJumpOpen = false;
        renderApp();
      },
    });
  }

  const q = state.quickJumpQuery.trim().toLowerCase();
  if (!q) return entries.slice(0, 10);
  return entries
    .filter((e) => `${e.kind} ${e.label} ${e.sub}`.toLowerCase().includes(q))
    .slice(0, 12);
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
    const totalGenerated =
      (res?.generated || 0) +
      (res?.refill_alerts_generated || 0) +
      (res?.expiry_alerts_generated || 0);
    if (totalGenerated > 0 && !silent) {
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
  reminderTimerId = window.setInterval(() => checkDueReminders(false), 60000);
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

async function handleDoseAction(doseId, action, skipUndo = false) {
  try {
    await api.actOnDose(doseId, action);
    const labelMap = {
      taken: "Dose marked Taken",
      missed: "Dose marked Missed",
      snoozed: "Reminder Snoozed",
      pending: "Dose reset to Pending",
    };
    const undoAction =
      !skipUndo && action !== "pending"
        ? {
            label: "Undo",
            onClick: () => handleDoseAction(doseId, "pending", true),
          }
        : null;
    showToast(labelMap[action] || "Updated dose status", action === "missed" ? "info" : "success", undoAction);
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

async function handleAdjustStock(medId, nextStock) {
  try {
    const safeStock = Math.max(0, Number(nextStock || 0));
    await api.updateMedication(medId, { remaining_stock: safeStock });
    showToast(`Stock updated to ${safeStock}`, "success");
    await loadWorkspaceData(state.activePatientId);
    renderApp();
  } catch (err) {
    showToast(err?.message || "Failed to adjust stock", "error");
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
  state.adminSubTab = "overview";
  state.quickJumpOpen = false;
  state.pingModalOpen = false;
  state.addPatientModalOpen = false;
  renderApp();
}

function updateSidebarActiveState() {
  rootEl.querySelectorAll("[data-nav-item]").forEach((btn) => {
    const tab = btn.getAttribute("data-nav-tab");
    const sub = btn.getAttribute("data-nav-sub") || null;
    const active =
      tab === "admin"
        ? state.activeTab === "admin" && state.adminSubTab === sub
        : state.activeTab === tab;
    btn.className = `w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
      active
        ? "bg-teal-600 text-white shadow-xs"
        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
    }`;
  });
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
        activePatientId: state.activePatientId,
        onSelectPatient: async (pid, targetTab = null) => {
          state.activePatientId = pid;
          if (targetTab) state.activeTab = targetTab;
          await loadWorkspaceData(pid);
          renderApp();
        },
        onDoseAction: handleDoseAction,
        onOpenAddPatient: () => {
          state.addPatientModalOpen = true;
          renderApp();
        },
        onOpenPingModal: (pid = null) => {
          state.pingPatientId = pid || state.activePatientId;
          state.pingModalOpen = true;
          renderApp();
        },
        onRefresh: async () => {
          await loadWorkspaceData(state.activePatientId);
          renderApp();
        },
        onNavigate: (nextTab) => {
          state.activeTab = nextTab;
          renderApp();
        },
        showToast,
      });
      return;
    }

    activeCleanup = renderPatientDashboard(contentEl, {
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

  const activePatient = state.patients.find((p) => p.id === state.activePatientId) || null;
  const needsPatientContext =
    (state.user.role === "caregiver" || state.user.role === "admin") &&
    ["pillbox", "medicines", "conditions", "schedule", "ocr", "history", "analytics"].includes(tab);

  let targetEl = contentEl;
  if (needsPatientContext && activePatient) {
    const backLabel = state.user.role === "admin" ? "Back to Assignments" : "Caregiver Overview";
    contentEl.innerHTML = `
      <div class="space-y-4">
        <div class="ps-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="h-6 w-6 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              ${iconSvg("user", "w-3.5 h-3.5")}
            </span>
            <span class="text-slate-500">Patient record:</span>
            <strong class="text-slate-900 dark:text-white truncate">${escapeHtml(activePatient.full_name)}</strong>
            <span class="text-slate-400">·</span>
            <span class="text-slate-600 dark:text-slate-300 truncate">${escapeHtml(activePatient.primary_condition || "General Care")}</span>
          </div>
          <div class="flex items-center gap-3 shrink-0">
            ${
              state.user.role === "caregiver"
                ? `<button type="button" id="ctx-ping-btn" class="font-semibold ps-accent-text hover:underline cursor-pointer">Send Reminder</button>`
                : ""
            }
            <button type="button" id="ctx-back-btn" class="font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer">
              ${backLabel}
            </button>
          </div>
        </div>
        <div id="ps-patient-scoped-body"></div>
      </div>
    `;
    contentEl.querySelector("#ctx-back-btn")?.addEventListener("click", () => {
      if (state.user.role === "admin") {
        state.activeTab = "admin";
        state.adminSubTab = "assignments";
      } else {
        state.activeTab = "dashboard";
      }
      renderApp();
    });
    contentEl.querySelector("#ctx-ping-btn")?.addEventListener("click", () => {
      state.pingPatientId = activePatient.id;
      state.pingModalOpen = true;
      renderApp();
    });
    targetEl = /** @type {HTMLElement} */ (contentEl.querySelector("#ps-patient-scoped-body"));
  }

  if (tab === "medicines") {
    renderMedicinesView(targetEl, {
      activePatientId: state.activePatientId,
      patientName: state.user.role === "patient" ? null : activePatient?.full_name || null,
      medications: state.medications,
      onRefresh: async () => {
        await loadWorkspaceData(state.activePatientId);
        renderApp();
      },
      onAdjustStock: handleAdjustStock,
      onScheduleMed: (medId) => {
        state.pendingScheduleMedId = medId;
        state.activeTab = "schedule";
        renderApp();
      },
      showToast,
    });
    return;
  }

  if (tab === "conditions") {
    renderConditionsView(targetEl, {
      medications: state.medications,
      onRefresh: async () => {
        await loadWorkspaceData(state.activePatientId);
        renderApp();
      },
      onNavigate: (nextTab) => {
        state.activeTab = nextTab;
        renderApp();
      },
      showToast,
    });
    return;
  }

  if (tab === "schedule") {
    const initialMedId = state.pendingScheduleMedId;
    state.pendingScheduleMedId = null;
    renderScheduleView(targetEl, {
      medications: state.medications,
      todayDoses: state.todayDoses,
      initialMedId,
      onRefresh: async () => {
        await loadWorkspaceData(state.activePatientId);
        renderApp();
      },
      showToast,
    });
    return;
  }

  if (tab === "pillbox") {
    renderPillboxView(targetEl, {
      todayDoses: state.todayDoses,
      medications: state.medications,
      onDoseAction: handleDoseAction,
      onRefillMed: handleRefillMed,
      onAdjustStock: handleAdjustStock,
      onCheckDueReminders: () => checkDueReminders(false),
      showToast,
    });
    return;
  }

  if (tab === "history") {
    renderHistoryView(targetEl, {
      activePatientId: state.activePatientId,
      showToast,
    });
    return;
  }

  if (tab === "ocr") {
    activeCleanup = renderOcrView(targetEl, {
      activePatientId: state.activePatientId,
      onSaved: async (transferMedId = null) => {
        await loadWorkspaceData(state.activePatientId);
        if (transferMedId) {
          state.pendingScheduleMedId = transferMedId;
          state.activeTab = "schedule";
        } else {
          state.activeTab = "medicines";
        }
        renderApp();
      },
      showToast,
    });
    return;
  }

  if (tab === "analytics") {
    renderAnalyticsView(targetEl, {
      analytics: state.analytics,
      showToast,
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
      initialSubTab: state.adminSubTab,
      onSubTabChange: (sub) => {
        state.adminSubTab = sub;
        updateSidebarActiveState();
      },
      onInspectPatientRecord: async (pid) => {
        state.activePatientId = pid;
        state.activeTab = "pillbox";
        await loadWorkspaceData(pid);
        renderApp();
      },
      onRefreshAll: async () => {
        await loadWorkspaceData(state.activePatientId);
        renderApp();
      },
    });
    return;
  }

  state.activeTab = state.user.role === "admin" ? "admin" : "dashboard";
  renderActiveTabContent(contentEl);
}

function renderApp() {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  if (state.booting) {
    rootEl.innerHTML = `
      <div class="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b1120]">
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
        state.adminSubTab = "overview";
        await loadWorkspaceData();
        startReminderPolling();
        checkDueReminders(true);
        renderApp();
      },
    });
    return;
  }

  const navItems = getNavItems();
  const roleMeta = getRoleMeta(state.user.role);
  const isCaregiverOrAdmin =
    state.user.role === "caregiver" || state.user.role === "admin";
  const unreadCount = (state.notifications || []).filter((n) => !n.is_read).length;
  const pendingDoseCount = (state.todayDoses || []).filter(
    (d) => d.status === "pending" || d.status === "snoozed"
  ).length;
  const quickEntries = state.quickJumpOpen ? buildQuickJumpEntries() : [];

  const navLinksHtml = navItems
    .map((item) => {
      const active =
        item.tab === "admin"
          ? state.activeTab === "admin" && state.adminSubTab === item.sub
          : state.activeTab === item.tab;
      let badgeHtml = "";
      if (item.tab === "alerts" && unreadCount > 0) {
        badgeHtml = `<span class="rounded-full bg-rose-500 text-white px-1.5 py-0.5 text-[10px] font-bold tabular-nums">${unreadCount}</span>`;
      } else if (
        item.tab === "pillbox" &&
        state.user.role === "patient" &&
        pendingDoseCount > 0
      ) {
        badgeHtml = `<span class="rounded-full ${
          active ? "bg-white/20 text-white" : "bg-teal-900/90 text-teal-200"
        } px-1.5 py-0.5 text-[10px] font-bold tabular-nums">${pendingDoseCount}</span>`;
      }
      return `
        <button type="button" data-nav-item="${item.id}" data-nav-tab="${item.tab}" data-nav-sub="${item.sub || ""}"
          class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
            active
              ? "bg-teal-600 text-white shadow-xs"
              : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
          }">
          <span class="inline-flex items-center gap-2.5 truncate">
            ${iconSvg(item.icon, "w-4 h-4 shrink-0")}
            <span class="truncate">${escapeHtml(item.label)}</span>
          </span>
          ${badgeHtml}
        </button>
      `;
    })
    .join("");

  rootEl.innerHTML = `
    <div class="min-h-screen bg-slate-50 dark:bg-[#0b1120] flex">
      <!-- Consistent Dark-Slate Sidebar for ALL Roles (Distinct Menu Items per Role) -->
      <aside class="hidden lg:flex lg:flex-col sticky top-0 h-screen w-64 shrink-0 bg-slate-900 text-slate-100 p-4 border-r border-slate-800 overflow-hidden">
        <div class="flex flex-col flex-1 min-h-0 gap-5">
          <div class="flex items-center gap-2.5 px-2 pt-1 shrink-0">
            <div class="h-9 w-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              ${iconSvg("pill", "w-5 h-5")}
            </div>
            <span class="font-display text-lg font-bold tracking-tight text-white">PillSync</span>
          </div>

          <!-- User Identity Card -->
          <div class="rounded-2xl bg-slate-800/70 p-3.5 flex items-center gap-3 shrink-0">
            <div class="h-10 w-10 rounded-full bg-teal-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
              ${escapeHtml((state.user.name || "U").slice(0, 2).toUpperCase())}
            </div>
            <div class="min-w-0">
              <div class="text-[10px] font-semibold uppercase tracking-wider text-teal-400">${escapeHtml(roleMeta.shortLabel)} · ${escapeHtml(roleMeta.workspaceTitle)}</div>
              <div class="text-sm font-bold text-white truncate">${escapeHtml(state.user.name)}</div>
            </div>
          </div>

          <nav class="space-y-1 flex-1 min-h-0 overflow-y-auto pr-0.5">
            ${navLinksHtml}
          </nav>
        </div>

        <div class="shrink-0 mt-3 pt-3 border-t border-slate-800">
          <button type="button" id="sidebar-logout"
            class="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            ${iconSvg("logout", "w-4 h-4")} Sign Out
          </button>
        </div>
      </aside>

      <!-- Mobile Drawer -->
      ${
        state.mobileMenuOpen
          ? `
        <div class="fixed inset-0 z-50 lg:hidden flex">
          <div id="mobile-backdrop" class="fixed inset-0 bg-slate-950/60"></div>
          <aside class="relative z-10 w-64 bg-slate-900 text-slate-100 p-4 flex flex-col justify-between">
            <div class="space-y-5 overflow-y-auto">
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
        <!-- Consistent Clean Top Bar -->
        <header class="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <button type="button" id="mobile-menu-btn" aria-label="Open menu"
              class="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
              ${iconSvg("menu", "w-4 h-4")}
            </button>

            ${
              state.user.role === "caregiver" && state.patients.length > 0
                ? `
              <div class="flex items-center gap-2 min-w-0">
                <span class="hidden sm:inline text-xs font-semibold text-slate-500 whitespace-nowrap">Active Patient:</span>
                <select id="header-patient-select" class="ps-input !w-auto max-w-[180px] !py-1.5 text-xs font-semibold">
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
                  class="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 text-xs font-semibold cursor-pointer whitespace-nowrap">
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

          <div class="flex items-center gap-2 shrink-0">
            <button type="button" id="header-quick-jump" title="Quick Search (Ctrl+K)"
              class="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
              ${iconSvg("search", "w-4 h-4")}
              <span class="hidden sm:inline">Search</span>
            </button>

            <button type="button" id="header-alerts-btn" title="Notifications"
              class="relative h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              ${iconSvg("bell", "w-4 h-4")}
              ${
                unreadCount > 0
                  ? `<span class="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">${unreadCount}</span>`
                  : ""
              }
            </button>

            <button type="button" id="header-theme-btn" aria-label="Toggle theme"
              class="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              ${state.darkMode ? iconSvg("sun", "w-4 h-4") : iconSvg("moon", "w-4 h-4")}
              <span class="hidden sm:inline">${state.darkMode ? "Light" : "Dark"}</span>
            </button>

            <button type="button" id="header-profile-btn"
              class="hidden md:inline-flex items-center gap-2 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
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
        <div class="ps-card w-full max-w-md p-6 shadow-xl ps-view-enter">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">Add Assigned Patient</h3>
            <button type="button" id="add-pat-close" class="text-xs font-semibold text-slate-400 hover:text-slate-700 cursor-pointer">Close</button>
          </div>
          <form id="add-pat-form" class="space-y-3.5">
            <div>
              <label class="block text-xs font-semibold mb-1">Patient Full Name *</label>
              <input name="full_name" required placeholder="e.g. Lily" class="ps-input" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold mb-1">Age</label>
                <input name="age" type="number" min="1" max="120" placeholder="45" class="ps-input" />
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
              <input name="emergency_contact" placeholder="e.g. Anu · +91 98765 43210" class="ps-input" />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" id="add-pat-cancel" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold cursor-pointer">Save Patient</button>
            </div>
          </form>
        </div>
      </div>
    `
        : ""
    }

    ${
      state.pingModalOpen && isCaregiverOrAdmin
        ? `
      <div class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="ps-card w-full max-w-md p-6 shadow-xl ps-view-enter">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">Send Patient Reminder</h3>
            <button type="button" id="ping-close" class="text-xs font-semibold text-slate-400 hover:text-slate-700 cursor-pointer">Close</button>
          </div>
          <form id="quick-ping-form" class="space-y-3.5">
            <div>
              <label class="block text-xs font-semibold mb-1">Patient</label>
              <select name="patient_id" class="ps-input">
                ${state.patients
                  .map(
                    (p) =>
                      `<option value="${p.id}" ${
                        p.id === (state.pingPatientId || state.activePatientId) ? "selected" : ""
                      }>${escapeHtml(p.full_name)}</option>`
                  )
                  .join("")}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Channel</label>
              <select name="channel" class="ps-input">
                <option value="push">Push Notification</option>
                <option value="sms">SMS Alert</option>
                <option value="email">Email Reminder</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Message</label>
              <textarea name="message" rows="3" required placeholder="Please remember to take your scheduled dose with water." class="ps-input"></textarea>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" id="ping-cancel" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                ${iconSvg("send", "w-3.5 h-3.5")} Send
              </button>
            </div>
          </form>
        </div>
      </div>
    `
        : ""
    }

    ${
      state.quickJumpOpen
        ? `
      <div id="qj-overlay" class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center pt-20 p-4">
        <div class="ps-card w-full max-w-lg overflow-hidden shadow-2xl ps-view-enter">
          <div class="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <span class="text-slate-400">${iconSvg("search", "w-4 h-4")}</span>
            <input id="qj-input" type="search" value="${escapeHtml(state.quickJumpQuery)}"
              placeholder="Search menu, medicines${isCaregiverOrAdmin ? ", or patients" : ""}..."
              class="flex-1 bg-transparent text-sm text-slate-900 dark:text-white outline-none" />
            <button type="button" id="qj-close" class="text-xs font-semibold text-slate-400 hover:text-slate-700 cursor-pointer">Esc</button>
          </div>
          <div class="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            ${
              quickEntries.length === 0
                ? `<div class="py-8 text-center text-xs text-slate-500">No matching results.</div>`
                : quickEntries
                    .map(
                      (entry, idx) => `
                  <button type="button" data-qj-idx="${idx}"
                    class="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer">
                    <div class="flex items-center gap-3 min-w-0">
                      <span class="text-teal-700 dark:text-teal-400 shrink-0">${iconSvg(entry.icon, "w-4 h-4")}</span>
                      <div class="min-w-0">
                        <div class="text-xs font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(entry.label)}</div>
                        <div class="text-[11px] text-slate-500 truncate">${escapeHtml(entry.sub)}</div>
                      </div>
                    </div>
                    <span class="text-[11px] font-medium text-slate-400 shrink-0">${escapeHtml(entry.kind)}</span>
                  </button>
                `
                    )
                    .join("")
            }
          </div>
        </div>
      </div>
    `
        : ""
    }
  `;

  rootEl.querySelectorAll("[data-nav-item]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.getAttribute("data-nav-tab");
      const sub = btn.getAttribute("data-nav-sub");
      if (tab) {
        state.activeTab = tab;
        if (sub) state.adminSubTab = sub;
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
  rootEl.querySelector("#header-quick-jump")?.addEventListener("click", () => {
    state.quickJumpOpen = true;
    state.quickJumpQuery = "";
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

  rootEl.querySelector("#ping-close")?.addEventListener("click", () => {
    state.pingModalOpen = false;
    renderApp();
  });
  rootEl.querySelector("#ping-cancel")?.addEventListener("click", () => {
    state.pingModalOpen = false;
    renderApp();
  });
  rootEl.querySelector("#quick-ping-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(/** @type {HTMLFormElement} */ (e.currentTarget));
    try {
      await api.sendReminderPing({
        patient_id: Number(fd.get("patient_id")),
        channel: String(fd.get("channel") || "push"),
        message: String(fd.get("message") || "").trim(),
      });
      state.pingModalOpen = false;
      showToast("Reminder sent to patient", "success");
      await loadWorkspaceData(state.activePatientId);
      renderApp();
    } catch (err) {
      showToast(err?.message || "Failed to send reminder", "error");
    }
  });

  if (state.quickJumpOpen) {
    const qjInput = /** @type {HTMLInputElement | null} */ (rootEl.querySelector("#qj-input"));
    qjInput?.focus();
    qjInput?.setSelectionRange(state.quickJumpQuery.length, state.quickJumpQuery.length);
    qjInput?.addEventListener("input", () => {
      state.quickJumpQuery = qjInput.value;
      renderApp();
    });
    rootEl.querySelector("#qj-close")?.addEventListener("click", () => {
      state.quickJumpOpen = false;
      renderApp();
    });
    rootEl.querySelector("#qj-overlay")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) {
        state.quickJumpOpen = false;
        renderApp();
      }
    });
    rootEl.querySelectorAll("[data-qj-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-qj-idx"));
        const target = quickEntries[idx];
        if (target) target.run();
      });
    });
  }

  const mainEl = /** @type {HTMLElement | null} */ (rootEl.querySelector("#main-content"));
  if (mainEl) {
    renderActiveTabContent(mainEl);
  }
}

window.addEventListener("keydown", (e) => {
  if (!state.user) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    state.quickJumpOpen = !state.quickJumpOpen;
    state.quickJumpQuery = "";
    renderApp();
  } else if (e.key === "Escape") {
    if (state.quickJumpOpen || state.pingModalOpen || state.addPatientModalOpen) {
      state.quickJumpOpen = false;
      state.pingModalOpen = false;
      state.addPatientModalOpen = false;
      renderApp();
    }
  }
});

async function bootstrap() {
  renderApp();
  const token = getStoredToken();
  if (token) {
    try {
      const meRes = await api.getMe();
      state.user = meRes.user;
      state.activeTab = state.user.role === "admin" ? "admin" : "dashboard";
      state.adminSubTab = "overview";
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
