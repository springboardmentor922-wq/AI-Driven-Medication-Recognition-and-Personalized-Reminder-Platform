import { api } from "../api.js";
import {
  escapeHtml,
  formatTime12h,
  formatTodayLabel,
  iconSvg,
  renderDonutSvg,
  renderHeroRingSvg,
  renderProgressBarHtml,
  statusBadgeHtml,
} from "../utils.js";

const REMINDER_TEMPLATES = [
  "Friendly reminder to take your scheduled medication with water.",
  "I noticed a missed dose today — please check in when you can.",
  "Your medicine supply is running low. Please plan a refill soon.",
];

/**
 * Caregiver / Doctor Dashboard — cohesive slate-to-teal hero with cohort adherence ring,
 * Needs Attention queue, Focused Patient vs All Patients Today toggle,
 * one-click reminder template chips, and patient-scoped quick actions.
 * @param {HTMLElement} container
 * @param {{
 *   overview: any,
 *   activePatientId?: number | null,
 *   onSelectPatient: (patientId: number, targetTab?: string | null) => Promise<void>,
 *   onDoseAction: (doseId: number, action: string) => Promise<void>,
 *   onOpenAddPatient: () => void,
 *   onOpenPingModal: (patientId?: number | null) => void,
 *   onRefresh: () => Promise<void>,
 *   onNavigate: (tab: string) => void,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderCaregiverDashboard(container, state) {
  let patientFilter = "all"; // 'all' | 'attention' | 'ontrack'
  let viewMode = "focused"; // 'focused' | 'cohort'
  let search = "";
  let focusedPatientId =
    state.activePatientId || (state.overview?.patients?.[0]?.id ?? null);
  let scheduleTab = "pending"; // 'pending' | 'missed' | 'all'
  let draftMsg = "";

  function draw() {
    const ov = state.overview || {};
    const summary = ov.summary || {};
    const patients = ov.patients || [];
    const todaySchedule = ov.today_schedule || [];
    const alerts = ov.alerts || [];

    const attentionPatients = patients.filter(
      (p) => Number(p.adherence_rate || 0) < 80 || Number(p.missed_today || 0) > 0
    );
    const q = search.trim().toLowerCase();
    const visiblePatients = patients.filter((p) => {
      const rate = Number(p.adherence_rate || 0);
      const needsCare = rate < 80 || Number(p.missed_today || 0) > 0;
      if (patientFilter === "attention" && !needsCare) return false;
      if (patientFilter === "ontrack" && needsCare) return false;
      if (q) {
        const hay = `${p.full_name || ""} ${p.primary_condition || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const focused =
      patients.find((p) => p.id === focusedPatientId) ||
      visiblePatients[0] ||
      patients[0] ||
      null;
    const focusedDoses = focused
      ? todaySchedule.filter((d) => d.patient_id === focused.id)
      : [];
    const focusedAlerts = focused
      ? alerts.filter((a) => a.patient_id === focused.id)
      : [];

    const filteredDoses = focusedDoses.filter((d) => {
      if (scheduleTab === "pending") return d.status === "pending" || d.status === "snoozed";
      if (scheduleTab === "missed") return d.status === "missed";
      return true;
    });

    const cohortDoses = todaySchedule.filter((d) => {
      if (scheduleTab === "pending") return d.status === "pending" || d.status === "snoozed";
      if (scheduleTab === "missed") return d.status === "missed";
      return true;
    });

    container.innerHTML = `
      <div class="space-y-6 ps-view-enter">
        <!-- Elevated Slate-to-Teal Clinical Hero -->
        <section class="ps-hero p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div class="space-y-3 min-w-0 max-w-2xl">
            <div class="text-xs font-medium text-teal-200/90">
              ${escapeHtml(formatTodayLabel())} · Caregiver Monitoring Desk
            </div>
            <div>
              <h1 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Caregiver Overview
              </h1>
              <p class="mt-1.5 text-sm text-slate-300">
                Monitoring <strong class="text-white tabular-nums">${summary.assigned_patients ?? patients.length}</strong> assigned patient${(summary.assigned_patients ?? patients.length) === 1 ? "" : "s"} ·
                <strong class="text-white tabular-nums">${summary.doses_taken_today ?? 0}</strong> taken today ·
                <strong class="${(summary.doses_missed_today ?? 0) > 0 ? "text-rose-300" : "text-white"} tabular-nums">${summary.doses_missed_today ?? 0}</strong> missed
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2.5 pt-1">
              <button type="button" id="cg-add-patient-btn"
                class="px-4 py-2.5 rounded-xl ps-hero-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                ${iconSvg("plus", "w-4 h-4")} Add Patient
              </button>
              <button type="button" id="cg-hero-ping"
                class="px-3.5 py-2.5 rounded-xl ps-hero-btn-ghost text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                ${iconSvg("send", "w-4 h-4")} Send Reminder
              </button>
              <button type="button" id="cg-open-alerts"
                class="px-3.5 py-2.5 rounded-xl ps-hero-btn-ghost text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                ${iconSvg("bell", "w-4 h-4")} Alerts (${alerts.length})
              </button>
            </div>
          </div>

          <div class="flex items-center gap-5 shrink-0">
            ${renderHeroRingSvg(summary.adherence_rate ?? 0, "Cohort 14d", 116)}
            <div class="grid grid-cols-1 gap-2 text-xs min-w-[116px]">
              <button type="button" data-quick-missed="true" class="text-left hover:opacity-80 cursor-pointer">
                <div class="text-slate-400">Need Care</div>
                <div class="font-display text-lg font-bold ${attentionPatients.length > 0 ? "text-rose-300" : "text-white"} tabular-nums">${attentionPatients.length}</div>
              </button>
              <button type="button" id="cg-kpi-alerts" class="text-left hover:opacity-80 cursor-pointer">
                <div class="text-slate-400">Refill Alerts</div>
                <div class="font-display text-lg font-bold text-white tabular-nums">${summary.refill_alerts ?? 0}</div>
              </button>
            </div>
          </div>
        </section>

        <!-- Mode Toggle & Attention Bar -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="ps-tab-bar">
            <button type="button" data-cg-mode="focused" class="ps-tab ${viewMode === "focused" ? "ps-tab-active" : ""}">Focused Patient</button>
            <button type="button" data-cg-mode="cohort" class="ps-tab ${viewMode === "cohort" ? "ps-tab-active" : ""}">All Patients Today (${todaySchedule.length})</button>
          </div>

          ${
            attentionPatients.length > 0
              ? `
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="font-semibold text-rose-700 dark:text-rose-400">Needs follow-up:</span>
              ${attentionPatients
                .slice(0, 3)
                .map(
                  (ap) => `
                <button type="button" data-jump-attention="${ap.id}"
                  class="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer">
                  ${escapeHtml(ap.full_name)} · ${Math.round(ap.adherence_rate || 0)}%
                </button>
              `
                )
                .join("")}
            </div>
          `
              : `<span class="text-xs font-semibold text-teal-700 dark:text-teal-400">All assigned patients are on track</span>`
          }
        </div>

        ${
          viewMode === "cohort"
            ? `
          <section class="ps-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">All Assigned Patients · Today's Rounds</h3>
                <p class="text-xs text-slate-500 mt-0.5">Live medication tracking across your roster.</p>
              </div>
              <div class="ps-tab-bar">
                <button type="button" data-cg-stab="pending" class="ps-tab ${scheduleTab === "pending" ? "ps-tab-active" : ""}">Pending</button>
                <button type="button" data-cg-stab="missed" class="ps-tab ${scheduleTab === "missed" ? "ps-tab-active" : ""}">Missed</button>
                <button type="button" data-cg-stab="all" class="ps-tab ${scheduleTab === "all" ? "ps-tab-active" : ""}">All (${todaySchedule.length})</button>
              </div>
            </div>
            ${
              cohortDoses.length === 0
                ? `<div class="py-10 text-center text-xs text-slate-500">No doses match this filter today.</div>`
                : `
                  <div class="overflow-x-auto">
                    <table class="w-full text-left text-xs">
                      <thead>
                        <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th class="py-2.5 pr-3 font-semibold">Patient</th>
                          <th class="py-2.5 pr-3 font-semibold">Medicine</th>
                          <th class="py-2.5 pr-3 font-semibold">Time</th>
                          <th class="py-2.5 pr-3 font-semibold">Status</th>
                          <th class="py-2.5 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                        ${cohortDoses
                          .map(
                            (dose) => `
                          <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td class="py-2.5 pr-3">
                              <button type="button" data-jump-attention="${dose.patient_id}" class="font-semibold text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer">
                                ${escapeHtml(dose.patient_name || "Patient")}
                              </button>
                            </td>
                            <td class="py-2.5 pr-3 text-slate-700 dark:text-slate-300">${escapeHtml(dose.medication_name)} <span class="text-slate-400">${escapeHtml(dose.dosage)}</span></td>
                            <td class="py-2.5 pr-3 font-mono-tabular text-slate-600 dark:text-slate-300">${escapeHtml(formatTime12h(dose.scheduled_time))}</td>
                            <td class="py-2.5 pr-3">${statusBadgeHtml(dose.status)}</td>
                            <td class="py-2.5 text-right whitespace-nowrap space-x-1.5">
                              ${
                                dose.status === "pending" || dose.status === "snoozed"
                                  ? `
                                <button type="button" data-cg-dose="${dose.id}" data-cg-action="taken" class="px-2.5 py-1 rounded-lg ps-btn-primary text-xs font-semibold cursor-pointer">Taken</button>
                                <button type="button" data-cg-dose="${dose.id}" data-cg-action="missed" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 dark:text-rose-400 cursor-pointer">Missed</button>
                              `
                                  : `<button type="button" data-cg-dose="${dose.id}" data-cg-action="pending" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">Undo</button>`
                              }
                            </td>
                          </tr>
                        `
                          )
                          .join("")}
                      </tbody>
                    </table>
                  </div>
                `
            }
          </section>
        `
            : `
          <!-- Master-Detail Patient Desk -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section class="lg:col-span-5 ps-card p-5 space-y-3.5">
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Assigned Patients</h3>
                <span class="text-xs text-slate-500 tabular-nums">${visiblePatients.length} shown</span>
              </div>

              <div class="relative">
                <span class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">
                  ${iconSvg("search", "w-3.5 h-3.5")}
                </span>
                <input id="cg-roster-search" type="search" value="${escapeHtml(search)}"
                  placeholder="Search name or condition..." class="ps-input !py-1.5 !pl-8 text-xs" />
              </div>

              <div class="ps-tab-bar w-full grid grid-cols-3">
                <button type="button" data-pat-filter="all" class="ps-tab text-center ${patientFilter === "all" ? "ps-tab-active" : ""}">All</button>
                <button type="button" data-pat-filter="attention" class="ps-tab text-center ${patientFilter === "attention" ? "ps-tab-active" : ""}">Care (${attentionPatients.length})</button>
                <button type="button" data-pat-filter="ontrack" class="ps-tab text-center ${patientFilter === "ontrack" ? "ps-tab-active" : ""}">On Track</button>
              </div>

              ${
                visiblePatients.length === 0
                  ? `<p class="text-xs text-slate-500 py-8 text-center">No matching patients.</p>`
                  : `
                    <div class="space-y-2 max-h-[440px] overflow-y-auto pr-1">
                      ${visiblePatients
                        .map((pat) => {
                          const selected = focused && pat.id === focused.id;
                          const rate = Math.round(pat.adherence_rate || 0);
                          const missed = Number(pat.missed_today || 0);
                          return `
                          <button type="button" data-focus-patient="${pat.id}"
                            class="w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                              selected
                                ? "border-teal-500 bg-teal-50/60 dark:bg-teal-950/35 shadow-xs"
                                : "border-slate-200 dark:border-slate-800 hover:border-teal-300 dark:hover:border-teal-700"
                            }">
                            <div class="flex items-center justify-between gap-3 mb-2">
                              <div class="flex items-center gap-2.5 min-w-0">
                                <span class="h-9 w-9 rounded-full ${
                                  selected
                                    ? "bg-teal-600 text-white"
                                    : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                                } font-display font-bold text-xs flex items-center justify-center shrink-0">
                                  ${escapeHtml((pat.full_name || "P").slice(0, 2).toUpperCase())}
                                </span>
                                <div class="min-w-0">
                                  <div class="text-sm font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(pat.full_name)}</div>
                                  <div class="text-xs text-slate-500 truncate">${pat.age ? `Age ${pat.age} · ` : ""}${escapeHtml(pat.primary_condition || "General")}</div>
                                </div>
                              </div>
                              <div class="text-right shrink-0">
                                <span class="font-mono-tabular text-xs font-bold ${rate < 80 ? "text-rose-600 dark:text-rose-400" : "text-teal-700 dark:text-teal-400"}">${rate}%</span>
                                ${missed > 0 ? `<div class="text-[10px] font-semibold text-rose-600 dark:text-rose-400">${missed} missed</div>` : ""}
                              </div>
                            </div>
                            ${renderProgressBarHtml(rate, rate < 80 ? "#DC2626" : "#0F766E")}
                          </button>
                        `;
                        })
                        .join("")}
                    </div>
                  `
              }
            </section>

            <section class="lg:col-span-7 ps-card p-5 space-y-5">
              ${
                !focused
                  ? `<div class="py-16 text-center text-sm text-slate-500">Select a patient from the list to view today's doses and send reminders.</div>`
                  : `
                    <div class="space-y-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                      <div class="flex flex-wrap items-center justify-between gap-3">
                        <div class="flex items-center gap-3.5">
                          <span class="h-12 w-12 rounded-2xl bg-slate-900 dark:bg-teal-900 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                            ${escapeHtml((focused.full_name || "P").slice(0, 2).toUpperCase())}
                          </span>
                          <div>
                            <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">${escapeHtml(focused.full_name)}</h3>
                            <p class="text-xs text-slate-500 tabular-nums">
                              ${focused.age ? `Age ${focused.age} · ` : ""}${escapeHtml(focused.primary_condition || "General Care")} · ${Math.round(focused.adherence_rate || 0)}% adherence
                            </p>
                          </div>
                        </div>
                        <button type="button" id="cg-detail-ping"
                          class="px-3.5 py-2 rounded-xl ps-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                          ${iconSvg("send", "w-3.5 h-3.5")} Send Reminder
                        </button>
                      </div>

                      <!-- Patient Record Quick Launch -->
                      <div class="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        ${[
                          { target: "pillbox", icon: "clock", label: "Rounds" },
                          { target: "medicines", icon: "pill", label: "Medicines" },
                          { target: "conditions", icon: "list", label: "Condition" },
                          { target: "schedule", icon: "calendar", label: "Schedule" },
                          { target: "ocr", icon: "upload", label: "Scan Rx" },
                          { target: "analytics", icon: "chart", label: "Reports" },
                        ]
                          .map(
                            (a) => `
                          <button type="button" data-open-record="${focused.id}" data-target="${a.target}"
                            class="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex flex-col items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-400 hover:text-teal-700 dark:hover:text-teal-300 transition cursor-pointer">
                            ${iconSvg(a.icon, "w-4 h-4")}
                            <span>${escapeHtml(a.label)}</span>
                          </button>
                        `
                          )
                          .join("")}
                      </div>
                    </div>

                    <div class="space-y-3">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <h4 class="text-xs font-bold text-slate-900 dark:text-white">Today's Doses</h4>
                        <div class="ps-tab-bar">
                          <button type="button" data-cg-stab="pending" class="ps-tab ${scheduleTab === "pending" ? "ps-tab-active" : ""}">Pending</button>
                          <button type="button" data-cg-stab="missed" class="ps-tab ${scheduleTab === "missed" ? "ps-tab-active" : ""}">Missed</button>
                          <button type="button" data-cg-stab="all" class="ps-tab ${scheduleTab === "all" ? "ps-tab-active" : ""}">All (${focusedDoses.length})</button>
                        </div>
                      </div>

                      ${
                        filteredDoses.length === 0
                          ? `<p class="text-xs text-slate-500 py-5 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">No doses in this filter today.</p>`
                          : `
                            <div class="divide-y divide-slate-100 dark:divide-slate-800">
                              ${filteredDoses
                                .map(
                                  (dose) => `
                                <div class="py-2.5 flex flex-wrap items-center justify-between gap-2">
                                  <div class="min-w-0">
                                    <div class="text-sm font-semibold text-slate-900 dark:text-white">${escapeHtml(dose.medication_name)} <span class="font-normal text-slate-500">${escapeHtml(dose.dosage)}</span></div>
                                    <div class="text-xs text-slate-500 tabular-nums">${escapeHtml(formatTime12h(dose.scheduled_time))}</div>
                                  </div>
                                  <div class="flex items-center gap-2 shrink-0">
                                    ${statusBadgeHtml(dose.status)}
                                    ${
                                      dose.status === "pending" || dose.status === "snoozed"
                                        ? `
                                      <button type="button" data-cg-dose="${dose.id}" data-cg-action="taken" class="px-2.5 py-1 rounded-lg ps-btn-primary text-xs font-semibold cursor-pointer">Taken</button>
                                      <button type="button" data-cg-dose="${dose.id}" data-cg-action="missed" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 dark:text-rose-400 cursor-pointer">Missed</button>
                                    `
                                        : `<button type="button" data-cg-dose="${dose.id}" data-cg-action="pending" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">Undo</button>`
                                    }
                                  </div>
                                </div>
                              `
                                )
                                .join("")}
                            </div>
                          `
                      }
                    </div>

                    <div class="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <h4 class="text-xs font-bold text-slate-900 dark:text-white">Open Alerts (${focusedAlerts.length})</h4>
                      ${
                        focusedAlerts.length === 0
                          ? `<p class="text-xs text-slate-500">No open alerts for ${escapeHtml(focused.full_name)}.</p>`
                          : `
                            <div class="divide-y divide-slate-100 dark:divide-slate-800">
                              ${focusedAlerts
                                .slice(0, 4)
                                .map(
                                  (a) => `
                                <div class="py-2 flex items-start justify-between gap-3">
                                  <div class="min-w-0">
                                    <div class="text-xs font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(a.title)}</div>
                                    <div class="text-xs text-slate-500 truncate">${escapeHtml(a.message)}</div>
                                  </div>
                                  <button type="button" data-ack-alert="${a.id}"
                                    class="text-xs font-semibold ps-accent-text hover:underline shrink-0 cursor-pointer">
                                    Acknowledge
                                  </button>
                                </div>
                              `
                                )
                                .join("")}
                            </div>
                          `
                      }
                    </div>

                    <form id="cg-inline-ping-form" class="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <label class="text-xs font-bold text-slate-900 dark:text-white" for="cg-inline-msg">
                          Quick reminder to ${escapeHtml(focused.full_name)}
                        </label>
                        <div class="flex flex-wrap gap-1.5">
                          ${REMINDER_TEMPLATES.map(
                            (tpl, idx) => `
                            <button type="button" data-tpl-idx="${idx}"
                              class="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950 dark:hover:text-teal-300 cursor-pointer">
                              ${idx === 0 ? "Friendly ping" : idx === 1 ? "Missed dose" : "Refill soon"}
                            </button>
                          `
                          ).join("")}
                        </div>
                      </div>
                      <div class="flex flex-col sm:flex-row gap-2">
                        <input id="cg-inline-msg" name="message" required value="${escapeHtml(draftMsg)}"
                          placeholder="Write a message or click a preset above..."
                          class="ps-input !py-2 text-xs flex-1" />
                        <select name="channel" class="ps-input !w-auto !py-2 text-xs">
                          <option value="push">Push</option>
                          <option value="sms">SMS</option>
                          <option value="email">Email</option>
                        </select>
                        <button type="submit" class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold whitespace-nowrap cursor-pointer">
                          Send
                        </button>
                      </div>
                    </form>
                  `
              }
            </section>
          </div>
        `
        }

        <!-- Bottom Cohort Metrics Card -->
        <section class="ps-card p-5">
          <div class="flex flex-col sm:flex-row items-center gap-6">
            <div class="shrink-0">${renderDonutSvg(summary.adherence_rate ?? 0, 128, null, "14d cohort")}</div>
            <div class="flex-1 w-full grid grid-cols-3 gap-4 text-center sm:text-left">
              <div>
                <div class="text-xs text-slate-500">Taken (14d)</div>
                <div class="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">${summary.taken_14d ?? 0}</div>
              </div>
              <div>
                <div class="text-xs text-slate-500">Missed (14d)</div>
                <div class="font-display text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">${summary.missed_14d ?? 0}</div>
              </div>
              <div>
                <div class="text-xs text-slate-500">Total Logged</div>
                <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">${summary.total_14d ?? 0}</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    `;

    const rSearch = /** @type {HTMLInputElement | null} */ (container.querySelector("#cg-roster-search"));
    rSearch?.addEventListener("input", () => {
      search = rSearch.value;
      const pos = rSearch.selectionStart ?? search.length;
      draw();
      const next = /** @type {HTMLInputElement | null} */ (container.querySelector("#cg-roster-search"));
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });
    container.querySelectorAll("[data-tpl-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-tpl-idx"));
        draftMsg = REMINDER_TEMPLATES[idx] || "";
        const input = /** @type {HTMLInputElement | null} */ (container.querySelector("#cg-inline-msg"));
        if (input) {
          input.value = draftMsg;
          input.focus();
        }
      });
    });
    container.querySelectorAll("[data-cg-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewMode = btn.getAttribute("data-cg-mode") || "focused";
        draw();
      });
    });
    container.querySelector("[data-quick-missed]")?.addEventListener("click", () => {
      viewMode = "cohort";
      scheduleTab = "missed";
      draw();
    });
    container.querySelector("#cg-kpi-alerts")?.addEventListener("click", () => {
      state.onNavigate("alerts");
    });
    container.querySelectorAll("[data-jump-attention]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.getAttribute("data-jump-attention"));
        if (pid) {
          focusedPatientId = pid;
          viewMode = "focused";
          draw();
        }
      });
    });
    container.querySelectorAll("[data-pat-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        patientFilter = btn.getAttribute("data-pat-filter") || "all";
        viewMode = "focused";
        draw();
      });
    });
    container.querySelectorAll("[data-focus-patient]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.getAttribute("data-focus-patient"));
        if (pid) {
          focusedPatientId = pid;
          draftMsg = "";
          draw();
        }
      });
    });
    container.querySelectorAll("[data-cg-stab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        scheduleTab = btn.getAttribute("data-cg-stab") || "pending";
        draw();
      });
    });
    container.querySelectorAll("[data-open-record]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pid = Number(btn.getAttribute("data-open-record"));
        const target = btn.getAttribute("data-target") || "pillbox";
        if (pid) await state.onSelectPatient(pid, target);
      });
    });
    container.querySelector("#cg-detail-ping")?.addEventListener("click", () => {
      state.onOpenPingModal(focused?.id || null);
    });
    container.querySelector("#cg-hero-ping")?.addEventListener("click", () => {
      state.onOpenPingModal(focused?.id || null);
    });
    container.querySelector("#cg-open-alerts")?.addEventListener("click", () => {
      state.onNavigate("alerts");
    });
    container.querySelector("#cg-add-patient-btn")?.addEventListener("click", () => {
      state.onOpenAddPatient();
    });
    container.querySelectorAll("[data-cg-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-cg-dose"));
        const action = btn.getAttribute("data-cg-action");
        if (id && action) await state.onDoseAction(id, action);
      });
    });
    container.querySelectorAll("[data-ack-alert]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-ack-alert"));
        if (!id) return;
        try {
          await api.markNotificationRead(id);
          state.showToast("Alert acknowledged", "success");
          await state.onRefresh();
        } catch (err) {
          state.showToast(err?.message || "Could not acknowledge alert", "error");
        }
      });
    });
    container.querySelector("#cg-inline-ping-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!focused) return;
      const form = /** @type {HTMLFormElement} */ (e.currentTarget);
      const fd = new FormData(form);
      try {
        await api.sendReminderPing({
          patient_id: focused.id,
          channel: String(fd.get("channel") || "push"),
          message: String(fd.get("message") || "").trim(),
        });
        state.showToast(`Reminder sent to ${focused.full_name}`, "success");
        draftMsg = "";
        form.reset();
        await state.onRefresh();
      } catch (err) {
        state.showToast(err?.message || "Failed to send reminder", "error");
      }
    });
  }

  draw();
}
