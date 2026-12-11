import {
  escapeHtml,
  formatTime12h,
  iconSvg,
  requestBrowserNotificationPermission,
  statusBadgeHtml,
  triggerBrowserNotification,
} from "../utils.js";

/**
 * Daily Pillbox, Smart Due Reminder Check, Browser Push Notifications & Refill Simulator.
 * @param {HTMLElement} container
 * @param {{
 *   todayDoses: any[],
 *   medications: any[],
 *   onDoseAction: (doseId: number, action: string) => Promise<void>,
 *   onRefillMed: (medId: number) => Promise<void>,
 *   onCheckDueReminders: () => Promise<any>,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderPillboxView(container, state) {
  let simDelta = 0; // +/- daily dose simulation

  function draw() {
    const doses = state.todayDoses || [];
    const meds = (state.medications || []).filter((m) => m.is_active !== false);
    const notifPerm =
      typeof window !== "undefined" && "Notification" in window
        ? Notification.permission
        : "unsupported";

    const slots = [
      { key: "morning", label: "Morning", icon: "sun" },
      { key: "afternoon", label: "Afternoon", icon: "clock" },
      { key: "night", label: "Night", icon: "moon" },
    ];

    container.innerHTML = `
      <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Daily Pillbox &amp; Smart Reminders</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Respond to due reminders (Taken, Missed, Snooze), enable browser push alerts, and monitor refill runway.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            ${
              notifPerm !== "granted" && notifPerm !== "unsupported"
                ? `<button type="button" id="pb-enable-push" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                    Enable Browser Notifications
                  </button>`
                : `<span class="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    ${notifPerm === "granted" ? "Browser Push Enabled" : "In-App Alerts Active"}
                  </span>`
            }
            <button type="button" id="pb-check-due" class="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              ${iconSvg("bell", "w-4 h-4")} Check Due Reminders
            </button>
          </div>
        </div>

        <!-- Circadian Pillbox -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          ${slots
            .map((slot) => {
              const items = doses.filter((d) => d.slot === slot.key);
              return `
                <section class="ps-card p-5 space-y-3">
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                      <span class="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                        ${iconSvg(slot.icon, "w-4 h-4")}
                      </span>
                      <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">${slot.label}</h3>
                    </div>
                    <span class="text-xs font-medium text-slate-500">${items.length} dose(s)</span>
                  </div>

                  ${
                    items.length === 0
                      ? `<p class="text-xs text-slate-400 py-6 text-center">No scheduled doses in this window.</p>`
                      : `
                        <div class="space-y-2.5">
                          ${items
                            .map(
                              (dose) => `
                            <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                              <div class="flex items-start justify-between gap-2">
                                <div>
                                  <div class="font-semibold text-sm text-slate-900 dark:text-white">${escapeHtml(dose.medication_name)}</div>
                                  <div class="text-xs text-slate-500">${escapeHtml(dose.dosage)} · ${escapeHtml(formatTime12h(dose.scheduled_time))}</div>
                                </div>
                                ${statusBadgeHtml(dose.status)}
                              </div>

                              ${
                                dose.instructions
                                  ? `<p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(dose.instructions)}</p>`
                                  : ""
                              }

                              <div class="flex flex-wrap gap-1.5 pt-1">
                                ${
                                  dose.status === "pending" || dose.status === "snoozed"
                                    ? `
                                  <button type="button" data-pb-dose="${dose.id}" data-pb-action="taken"
                                    class="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
                                    Taken
                                  </button>
                                  <button type="button" data-pb-dose="${dose.id}" data-pb-action="snoozed"
                                    class="py-1.5 px-2.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer">
                                    Snooze
                                  </button>
                                  <button type="button" data-pb-dose="${dose.id}" data-pb-action="missed"
                                    class="py-1.5 px-2.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer">
                                    Missed
                                  </button>
                                `
                                    : `
                                  <button type="button" data-pb-dose="${dose.id}" data-pb-action="pending"
                                    class="py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium cursor-pointer">
                                    Undo Action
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
              `;
            })
            .join("")}
        </div>

        <!-- Refill Runway & What-If Simulator -->
        <section class="ps-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Refill Countdown &amp; Dosage Simulator</h3>
              <p class="text-xs text-slate-500">Adjust simulated daily consumption offset to preview refill dates.</p>
            </div>
            <div class="flex items-center gap-2 text-xs">
              <span class="font-semibold text-slate-600 dark:text-slate-300">Dose Delta: ${simDelta >= 0 ? "+" : ""}${simDelta}/day</span>
              <input id="pb-sim-range" type="range" min="-1" max="2" step="0.5" value="${simDelta}" class="accent-teal-700" />
            </div>
          </div>

          ${
            meds.length === 0
              ? `<p class="text-sm text-slate-500">No active medications to forecast.</p>`
              : `
                <div class="overflow-x-auto">
                  <table class="w-full text-left text-xs">
                    <thead>
                      <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th class="py-2 pr-3 font-semibold">Medicine</th>
                        <th class="py-2 pr-3 font-semibold">Remaining</th>
                        <th class="py-2 pr-3 font-semibold">Simulated Daily Use</th>
                        <th class="py-2 pr-3 font-semibold">Days Left</th>
                        <th class="py-2 pr-3 font-semibold">Refill By</th>
                        <th class="py-2 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                      ${meds
                        .map((m) => {
                          const pred = m.refill_prediction || {};
                          const baseDaily = Number(pred.avg_daily_consumption || 1);
                          const simDaily = Math.max(0.25, baseDaily + simDelta);
                          const simDays = (Number(m.remaining_stock || 0) / simDaily).toFixed(1);
                          return `
                            <tr>
                              <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                                ${escapeHtml(m.name)} <span class="font-normal text-slate-500">${escapeHtml(m.dosage)}</span>
                              </td>
                              <td class="py-2.5 pr-3 tabular-nums">${m.remaining_stock} ${escapeHtml(m.unit)}</td>
                              <td class="py-2.5 pr-3 tabular-nums">${simDaily.toFixed(2)} ${escapeHtml(m.unit)}/day</td>
                              <td class="py-2.5 pr-3 font-semibold tabular-nums ${
                                Number(simDays) <= 5 ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"
                              }">${simDays} days</td>
                              <td class="py-2.5 pr-3 font-mono-tabular">${escapeHtml(pred.recommended_refill_date || "—")}</td>
                              <td class="py-2.5 text-right">
                                <button type="button" data-pb-refill="${m.id}" class="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-semibold cursor-pointer">+30 Refill</button>
                              </td>
                            </tr>
                          `;
                        })
                        .join("")}
                    </tbody>
                  </table>
                </div>
              `
          }
        </section>
      </div>
    `;

    container.querySelector("#pb-enable-push")?.addEventListener("click", async () => {
      const res = await requestBrowserNotificationPermission();
      if (res === "granted") {
        triggerBrowserNotification("PillSync Reminders Enabled", "You will receive browser alerts when doses become due.");
        state.showToast("Browser notifications enabled", "success");
      } else {
        state.showToast("Browser notification permission not granted", "info");
      }
      draw();
    });

    container.querySelector("#pb-check-due")?.addEventListener("click", async () => {
      const res = await state.onCheckDueReminders();
      const count = res?.due_reminders?.length || 0;
      if (count > 0) {
        const first = res.due_reminders[0];
        triggerBrowserNotification(
          `PillSync Dose Reminder: ${first.medication_name}`,
          `${first.dosage} scheduled at ${formatTime12h(first.scheduled_time)}`
        );
        state.showToast(`${count} due dose reminder(s) active`, "info");
      } else {
        state.showToast("No pending doses are currently overdue", "success");
      }
    });

    container.querySelectorAll("[data-pb-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-pb-dose"));
        const action = btn.getAttribute("data-pb-action");
        if (id && action) await state.onDoseAction(id, action);
      });
    });

    container.querySelectorAll("[data-pb-refill]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-pb-refill"));
        if (id) await state.onRefillMed(id);
      });
    });

    container.querySelector("#pb-sim-range")?.addEventListener("input", (e) => {
      simDelta = Number(/** @type {HTMLInputElement} */ (e.currentTarget).value);
      draw();
    });
  }

  draw();
}
