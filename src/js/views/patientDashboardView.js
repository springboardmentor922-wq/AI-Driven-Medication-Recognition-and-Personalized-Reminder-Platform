import { escapeHtml, formatTime12h, formatTodayLabel, iconSvg, renderDonutSvg, statusBadgeHtml } from "../utils.js";

/**
 * Patient Dashboard View (strictly patient-focused: no caregiver alert settings or patient switcher).
 * @param {HTMLElement} container
 * @param {{
 *   user: any,
 *   medications: any[],
 *   todayDoses: any[],
 *   analytics: any,
 *   onDoseAction: (doseId: number, action: string) => Promise<void>,
 *   onNavigate: (tab: string) => void,
 *   onRefillMed: (medId: number) => Promise<void>,
 * }} state
 */
export function renderPatientDashboard(container, state) {
  const { medications, todayDoses, analytics } = state;

  const activeMeds = medications.filter((m) => m.is_active !== false);
  const totalMeds = activeMeds.length;
  const totalToday = todayDoses.length;
  const takenToday = todayDoses.filter((d) => d.status === "taken").length;
  const missedToday = todayDoses.filter((d) => d.status === "missed").length;

  const adhRate = analytics?.adherence_rate ?? 0;
  const takenTotal = analytics?.taken_count ?? takenToday;
  const missedTotal = analytics?.missed_count ?? missedToday;
  const totalCompleted = takenTotal + missedTotal;

  const lowOrWatchMeds = [...activeMeds]
    .sort(
      (a, b) =>
        (a.refill_prediction?.days_remaining ?? 99) -
        (b.refill_prediction?.days_remaining ?? 99)
    )
    .slice(0, 4);

  container.innerHTML = `
    <div class="space-y-6">
      <div>
        <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Patient Dashboard</h2>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          Manage your medicines, daily schedule, reminders, and adherence progress.
        </p>
      </div>

      <!-- 4 KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div class="ps-card p-4 flex items-center gap-3.5 bg-sky-50/60 dark:bg-slate-900">
          <div class="h-11 w-11 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
            ${iconSvg("pill", "w-5 h-5")}
          </div>
          <div>
            <div class="text-xs font-medium text-slate-600 dark:text-slate-400">Total Medicines</div>
            <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">${totalMeds}</div>
          </div>
        </div>

        <div class="ps-card p-4 flex items-center gap-3.5 bg-emerald-50/50 dark:bg-slate-900">
          <div class="h-11 w-11 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            ${iconSvg("calendar", "w-5 h-5")}
          </div>
          <div>
            <div class="text-xs font-medium text-slate-600 dark:text-slate-400">Today's Doses</div>
            <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">${totalToday}</div>
          </div>
        </div>

        <div class="ps-card p-4 flex items-center gap-3.5 bg-teal-50/50 dark:bg-slate-900">
          <div class="h-11 w-11 rounded-xl bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            ${iconSvg("checkCircle", "w-5 h-5")}
          </div>
          <div>
            <div class="text-xs font-medium text-slate-600 dark:text-slate-400">Doses Taken</div>
            <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">${takenToday}</div>
          </div>
        </div>

        <div class="ps-card p-4 flex items-center gap-3.5 bg-rose-50/50 dark:bg-slate-900">
          <div class="h-11 w-11 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
            ${iconSvg("xCircle", "w-5 h-5")}
          </div>
          <div>
            <div class="text-xs font-medium text-slate-600 dark:text-slate-400">Doses Missed</div>
            <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">${missedToday}</div>
          </div>
        </div>
      </div>

      <!-- Main Row: Today's Medication Schedule + Medication Adherence -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section class="lg:col-span-7 ps-card p-5">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div class="flex items-center gap-2">
              <span class="text-teal-700 dark:text-teal-400">${iconSvg("calendar", "w-5 h-5")}</span>
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Today's Medication Schedule</h3>
            </div>
            <span class="text-xs font-medium text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1">
              ${escapeHtml(formatTodayLabel())}
            </span>
          </div>

          ${
            todayDoses.length === 0
              ? `
                <div class="py-10 text-center">
                  <p class="text-sm text-slate-500 dark:text-slate-400 mb-3">No scheduled doses for today yet.</p>
                  <button type="button" data-nav="medicines" class="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer">
                    + Add Your First Medicine
                  </button>
                </div>
              `
              : `
                <div class="space-y-2.5">
                  ${todayDoses
                    .map(
                      (dose) => `
                    <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-700 transition">
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                          ${iconSvg("pill", "w-5 h-5")}
                        </div>
                        <div class="min-w-0">
                          <div class="font-semibold text-sm text-slate-900 dark:text-white truncate">
                            ${escapeHtml(dose.medication_name)} <span class="font-normal text-slate-500">${escapeHtml(dose.dosage)}</span>
                          </div>
                          <div class="text-xs text-slate-500 dark:text-slate-400">
                            ${escapeHtml(dose.condition_category)} · <span class="capitalize">${escapeHtml(dose.slot)}</span>
                          </div>
                        </div>
                      </div>

                      <div class="flex flex-wrap items-center gap-2">
                        <span class="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-mono-tabular font-medium text-slate-700 dark:text-slate-200">
                          ${iconSvg("clock", "w-3.5 h-3.5")} ${escapeHtml(formatTime12h(dose.scheduled_time))}
                        </span>
                        ${statusBadgeHtml(dose.status)}
                        ${
                          dose.status === "pending" || dose.status === "snoozed"
                            ? `
                          <button type="button" data-dose-id="${dose.id}" data-dose-action="taken"
                            class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
                            Taken
                          </button>
                          <button type="button" data-dose-id="${dose.id}" data-dose-action="snoozed"
                            class="px-2.5 py-1 rounded-lg border border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-semibold cursor-pointer">
                            Snooze
                          </button>
                          <button type="button" data-dose-id="${dose.id}" data-dose-action="missed"
                            class="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold cursor-pointer">
                            Missed
                          </button>
                        `
                            : `
                          <button type="button" data-dose-id="${dose.id}" data-dose-action="pending"
                            class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer">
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

        <section class="lg:col-span-5 ps-card p-5 flex flex-col justify-between">
          <div class="flex items-center gap-2 mb-4">
            <span class="text-teal-700 dark:text-teal-400">${iconSvg("chart", "w-5 h-5")}</span>
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Medication Adherence</h3>
          </div>

          <div class="flex flex-col sm:flex-row items-center gap-5 my-auto py-2">
            <div class="shrink-0">
              ${renderDonutSvg(adhRate, 148)}
            </div>
            <div class="flex-1 w-full space-y-2.5">
              <div class="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between">
                <span class="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span class="text-emerald-600">${iconSvg("checkCircle", "w-4 h-4")}</span> Doses Taken
                </span>
                <span class="font-display text-sm font-bold text-slate-900 dark:text-white tabular-nums">${takenTotal}</span>
              </div>
              <div class="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between">
                <span class="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span class="text-rose-600">${iconSvg("xCircle", "w-4 h-4")}</span> Doses Missed
                </span>
                <span class="font-display text-sm font-bold text-slate-900 dark:text-white tabular-nums">${missedTotal}</span>
              </div>
              <div class="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between">
                <span class="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span class="text-sky-600">${iconSvg("calendar", "w-4 h-4")}</span> Total Completed
                </span>
                <span class="font-display text-sm font-bold text-slate-900 dark:text-white tabular-nums">${totalCompleted}</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- Bottom Row: Medicine Stock & Refill + Quick Actions -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section class="lg:col-span-7 ps-card p-5">
          <div class="flex items-center justify-between gap-2 mb-4">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Medicine Stock &amp; Refill Watch</h3>
            <button type="button" data-nav="pillbox" class="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer">
              Open Pillbox
            </button>
          </div>

          ${
            lowOrWatchMeds.length === 0
              ? `<p class="text-sm text-slate-500 py-4">Add medicines to track remaining supply and refill countdowns.</p>`
              : `
                <div class="space-y-2.5">
                  ${lowOrWatchMeds
                    .map((med) => {
                      const pred = med.refill_prediction || {};
                      const days = pred.days_remaining ?? 0;
                      const isLow = pred.urgency === "critical" || pred.urgency === "warning";
                      return `
                        <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div class="font-semibold text-sm text-slate-900 dark:text-white">
                              ${escapeHtml(med.name)} <span class="text-slate-500 font-normal">${escapeHtml(med.dosage)}</span>
                            </div>
                            <div class="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              ${med.remaining_stock} ${escapeHtml(med.unit)} remaining
                            </div>
                          </div>
                          <div class="flex items-center gap-2">
                            <span class="rounded-md px-2.5 py-1 text-xs font-semibold ${
                              isLow
                                ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            }">
                              ${isLow ? `Refill in ${days} days` : `Enough for ${days} days`}
                            </span>
                            ${
                              isLow
                                ? `<button type="button" data-refill-id="${med.id}" class="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-teal-700 text-white text-xs font-semibold hover:opacity-90 cursor-pointer">+30 Refill</button>`
                                : ""
                            }
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `
          }
        </section>

        <section class="lg:col-span-5 ps-card p-5">
          <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">Quick Actions</h3>
          <div class="grid grid-cols-2 gap-3">
            <button type="button" data-nav="medicines"
              class="rounded-xl border border-sky-200 dark:border-slate-800 bg-sky-50/70 dark:bg-slate-800/60 p-4 flex flex-col items-center justify-center gap-2 text-center hover:border-sky-400 transition cursor-pointer">
              <span class="h-10 w-10 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center">
                ${iconSvg("plus", "w-5 h-5")}
              </span>
              <span class="text-xs font-semibold text-slate-800 dark:text-slate-100">Add Medicine</span>
            </button>

            <button type="button" data-nav="schedule"
              class="rounded-xl border border-teal-200 dark:border-slate-800 bg-teal-50/70 dark:bg-slate-800/60 p-4 flex flex-col items-center justify-center gap-2 text-center hover:border-teal-400 transition cursor-pointer">
              <span class="h-10 w-10 rounded-xl bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                ${iconSvg("calendar", "w-5 h-5")}
              </span>
              <span class="text-xs font-semibold text-slate-800 dark:text-slate-100">Medication Schedule</span>
            </button>

            <button type="button" data-nav="ocr"
              class="rounded-xl border border-violet-200 dark:border-slate-800 bg-violet-50/70 dark:bg-slate-800/60 p-4 flex flex-col items-center justify-center gap-2 text-center hover:border-violet-400 transition cursor-pointer">
              <span class="h-10 w-10 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 flex items-center justify-center">
                ${iconSvg("upload", "w-5 h-5")}
              </span>
              <span class="text-xs font-semibold text-slate-800 dark:text-slate-100">Upload Prescription</span>
            </button>

            <button type="button" data-nav="history"
              class="rounded-xl border border-amber-200 dark:border-slate-800 bg-amber-50/70 dark:bg-slate-800/60 p-4 flex flex-col items-center justify-center gap-2 text-center hover:border-amber-400 transition cursor-pointer">
              <span class="h-10 w-10 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                ${iconSvg("history", "w-5 h-5")}
              </span>
              <span class="text-xs font-semibold text-slate-800 dark:text-slate-100">Medication History</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-dose-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.getAttribute("data-dose-id"));
      const action = btn.getAttribute("data-dose-action");
      if (id && action) await state.onDoseAction(id, action);
    });
  });

  container.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.getAttribute("data-nav");
      if (tab) state.onNavigate(tab);
    });
  });

  container.querySelectorAll("[data-refill-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.getAttribute("data-refill-id"));
      if (id) await state.onRefillMed(id);
    });
  });
}
