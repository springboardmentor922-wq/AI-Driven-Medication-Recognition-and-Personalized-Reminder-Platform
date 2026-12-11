import { escapeHtml, formatTime12h, formatTodayLabel, iconSvg, renderDonutSvg, statusBadgeHtml } from "../utils.js";

/**
 * Caregiver Dashboard View (multi-patient clinical monitoring).
 * @param {HTMLElement} container
 * @param {{
 *   overview: any,
 *   onSelectPatient: (patientId: number, targetTab?: string) => void,
 *   onDoseAction: (doseId: number, action: string) => Promise<void>,
 *   onOpenAddPatient: () => void,
 *   onNavigate: (tab: string) => void,
 * }} state
 */
export function renderCaregiverDashboard(container, state) {
  let scheduleFilter = "all"; // 'all' | 'pending' | 'taken'

  function draw() {
    const ov = state.overview || {};
    const summary = ov.summary || {};
    const patients = ov.patients || [];
    const todaySchedule = ov.today_schedule || [];
    const alerts = ov.alerts || [];

    const filteredSchedule = todaySchedule.filter((item) => {
      if (scheduleFilter === "pending") {
        return item.status === "pending" || item.status === "snoozed";
      }
      if (scheduleFilter === "taken") {
        return item.status === "taken";
      }
      return true;
    });

    const pendingCount = todaySchedule.filter(
      (d) => d.status === "pending" || d.status === "snoozed"
    ).length;
    const takenCount = todaySchedule.filter((d) => d.status === "taken").length;

    container.innerHTML = `
      <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Caregiver Dashboard</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Monitor your assigned patients, medication schedules, adherence, and alerts.
            </p>
          </div>
          <button type="button" id="cg-add-patient-btn"
            class="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            ${iconSvg("plus", "w-4 h-4")} Add Assigned Patient
          </button>
        </div>

        <!-- 4 KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div class="ps-card p-4 flex items-center gap-3.5 bg-sky-50/60 dark:bg-slate-900">
            <div class="h-11 w-11 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              ${iconSvg("users", "w-5 h-5")}
            </div>
            <div>
              <div class="text-xs font-medium text-slate-600 dark:text-slate-400">Assigned Patients</div>
              <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">${summary.assigned_patients ?? 0}</div>
            </div>
          </div>

          <div class="ps-card p-4 flex items-center gap-3.5 bg-emerald-50/50 dark:bg-slate-900">
            <div class="h-11 w-11 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              ${iconSvg("checkCircle", "w-5 h-5")}
            </div>
            <div>
              <div class="text-xs font-medium text-slate-600 dark:text-slate-400">Doses Taken Today</div>
              <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">${summary.doses_taken_today ?? 0}</div>
            </div>
          </div>

          <div class="ps-card p-4 flex items-center gap-3.5 bg-amber-50/60 dark:bg-slate-900">
            <div class="h-11 w-11 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              ${iconSvg("alert", "w-5 h-5")}
            </div>
            <div>
              <div class="text-xs font-medium text-slate-600 dark:text-slate-400">Missed Doses</div>
              <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">${summary.doses_missed_today ?? 0}</div>
            </div>
          </div>

          <div class="ps-card p-4 flex items-center gap-3.5 bg-violet-50/50 dark:bg-slate-900">
            <div class="h-11 w-11 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
              ${iconSvg("pill", "w-5 h-5")}
            </div>
            <div>
              <div class="text-xs font-medium text-slate-600 dark:text-slate-400">Refill Alerts</div>
              <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">${summary.refill_alerts ?? 0}</div>
            </div>
          </div>
        </div>

        <!-- Middle Row: My Assigned Patients + Today's Schedule -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section class="lg:col-span-5 ps-card p-5">
            <div class="flex items-center justify-between gap-2 mb-4">
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">My Assigned Patients</h3>
              <span class="text-xs font-medium text-slate-500">${patients.length} active</span>
            </div>

            ${
              patients.length === 0
                ? `<p class="text-sm text-slate-500 py-6 text-center">No patients assigned yet. Click "+ Add Assigned Patient" above.</p>`
                : `
                  <div class="space-y-2.5">
                    ${patients
                      .map(
                        (pat) => `
                      <button type="button" data-select-patient="${pat.id}"
                        class="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3 hover:border-teal-500 transition cursor-pointer">
                        <div class="flex items-center gap-3 min-w-0">
                          <div class="h-10 w-10 rounded-full bg-teal-700 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                            ${escapeHtml((pat.full_name || "P").slice(0, 2).toUpperCase())}
                          </div>
                          <div class="min-w-0">
                            <div class="font-semibold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(pat.full_name)}</div>
                            <div class="text-xs text-slate-500 dark:text-slate-400 truncate">
                              ${pat.age ? `Age: ${pat.age} · ` : ""}${escapeHtml(pat.primary_condition || "General Care")}
                            </div>
                          </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                          <span class="text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">${Math.round(pat.adherence_rate || 0)}%</span>
                          <span class="text-slate-400">${iconSvg("chevronRight", "w-4 h-4")}</span>
                        </div>
                      </button>
                    `
                      )
                      .join("")}
                  </div>
                `
            }
          </section>

          <section class="lg:col-span-7 ps-card p-5">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div class="flex items-center gap-2">
                <span class="text-teal-700 dark:text-teal-400">${iconSvg("calendar", "w-5 h-5")}</span>
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Today's Medication Schedule</h3>
              </div>
              <span class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(formatTodayLabel())}</span>
            </div>

            <div class="flex flex-wrap gap-2 mb-4">
              <button type="button" data-cg-filter="all"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  scheduleFilter === "all"
                    ? "bg-teal-700 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }">
                All Patients (${todaySchedule.length})
              </button>
              <button type="button" data-cg-filter="pending"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  scheduleFilter === "pending"
                    ? "bg-teal-700 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }">
                Pending (${pendingCount})
              </button>
              <button type="button" data-cg-filter="taken"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  scheduleFilter === "taken"
                    ? "bg-teal-700 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }">
                Taken (${takenCount})
              </button>
            </div>

            ${
              filteredSchedule.length === 0
                ? `<p class="text-sm text-slate-500 py-8 text-center">No matching doses for this filter today.</p>`
                : `
                  <div class="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    ${filteredSchedule
                      .map(
                        (dose) => `
                      <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3">
                        <div class="min-w-0">
                          <div class="font-semibold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(dose.patient_name)}</div>
                          <div class="text-xs text-slate-500 dark:text-slate-400">
                            ${escapeHtml(dose.medication_name)} · ${escapeHtml(dose.dosage)}
                          </div>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-mono-tabular text-slate-700 dark:text-slate-200">
                            ${escapeHtml(formatTime12h(dose.scheduled_time))}
                          </span>
                          ${statusBadgeHtml(dose.status)}
                          ${
                            dose.status === "pending" || dose.status === "snoozed"
                              ? `
                            <button type="button" data-cg-dose="${dose.id}" data-cg-action="taken"
                              class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
                              Taken
                            </button>
                            <button type="button" data-cg-dose="${dose.id}" data-cg-action="missed"
                              class="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer">
                              Missed
                            </button>
                          `
                              : `
                            <button type="button" data-cg-dose="${dose.id}" data-cg-action="pending"
                              class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium cursor-pointer">
                              Undo
                            </button>
                          `
                          }
                        </div>
                      </div>
                    `
                      )
                      .join("")}
                  </div>
                `
            }
          </section>
        </div>

        <!-- Bottom Row: Cohort Adherence + Alerts & Reminders -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section class="lg:col-span-5 ps-card p-5">
            <div class="flex items-center gap-2 mb-4">
              <span class="text-teal-700 dark:text-teal-400">${iconSvg("chart", "w-5 h-5")}</span>
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Medication Adherence (14 Days)</h3>
            </div>
            <div class="flex flex-col sm:flex-row items-center gap-5">
              <div class="shrink-0">
                ${renderDonutSvg(summary.adherence_rate ?? 0, 148)}
              </div>
              <div class="flex-1 w-full space-y-2.5">
                <div class="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between">
                  <span class="text-xs font-medium text-slate-600 dark:text-slate-300">Doses Taken</span>
                  <span class="font-display font-bold text-sm text-slate-900 dark:text-white tabular-nums">${summary.taken_14d ?? 0}</span>
                </div>
                <div class="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between">
                  <span class="text-xs font-medium text-slate-600 dark:text-slate-300">Doses Missed</span>
                  <span class="font-display font-bold text-sm text-slate-900 dark:text-white tabular-nums">${summary.missed_14d ?? 0}</span>
                </div>
                <div class="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between">
                  <span class="text-xs font-medium text-slate-600 dark:text-slate-300">Total Logged</span>
                  <span class="font-display font-bold text-sm text-slate-900 dark:text-white tabular-nums">${summary.total_14d ?? 0}</span>
                </div>
              </div>
            </div>
          </section>

          <section class="lg:col-span-7 ps-card p-5">
            <div class="flex items-center justify-between gap-2 mb-4">
              <div class="flex items-center gap-2">
                <span class="text-amber-600">${iconSvg("bell", "w-5 h-5")}</span>
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Alerts &amp; Reminders</h3>
              </div>
              <button type="button" id="cg-open-alerts-btn" class="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer">
                Alert Settings &amp; Dispatch
              </button>
            </div>

            ${
              alerts.length === 0
                ? `<p class="text-sm text-slate-500 py-6 text-center">No active missed-dose or refill alerts across your assigned patients.</p>`
                : `
                  <div class="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                    ${alerts
                      .slice(0, 5)
                      .map((a) => {
                        const isMissed = a.alert_type === "missed_dose";
                        return `
                          <div class="rounded-xl border ${
                            isMissed
                              ? "border-rose-200 bg-rose-50/70 dark:border-rose-900/50 dark:bg-rose-950/30"
                              : "border-amber-200 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/30"
                          } p-3 flex items-center justify-between gap-3">
                            <div class="min-w-0">
                              <div class="font-semibold text-xs text-slate-900 dark:text-white truncate">${escapeHtml(a.title)}</div>
                              <div class="text-xs text-slate-600 dark:text-slate-300 truncate">${escapeHtml(a.message)}</div>
                            </div>
                            <button type="button" data-alert-patient="${a.patient_id}"
                              class="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 shrink-0 cursor-pointer">
                              View
                            </button>
                          </div>
                        `;
                      })
                      .join("")}
                  </div>
                `
            }
          </section>
        </div>
      </div>
    `;

    container.querySelector("#cg-add-patient-btn")?.addEventListener("click", () => {
      state.onOpenAddPatient();
    });
    container.querySelector("#cg-open-alerts-btn")?.addEventListener("click", () => {
      state.onNavigate("alerts");
    });

    container.querySelectorAll("[data-select-patient]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.getAttribute("data-select-patient"));
        if (pid) state.onSelectPatient(pid, "pillbox");
      });
    });

    container.querySelectorAll("[data-alert-patient]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.getAttribute("data-alert-patient"));
        if (pid) state.onSelectPatient(pid, "alerts");
      });
    });

    container.querySelectorAll("[data-cg-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        scheduleFilter = btn.getAttribute("data-cg-filter") || "all";
        draw();
      });
    });

    container.querySelectorAll("[data-cg-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-cg-dose"));
        const action = btn.getAttribute("data-cg-action");
        if (id && action) await state.onDoseAction(id, action);
      });
    });
  }

  draw();
}
