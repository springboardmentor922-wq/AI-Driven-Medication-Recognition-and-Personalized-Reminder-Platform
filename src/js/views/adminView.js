import { api } from "../api.js";
import {
  downloadCsvFile,
  escapeHtml,
  formatDateTime,
  iconSvg,
  renderHeroRingSvg,
  renderProgressBarHtml,
} from "../utils.js";

/**
 * Admin Governance Console — cohesive slate-to-teal hero card with Caregiver Coverage ring,
 * interactive Role Breakdown tiles, visual Caregiver Workload bars inside Assignments,
 * true Slide-Over User Inspector drawer, and expandable Audit Logs.
 * @param {HTMLElement} container
 * @param {{
 *   showToast: (msg: string, type?: string) => void,
 *   onRefreshAll: () => Promise<void>,
 *   onSubTabChange?: (sub: string) => void,
 *   onInspectPatientRecord?: (patientId: number) => Promise<void>,
 *   initialSubTab?: string,
 * }} state
 */
export function renderAdminView(container, state) {
  let overview = null;
  let auditLogs = [];
  let loading = true;

  let subTab = state.initialSubTab || "overview"; // 'overview' | 'users' | 'assignments' | 'audit'
  let assignmentSearch = "";
  let unassignedOnly = false;
  let userSearch = "";
  let userRoleFilter = "all";
  let selectedUserId = null;
  let auditSearch = "";
  let auditRoleFilter = "all";
  let auditActionFilter = "all";
  let expandedLogIdx = -1;

  function switchSubTab(next) {
    subTab = next;
    state.onSubTabChange?.(next);
    draw();
  }

  async function loadAdmin() {
    loading = true;
    draw();
    try {
      const [ov, logsRes] = await Promise.all([
        api.getAdminOverview(),
        api.getAuditLogs(150).catch(() => ({ logs: [] })),
      ]);
      overview = ov;
      auditLogs = logsRes?.logs || logsRes?.audit_logs || [];
    } catch (err) {
      state.showToast(err?.message || "Failed to load admin console", "error");
    } finally {
      loading = false;
      draw();
    }
  }

  function exportLogs(rows) {
    downloadCsvFile(
      `pillsync-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Timestamp", "User", "Role", "Action", "Details"],
      rows.map((l) => [
        formatDateTime(l.created_at),
        l.user_name || l.user_email || "System",
        l.user_role || "",
        l.action || "",
        l.details || l.resource || "",
      ])
    );
    state.showToast(`Exported ${rows.length} audit row(s)`, "success");
  }

  function draw() {
    if (loading || !overview) {
      container.innerHTML = `<div class="ps-card p-10 text-center text-sm text-slate-500">Loading system data...</div>`;
      return;
    }

    const stats = overview.stats || {};
    const users = overview.users || [];
    const patients = overview.patients || [];
    const caregivers = users.filter((u) => u.role === "caregiver");

    const roleCounts = {
      patient: users.filter((u) => u.role === "patient").length,
      caregiver: caregivers.length,
      admin: users.filter((u) => u.role === "admin").length,
    };
    const totalRoleUsers = Math.max(1, users.length);
    const pctPatient = Math.round((roleCounts.patient / totalRoleUsers) * 100);
    const pctCaregiver = Math.round((roleCounts.caregiver / totalRoleUsers) * 100);
    const pctAdmin = Math.max(0, 100 - pctPatient - pctCaregiver);
    const unassignedCount = patients.filter((p) => !p.caregiver_id).length;
    const assignedCount = patients.length - unassignedCount;
    const coveragePct = patients.length > 0 ? Math.round((assignedCount / patients.length) * 100) : 100;

    /** @type {Record<number, number>} */
    const caregiverLoad = {};
    for (const p of patients) {
      if (p.caregiver_id) {
        caregiverLoad[p.caregiver_id] = (caregiverLoad[p.caregiver_id] || 0) + 1;
      }
    }

    // Assignments filter
    const aq = assignmentSearch.trim().toLowerCase();
    const visiblePatients = patients.filter((p) => {
      if (unassignedOnly && p.caregiver_id) return false;
      if (aq) {
        const hay = `${p.full_name || ""} ${p.primary_condition || ""} ${p.caregiver_name || ""}`.toLowerCase();
        if (!hay.includes(aq)) return false;
      }
      return true;
    });

    // Users filter
    const uq = userSearch.trim().toLowerCase();
    const visibleUsers = users.filter((u) => {
      if (userRoleFilter !== "all" && u.role !== userRoleFilter) return false;
      if (uq) {
        const hay = `${u.name || ""} ${u.email || ""} ${u.phone || ""}`.toLowerCase();
        if (!hay.includes(uq)) return false;
      }
      return true;
    });
    const inspectedUser = users.find((u) => u.id === selectedUserId) || null;
    const inspectedPatients = inspectedUser
      ? patients.filter((p) =>
          inspectedUser.role === "caregiver"
            ? p.caregiver_id === inspectedUser.id
            : p.user_id === inspectedUser.id || p.email === inspectedUser.email
        )
      : [];

    // Audit filter
    const actionOptions = Array.from(new Set(auditLogs.map((l) => l.action).filter(Boolean))).sort();
    const logQ = auditSearch.trim().toLowerCase();
    const visibleLogs = auditLogs.filter((log) => {
      if (auditRoleFilter !== "all" && log.user_role !== auditRoleFilter) return false;
      if (auditActionFilter !== "all" && log.action !== auditActionFilter) return false;
      if (logQ) {
        const hay = `${log.user_name || ""} ${log.user_email || ""} ${log.action || ""} ${log.resource || ""} ${log.details || ""}`.toLowerCase();
        if (!hay.includes(logQ)) return false;
      }
      return true;
    });

    const headingMap = {
      overview: ["Admin Overview", "Manage platform accounts, caregiver coverage, and audit activity."],
      users: ["User Directory", "Search and inspect registered patients, caregivers, and administrators."],
      assignments: ["Caregiver Assignments", "Balance caregiver workloads and assign every patient profile."],
      audit: ["Audit Logs", "Review system actions, inspect event details, and export CSV."],
    };
    const [titleText, subtitleText] = headingMap[subTab] || headingMap.overview;

    container.innerHTML = `
      <div class="space-y-6 ps-view-enter">
        ${
          subTab === "overview"
            ? `
          <!-- Elevated Slate-to-Teal Admin Hero -->
          <section class="ps-hero p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div class="space-y-3 min-w-0 max-w-2xl">
              <div class="text-xs font-medium text-teal-200/90">System Governance Console</div>
              <div>
                <h1 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  ${escapeHtml(titleText)}
                </h1>
                <p class="mt-1.5 text-sm text-slate-300">
                  <strong class="text-white tabular-nums">${stats.total_users ?? users.length}</strong> accounts ·
                  <strong class="text-white tabular-nums">${stats.active_medications ?? 0}</strong> active medications ·
                  <strong class="text-white tabular-nums">${auditLogs.length}</strong> recorded audit events
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2.5 pt-1">
                <button type="button" data-jump-sub="users"
                  class="px-4 py-2.5 rounded-xl ps-hero-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  ${iconSvg("users", "w-4 h-4")} User Directory
                </button>
                <button type="button" data-jump-unassigned="true"
                  class="px-3.5 py-2.5 rounded-xl ps-hero-btn-ghost text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  ${iconSvg("list", "w-4 h-4")} Assignments (${unassignedCount} open)
                </button>
                <button type="button" id="adm-hero-export"
                  class="px-3.5 py-2.5 rounded-xl ps-hero-btn-ghost text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  ${iconSvg("download", "w-4 h-4")} Export Audit CSV
                </button>
              </div>
            </div>

            <div class="flex items-center gap-5 shrink-0">
              ${renderHeroRingSvg(coveragePct, "Coverage", 116)}
              <div class="grid grid-cols-1 gap-2 text-xs min-w-[116px]">
                <button type="button" data-jump-sub="audit" class="text-left hover:opacity-80 cursor-pointer">
                  <div class="text-slate-400">Adherence</div>
                  <div class="font-display text-lg font-bold text-white tabular-nums">${stats.platform_adherence ?? 0}%</div>
                </button>
                <button type="button" data-jump-unassigned="true" class="text-left hover:opacity-80 cursor-pointer">
                  <div class="text-slate-400">Assigned</div>
                  <div class="font-display text-lg font-bold ${unassignedCount > 0 ? "text-rose-300" : "text-white"} tabular-nums">${assignedCount}/${patients.length}</div>
                </button>
              </div>
            </div>
          </section>

          <!-- Interactive Role Cards -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            ${[
              { role: "patient", label: "Patients", count: roleCounts.patient, pct: pctPatient, icon: "heart", desc: "Active self-care & monitored profiles" },
              { role: "caregiver", label: "Caregivers / Doctors", count: roleCounts.caregiver, pct: pctCaregiver, icon: "users", desc: "Manage schedules & missed-dose alerts" },
              { role: "admin", label: "Administrators", count: roleCounts.admin, pct: pctAdmin, icon: "shield", desc: "Directory, assignments & compliance logs" },
            ]
              .map(
                (r) => `
              <button type="button" data-jump-role="${r.role}"
                class="ps-card ps-card-interactive p-5 text-left space-y-3 cursor-pointer">
                <div class="flex items-start justify-between gap-3">
                  <span class="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                    ${iconSvg(r.icon, "w-5 h-5")}
                  </span>
                  <span class="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">${r.count}</span>
                </div>
                <div>
                  <div class="text-sm font-bold text-slate-900 dark:text-white">${r.label}</div>
                  <div class="text-xs text-slate-500 mt-0.5">${r.desc}</div>
                </div>
                ${renderProgressBarHtml(r.pct, r.role === "patient" ? "#0F766E" : r.role === "caregiver" ? "#334155" : "#64748B")}
              </button>
            `
              )
              .join("")}
          </div>

          <section class="ps-card p-5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-display text-base font-bold text-slate-900 dark:text-white">Recent System Activity</h2>
              <div class="flex items-center gap-3">
                <button type="button" id="adm-refresh-btn" class="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer">
                  ${iconSvg("refresh", "w-3.5 h-3.5")} Refresh
                </button>
                <button type="button" data-jump-sub="audit" class="text-xs font-semibold ps-accent-text hover:underline cursor-pointer">
                  View all logs
                </button>
              </div>
            </div>
            ${
              auditLogs.length === 0
                ? `<p class="text-xs text-slate-500 py-6 text-center">No audit events recorded yet.</p>`
                : `
                  <div class="divide-y divide-slate-100 dark:divide-slate-800">
                    ${auditLogs
                      .slice(0, 6)
                      .map(
                        (log) => `
                      <button type="button" data-jump-action="${escapeHtml(log.action)}"
                        class="w-full py-3 text-left flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-2 rounded-lg transition cursor-pointer">
                        <div class="min-w-0">
                          <span class="font-mono text-[11px] font-semibold text-slate-900 dark:text-white">${escapeHtml(log.action)}</span>
                          <span class="text-xs text-slate-500 ml-1.5">${escapeHtml(log.details || log.resource || "")}</span>
                        </div>
                        <span class="text-[11px] font-mono-tabular text-slate-400 shrink-0">${escapeHtml(formatDateTime(log.created_at))}</span>
                      </button>
                    `
                      )
                      .join("")}
                  </div>
                `
            }
          </section>
        `
            : `
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 class="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">${escapeHtml(titleText)}</h1>
              <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(subtitleText)}</p>
            </div>
            <button type="button" id="adm-refresh-btn"
              class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              ${iconSvg("refresh", "w-3.5 h-3.5")} Refresh
            </button>
          </div>
        `
        }

        ${
          subTab === "assignments"
            ? `
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <!-- Visual Caregiver Workload Sidebar -->
            <section class="lg:col-span-4 ps-card p-5 space-y-4">
              <div>
                <h2 class="font-display text-sm font-bold text-slate-900 dark:text-white">Caregiver Workload</h2>
                <p class="text-xs text-slate-500 mt-0.5">Live assigned patient counts</p>
              </div>
              <div class="space-y-3">
                ${
                  caregivers.length === 0
                    ? `<p class="text-xs text-slate-500">No caregiver accounts yet.</p>`
                    : caregivers
                        .map((cg) => {
                          const load = caregiverLoad[cg.id] || 0;
                          const pct = patients.length > 0 ? Math.round((load / patients.length) * 100) : 0;
                          return `
                            <div class="space-y-1.5">
                              <div class="flex justify-between text-xs">
                                <span class="font-semibold text-slate-900 dark:text-white">${escapeHtml(cg.name)}</span>
                                <span class="font-mono-tabular text-slate-500">${load} patient${load === 1 ? "" : "s"}</span>
                              </div>
                              ${renderProgressBarHtml(pct)}
                            </div>
                          `;
                        })
                        .join("")
                }
              </div>
            </section>

            <section class="lg:col-span-8 ps-card p-5 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="relative w-full sm:w-64">
                  <span class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">${iconSvg("search", "w-3.5 h-3.5")}</span>
                  <input id="adm-assign-search" type="search" value="${escapeHtml(assignmentSearch)}" placeholder="Search patient or caregiver..." class="ps-input !py-1.5 !pl-8 text-xs" />
                </div>
                <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                  <input type="checkbox" id="adm-unassigned-only" ${unassignedOnly ? "checked" : ""} /> Show unassigned only (${unassignedCount})
                </label>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead>
                    <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th class="py-2.5 pr-3 font-semibold">Patient</th>
                      <th class="py-2.5 pr-3 font-semibold">Condition</th>
                      <th class="py-2.5 pr-3 font-semibold">Assigned Caregiver</th>
                      <th class="py-2.5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                    ${
                      visiblePatients.length === 0
                        ? `<tr><td colspan="4" class="py-8 text-center text-slate-500">No patients match your filter.</td></tr>`
                        : visiblePatients
                            .map(
                              (p) => `
                          <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">${escapeHtml(p.full_name)}</td>
                            <td class="py-2.5 pr-3 text-slate-600 dark:text-slate-300">${escapeHtml(p.primary_condition || "General")}</td>
                            <td class="py-2.5 pr-3">
                              <select data-assign-patient="${p.id}" class="ps-input !w-auto !py-1.5 text-xs">
                                <option value="">Unassigned</option>
                                ${caregivers
                                  .map(
                                    (cg) =>
                                      `<option value="${cg.id}" ${
                                        p.caregiver_id === cg.id ? "selected" : ""
                                      }>${escapeHtml(cg.name)} (${caregiverLoad[cg.id] || 0})</option>`
                                  )
                                  .join("")}
                              </select>
                            </td>
                            <td class="py-2.5 text-right">
                              <button type="button" data-adm-inspect-record="${p.id}"
                                class="text-xs font-semibold ps-accent-text hover:underline cursor-pointer whitespace-nowrap">
                                View Record
                              </button>
                            </td>
                          </tr>
                        `
                            )
                            .join("")
                    }
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        `
            : ""
        }

        ${
          subTab === "users"
            ? `
          <section class="ps-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="ps-tab-bar">
                ${[
                  { id: "all", label: `All (${users.length})` },
                  { id: "patient", label: `Patients (${roleCounts.patient})` },
                  { id: "caregiver", label: `Caregivers (${roleCounts.caregiver})` },
                  { id: "admin", label: `Admins (${roleCounts.admin})` },
                ]
                  .map(
                    (tab) =>
                      `<button type="button" data-user-role="${tab.id}" class="ps-tab ${
                        userRoleFilter === tab.id ? "ps-tab-active" : ""
                      }">${escapeHtml(tab.label)}</button>`
                  )
                  .join("")}
              </div>
              <div class="relative w-full sm:w-64">
                <span class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">${iconSvg("search", "w-3.5 h-3.5")}</span>
                <input id="adm-user-search" type="search" value="${escapeHtml(userSearch)}" placeholder="Search name or email..." class="ps-input !py-1.5 !pl-8 text-xs" />
              </div>
            </div>

            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead>
                  <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th class="py-2.5 pr-3 font-semibold">Name</th>
                    <th class="py-2.5 pr-3 font-semibold">Email</th>
                    <th class="py-2.5 pr-3 font-semibold">Role</th>
                    <th class="py-2.5 font-semibold">Phone</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  ${
                    visibleUsers.length === 0
                      ? `<tr><td colspan="4" class="py-8 text-center text-slate-500">No users match your filter.</td></tr>`
                      : visibleUsers
                          .map((u) => {
                            const selected = selectedUserId === u.id;
                            return `
                          <tr data-inspect-user="${u.id}" class="cursor-pointer transition ${
                            selected
                              ? "bg-teal-50/60 dark:bg-teal-950/30"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          }">
                            <td class="py-3 pr-3 font-semibold text-slate-900 dark:text-white flex items-center gap-2.5">
                              <span class="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-[11px] flex items-center justify-center shrink-0">
                                ${escapeHtml((u.name || "U").slice(0, 2).toUpperCase())}
                              </span>
                              ${escapeHtml(u.name)}
                            </td>
                            <td class="py-3 pr-3 text-slate-600 dark:text-slate-300">${escapeHtml(u.email)}</td>
                            <td class="py-3 pr-3 capitalize text-slate-700 dark:text-slate-200">${escapeHtml(u.role)}</td>
                            <td class="py-3 font-mono-tabular text-slate-600 dark:text-slate-300">${escapeHtml(u.phone || "—")}</td>
                          </tr>
                        `;
                          })
                          .join("")
                  }
                </tbody>
              </table>
            </div>
          </section>
        `
            : ""
        }

        ${
          subTab === "audit"
            ? `
          <section class="ps-card p-5 space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div class="relative sm:col-span-2">
                <span class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">${iconSvg("search", "w-3.5 h-3.5")}</span>
                <input id="adm-audit-search" type="search" value="${escapeHtml(auditSearch)}" placeholder="Search user, action, or details..." class="ps-input !py-1.5 !pl-8 text-xs" />
              </div>
              <select id="adm-audit-role" class="ps-input !py-1.5 text-xs">
                <option value="all" ${auditRoleFilter === "all" ? "selected" : ""}>All Roles</option>
                <option value="patient" ${auditRoleFilter === "patient" ? "selected" : ""}>Patient</option>
                <option value="caregiver" ${auditRoleFilter === "caregiver" ? "selected" : ""}>Caregiver</option>
                <option value="admin" ${auditRoleFilter === "admin" ? "selected" : ""}>Admin</option>
              </select>
              <div class="flex gap-2">
                <select id="adm-audit-action" class="ps-input !py-1.5 text-xs flex-1">
                  <option value="all" ${auditActionFilter === "all" ? "selected" : ""}>All Actions</option>
                  ${actionOptions
                    .map(
                      (act) =>
                        `<option value="${escapeHtml(act)}" ${
                          auditActionFilter === act ? "selected" : ""
                        }>${escapeHtml(act)}</option>`
                    )
                    .join("")}
                </select>
                <button type="button" id="adm-export-audit" title="Export CSV"
                  class="px-3 rounded-xl ps-btn-primary text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0">
                  ${iconSvg("download", "w-3.5 h-3.5")} CSV
                </button>
              </div>
            </div>

            ${
              visibleLogs.length === 0
                ? `<p class="text-xs text-slate-500 py-8 text-center">No audit events match your filter.</p>`
                : `
                  <div class="overflow-x-auto max-h-[480px] overflow-y-auto">
                    <table class="w-full text-left text-xs">
                      <thead>
                        <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th class="py-2 pr-3 font-semibold">Timestamp</th>
                          <th class="py-2 pr-3 font-semibold">User</th>
                          <th class="py-2 pr-3 font-semibold">Role</th>
                          <th class="py-2 pr-3 font-semibold">Action</th>
                          <th class="py-2 font-semibold">Details</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                        ${visibleLogs
                          .map((log, idx) => {
                            const expanded = expandedLogIdx === idx;
                            return `
                          <tr data-audit-row="${idx}" class="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${expanded ? "bg-slate-50 dark:bg-slate-800/40" : ""}">
                            <td class="py-2.5 pr-3 text-slate-500 font-mono-tabular whitespace-nowrap">${escapeHtml(formatDateTime(log.created_at))}</td>
                            <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">${escapeHtml(log.user_name || log.user_email || "System")}</td>
                            <td class="py-2.5 pr-3 capitalize text-slate-600 dark:text-slate-300">${escapeHtml(log.user_role || "—")}</td>
                            <td class="py-2.5 pr-3 font-mono text-[11px] font-semibold text-slate-900 dark:text-white whitespace-nowrap">${escapeHtml(log.action)}</td>
                            <td class="py-2.5 text-slate-600 dark:text-slate-300 truncate max-w-[260px]">${escapeHtml(log.details || log.resource || "—")}</td>
                          </tr>
                          ${
                            expanded
                              ? `
                            <tr class="bg-slate-50/80 dark:bg-slate-800/30">
                              <td colspan="5" class="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                                <div class="flex flex-wrap gap-x-6 gap-y-1">
                                  <span><strong class="text-slate-900 dark:text-white">Account:</strong> ${escapeHtml(log.user_email || "—")}</span>
                                  <span><strong class="text-slate-900 dark:text-white">Resource:</strong> ${escapeHtml(log.resource || "—")}</span>
                                  <span><strong class="text-slate-900 dark:text-white">Event:</strong> <span class="font-mono">${escapeHtml(log.action || "—")}</span></span>
                                </div>
                                <div><strong class="text-slate-900 dark:text-white">Details:</strong> ${escapeHtml(log.details || "No extra details recorded.")}</div>
                              </td>
                            </tr>
                          `
                              : ""
                          }
                        `;
                          })
                          .join("")}
                      </tbody>
                    </table>
                  </div>
                `
            }
          </section>
        `
            : ""
        }
      </div>

      <!-- Slide-Over User Inspector Drawer -->
      ${
        inspectedUser
          ? `
        <div id="adm-drawer-backdrop" class="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex justify-end ps-backdrop-fade">
          <aside class="ps-drawer-panel w-full max-w-sm bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between overflow-y-auto">
            <div class="space-y-5">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3">
                  <span class="h-12 w-12 rounded-2xl bg-slate-900 dark:bg-teal-900 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                    ${escapeHtml((inspectedUser.name || "U").slice(0, 2).toUpperCase())}
                  </span>
                  <div>
                    <div class="text-xs text-teal-700 dark:text-teal-400 font-semibold capitalize">${escapeHtml(inspectedUser.role)} account</div>
                    <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">${escapeHtml(inspectedUser.name)}</h3>
                  </div>
                </div>
                <button type="button" id="adm-close-inspector" class="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">Close</button>
              </div>

              <div class="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div class="py-3 flex items-center justify-between gap-2">
                  <span class="text-slate-500 truncate">${escapeHtml(inspectedUser.email)}</span>
                  <button type="button" data-copy-email="${escapeHtml(inspectedUser.email)}"
                    class="inline-flex items-center gap-1 font-semibold ps-accent-text hover:underline shrink-0 cursor-pointer">
                    ${iconSvg("copy", "w-3.5 h-3.5")} Copy
                  </button>
                </div>
                <div class="py-3 flex justify-between gap-2">
                  <span class="text-slate-500">Phone</span>
                  <span class="font-mono-tabular font-semibold text-slate-900 dark:text-white">${escapeHtml(inspectedUser.phone || "Not set")}</span>
                </div>
              </div>

              <div class="space-y-2.5">
                <div class="text-xs font-bold text-slate-900 dark:text-white">Linked Patient Profiles (${inspectedPatients.length})</div>
                ${
                  inspectedPatients.length === 0
                    ? `<p class="text-xs text-slate-500">None assigned yet.</p>`
                    : `
                      <div class="space-y-2">
                        ${inspectedPatients
                          .map(
                            (p) => `
                          <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2 text-xs">
                            <div class="min-w-0">
                              <div class="font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(p.full_name)}</div>
                              <div class="text-[11px] text-slate-500 truncate">${escapeHtml(p.primary_condition || "General Care")}</div>
                            </div>
                            <button type="button" data-adm-inspect-record="${p.id}" class="ps-accent-text font-semibold hover:underline cursor-pointer shrink-0">View</button>
                          </div>
                        `
                          )
                          .join("")}
                      </div>
                    `
                }
              </div>
            </div>

            <button type="button" id="adm-drawer-done" class="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              Done
            </button>
          </aside>
        </div>
      `
          : ""
      }
    `;

    container.querySelector("#adm-refresh-btn")?.addEventListener("click", loadAdmin);
    container.querySelector("#adm-hero-export")?.addEventListener("click", () => exportLogs(auditLogs));

    container.querySelectorAll("[data-jump-sub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.getAttribute("data-jump-sub");
        if (next) switchSubTab(next);
      });
    });

    container.querySelectorAll("[data-jump-unassigned]").forEach((btn) => {
      btn.addEventListener("click", () => {
        unassignedOnly = unassignedCount > 0;
        switchSubTab("assignments");
      });
    });

    container.querySelectorAll("[data-jump-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        userRoleFilter = btn.getAttribute("data-jump-role") || "all";
        switchSubTab("users");
      });
    });

    container.querySelectorAll("[data-jump-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        auditActionFilter = btn.getAttribute("data-jump-action") || "all";
        switchSubTab("audit");
      });
    });

    const aSearch = /** @type {HTMLInputElement | null} */ (container.querySelector("#adm-assign-search"));
    aSearch?.addEventListener("input", () => {
      assignmentSearch = aSearch.value;
      const pos = aSearch.selectionStart ?? assignmentSearch.length;
      draw();
      const next = /** @type {HTMLInputElement | null} */ (container.querySelector("#adm-assign-search"));
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    container.querySelector("#adm-unassigned-only")?.addEventListener("change", (e) => {
      unassignedOnly = Boolean(/** @type {HTMLInputElement} */ (e.currentTarget).checked);
      draw();
    });

    container.querySelectorAll("[data-assign-patient]").forEach((sel) => {
      sel.addEventListener("change", async (e) => {
        const selectEl = /** @type {HTMLSelectElement} */ (e.currentTarget);
        const patientId = Number(selectEl.getAttribute("data-assign-patient"));
        const caregiverId = selectEl.value ? Number(selectEl.value) : null;
        try {
          await api.assignCaregiver(patientId, caregiverId);
          state.showToast("Caregiver assignment updated", "success");
          await loadAdmin();
          await state.onRefreshAll();
        } catch (err) {
          state.showToast(err?.message || "Assignment failed", "error");
        }
      });
    });

    container.querySelectorAll("[data-adm-inspect-record]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pid = Number(btn.getAttribute("data-adm-inspect-record"));
        selectedUserId = null;
        if (pid && state.onInspectPatientRecord) await state.onInspectPatientRecord(pid);
      });
    });

    container.querySelectorAll("[data-user-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        userRoleFilter = btn.getAttribute("data-user-role") || "all";
        draw();
      });
    });

    const uSearch = /** @type {HTMLInputElement | null} */ (container.querySelector("#adm-user-search"));
    uSearch?.addEventListener("input", () => {
      userSearch = uSearch.value;
      const pos = uSearch.selectionStart ?? userSearch.length;
      draw();
      const next = /** @type {HTMLInputElement | null} */ (container.querySelector("#adm-user-search"));
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    container.querySelectorAll("[data-inspect-user]").forEach((row) => {
      row.addEventListener("click", () => {
        const id = Number(row.getAttribute("data-inspect-user"));
        selectedUserId = id || null;
        draw();
      });
    });

    const closeDrawer = () => {
      selectedUserId = null;
      draw();
    };
    container.querySelector("#adm-close-inspector")?.addEventListener("click", closeDrawer);
    container.querySelector("#adm-drawer-done")?.addEventListener("click", closeDrawer);
    container.querySelector("#adm-drawer-backdrop")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeDrawer();
    });

    container.querySelectorAll("[data-copy-email]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const email = btn.getAttribute("data-copy-email") || "";
        try {
          await navigator.clipboard.writeText(email);
          state.showToast("Email copied", "success");
        } catch {
          state.showToast(email, "info");
        }
      });
    });

    const lSearch = /** @type {HTMLInputElement | null} */ (container.querySelector("#adm-audit-search"));
    lSearch?.addEventListener("input", () => {
      auditSearch = lSearch.value;
      const pos = lSearch.selectionStart ?? auditSearch.length;
      draw();
      const next = /** @type {HTMLInputElement | null} */ (container.querySelector("#adm-audit-search"));
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    container.querySelector("#adm-audit-role")?.addEventListener("change", (e) => {
      auditRoleFilter = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
      draw();
    });

    container.querySelector("#adm-audit-action")?.addEventListener("change", (e) => {
      auditActionFilter = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
      expandedLogIdx = -1;
      draw();
    });

    container.querySelectorAll("[data-audit-row]").forEach((row) => {
      row.addEventListener("click", () => {
        const idx = Number(row.getAttribute("data-audit-row"));
        expandedLogIdx = expandedLogIdx === idx ? -1 : idx;
        draw();
      });
    });

    container.querySelector("#adm-export-audit")?.addEventListener("click", () => exportLogs(visibleLogs));
  }

  loadAdmin();
}
