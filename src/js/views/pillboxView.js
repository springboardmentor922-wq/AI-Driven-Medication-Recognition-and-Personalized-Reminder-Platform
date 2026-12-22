import {
  buildGoogleCalendarUrl,
  escapeHtml,
  formatTime12h,
  iconSvg,
  medicineFormIcon,
  renderProgressBarHtml,
  requestBrowserNotificationPermission,
  statusBadgeHtml,
  triggerBrowserNotification,
} from "../utils.js";

/**
 * Interactive Daily Pillbox & Refill Engine:
 * - 4-Card KPI Strip (Active Medicines, Total Available Stock, Low-Stock Medicines, Refill Predictions)
 * - Circadian Pillbox Trays with medicine-form icons & batch Mark All Taken
 * - Refill Prediction table with inline custom stock adjuster (- / input / + / Save) & +30 Refill
 * @param {HTMLElement} container
 * @param {{
 *   todayDoses: any[],
 *   medications: any[],
 *   onDoseAction: (doseId: number, action: string) => Promise<void>,
 *   onRefillMed: (medId: number) => Promise<void>,
 *   onAdjustStock: (medId: number, nextStock: number) => Promise<void>,
 *   onCheckDueReminders: () => Promise<any>,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderPillboxView(container, state) {
  let stockFilter = "all"; // 'all' | 'low' | 'predict'
  let editingStockId = null;
  let editingStockVal = "";

  function draw() {
    const doses = state.todayDoses || [];
    const meds = (state.medications || []).filter((m) => m.is_active !== false);
    const totalStock = meds.reduce((acc, m) => acc + Math.max(0, Number(m.remaining_stock || 0)), 0);
    const lowStockMeds = meds.filter((m) => {
      const p = m.refill_prediction || {};
      return p.urgency === "critical" || p.urgency === "warning" || Number(p.days_remaining ?? 99) <= 7;
    });
    const refillPredictions = meds.filter((m) => Boolean(m.refill_prediction?.estimated_depletion_date || m.refill_prediction?.recommended_refill_date));

    const visibleMeds = meds.filter((m) => {
      if (stockFilter === "low") {
        return lowStockMeds.some((lm) => lm.id === m.id);
      }
      if (stockFilter === "predict") {
        return refillPredictions.some((rm) => rm.id === m.id);
      }
      return true;
    });

    const medById = new Map((state.medications || []).map((m) => [m.id, m]));
    const notifPerm =
      typeof window !== "undefined" && "Notification" in window
        ? Notification.permission
        : "unsupported";

    const slots = [
      { key: "morning", label: "Morning", icon: "sun", window: "5 AM – 12 PM" },
      { key: "afternoon", label: "Afternoon", icon: "clock", window: "12 PM – 6 PM" },
      { key: "night", label: "Night", icon: "moon", window: "6 PM – 11 PM" },
    ];

    container.innerHTML = `
      <div class="space-y-6 ps-view-enter">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Daily Pillbox &amp; Refill Engine</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Track today's doses, adjust medicine stock inline, and monitor predicted depletion dates.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            ${
              notifPerm !== "granted" && notifPerm !== "unsupported"
                ? `<button type="button" id="pb-enable-push" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:border-teal-400 cursor-pointer">
                    Enable Browser Alerts
                  </button>`
                : `<span class="text-xs font-semibold text-teal-700 dark:text-teal-400 px-2">
                    ${notifPerm === "granted" ? "Browser Push Enabled" : "In-App Alerts Active"}
                  </span>`
            }
            <button type="button" id="pb-check-due" class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              ${iconSvg("bell", "w-4 h-4")} Check Due Reminders
            </button>
          </div>
        </div>

        <!-- 4-Card Refill & Stock KPI Strip (interactive filters) -->
        <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button type="button" data-pb-kpi="all"
            class="ps-card ps-card-interactive p-4 text-left cursor-pointer ${stockFilter === "all" ? "ring-2 ring-teal-600" : ""}">
            <div class="text-xs font-medium text-slate-500">Active Medicines</div>
            <div class="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">${meds.length}</div>
            <div class="text-[11px] text-teal-700 dark:text-teal-400 font-medium mt-1">View all stock</div>
          </button>
          <button type="button" data-pb-kpi="all"
            class="ps-card ps-card-interactive p-4 text-left cursor-pointer">
            <div class="text-xs font-medium text-slate-500">Total Available Stock</div>
            <div class="font-display text-3xl font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-1">${Math.round(totalStock)}</div>
            <div class="text-[11px] text-slate-500 mt-1">Units across active meds</div>
          </button>
          <button type="button" data-pb-kpi="low"
            class="ps-card ps-card-interactive p-4 text-left cursor-pointer ${stockFilter === "low" ? "ring-2 ring-rose-500" : ""}">
            <div class="text-xs font-medium text-slate-500">Low-Stock Medicines</div>
            <div class="font-display text-3xl font-bold ${lowStockMeds.length > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"} tabular-nums mt-1">${lowStockMeds.length}</div>
            <div class="text-[11px] text-slate-500 mt-1">${lowStockMeds.length > 0 ? "Click to filter urgent" : "All stock healthy"}</div>
          </button>
          <button type="button" data-pb-kpi="predict"
            class="ps-card ps-card-interactive p-4 text-left cursor-pointer ${stockFilter === "predict" ? "ring-2 ring-teal-600" : ""}">
            <div class="text-xs font-medium text-slate-500">Refill Predictions</div>
            <div class="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">${refillPredictions.length}</div>
            <div class="text-[11px] text-slate-500 mt-1">Forecasts calculated</div>
          </button>
        </section>

        <!-- Circadian Pillbox Trays -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          ${slots
            .map((slot) => {
              const items = doses.filter((d) => d.slot === slot.key);
              const taken = items.filter((d) => d.status === "taken").length;
              const pending = items.filter((d) => d.status === "pending" || d.status === "snoozed").length;
              const pct = items.length > 0 ? Math.round((taken / items.length) * 100) : 0;
              return `
                <section class="ps-card p-5 space-y-4">
                  <div class="space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2.5">
                        <span class="h-10 w-10 rounded-xl ${
                          items.length > 0 && pending === 0
                            ? "bg-teal-600 text-white"
                            : "bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300"
                        } flex items-center justify-center shrink-0 transition">
                          ${iconSvg(items.length > 0 && pending === 0 ? "check" : slot.icon, "w-5 h-5")}
                        </span>
                        <div>
                          <h3 class="font-display text-base font-bold text-slate-900 dark:text-white leading-tight">${slot.label}</h3>
                          <div class="text-[11px] text-slate-500">${slot.window}</div>
                        </div>
                      </div>
                      <span class="font-display text-sm font-bold tabular-nums text-slate-900 dark:text-white">${taken}/${items.length}</span>
                    </div>
                    ${renderProgressBarHtml(pct)}
                  </div>

                  ${
                    pending > 0
                      ? `<button type="button" data-pb-batch="${slot.key}"
                          class="w-full py-2 rounded-xl ps-btn-primary text-xs font-semibold cursor-pointer">
                          Mark All ${slot.label} Taken (${pending})
                        </button>`
                      : ""
                  }

                  ${
                    items.length === 0
                      ? `<p class="text-xs text-slate-400 py-8 text-center">No scheduled doses in this window.</p>`
                      : `
                        <div class="space-y-2.5">
                          ${items
                            .map((dose) => {
                              const med = medById.get(dose.medication_id);
                              const gcalUrl = buildGoogleCalendarUrl(
                                `PillSync: Take ${dose.medication_name} (${dose.dosage})`,
                                dose.scheduled_time,
                                dose.instructions || `${slot.label} medication reminder from PillSync.`,
                                med?.repeat_days || "Daily"
                              );
                              return `
                            <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 transition hover:border-teal-400 dark:hover:border-teal-700 ${
                              dose.status === "taken" ? "bg-teal-50/35 dark:bg-teal-950/20" : ""
                            }">
                              <div class="flex items-start justify-between gap-2">
                                <div class="flex items-center gap-2.5 min-w-0">
                                  <span class="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                                    ${medicineFormIcon(med?.medicine_type || "Tablet", "w-4 h-4")}
                                  </span>
                                  <div class="min-w-0">
                                    <div class="font-semibold text-sm text-slate-900 dark:text-white truncate ${dose.status === "taken" ? "line-through opacity-70" : ""}">${escapeHtml(dose.medication_name)}</div>
                                    <div class="text-xs text-slate-500 tabular-nums">${escapeHtml(dose.dosage)} · ${escapeHtml(formatTime12h(dose.scheduled_time))}</div>
                                  </div>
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
                                    class="flex-1 py-1.5 px-2.5 rounded-lg ps-btn-primary text-xs font-semibold cursor-pointer">
                                    Taken
                                  </button>
                                  <button type="button" data-pb-dose="${dose.id}" data-pb-action="snoozed"
                                    class="py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer">
                                    Snooze
                                  </button>
                                  <button type="button" data-pb-dose="${dose.id}" data-pb-action="missed"
                                    class="py-1.5 px-2.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold cursor-pointer">
                                    Missed
                                  </button>
                                `
                                    : `
                                  <button type="button" data-pb-dose="${dose.id}" data-pb-action="pending"
                                    class="py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer">
                                    Undo
                                  </button>
                                `
                                }
                              </div>

                              <a href="${escapeHtml(gcalUrl)}" target="_blank" rel="noopener noreferrer"
                                class="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold ps-accent-text hover:bg-teal-50 dark:hover:bg-teal-950/40 inline-flex items-center justify-center gap-1.5">
                                ${iconSvg("calendar", "w-3.5 h-3.5")} Add to Google Calendar
                              </a>
                            </div>
                          `;
                            })
                            .join("")}
                        </div>
                      `
                  }
                </section>
              `;
            })
            .join("")}
        </div>

        <!-- Refill Prediction Engine & Inline Stock Adjuster -->
        <section id="pb-refill-section" class="ps-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Refill Engine &amp; Stock Control</h3>
              <p class="text-xs text-slate-500">Adjust available stock inline, record refills, and track estimated depletion.</p>
            </div>
            <div class="ps-tab-bar">
              <button type="button" data-pb-filter="all" class="ps-tab ${stockFilter === "all" ? "ps-tab-active" : ""}">All (${meds.length})</button>
              <button type="button" data-pb-filter="low" class="ps-tab ${stockFilter === "low" ? "ps-tab-active" : ""}">Low Stock (${lowStockMeds.length})</button>
              <button type="button" data-pb-filter="predict" class="ps-tab ${stockFilter === "predict" ? "ps-tab-active" : ""}">Predicted (${refillPredictions.length})</button>
            </div>
          </div>

          ${
            visibleMeds.length === 0
              ? `<p class="text-sm text-slate-500 py-8 text-center">No medications match this filter.</p>`
              : `
                <div class="overflow-x-auto">
                  <table class="w-full text-left text-xs">
                    <thead>
                      <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th class="py-2.5 pr-3 font-semibold">Medicine</th>
                        <th class="py-2.5 pr-3 font-semibold">Available Stock</th>
                        <th class="py-2.5 pr-3 font-semibold">Daily Use</th>
                        <th class="py-2.5 pr-3 font-semibold">Days Left</th>
                        <th class="py-2.5 pr-3 font-semibold">Est. Depletion</th>
                        <th class="py-2.5 pr-3 font-semibold">Recommended Refill</th>
                        <th class="py-2.5 pr-3 font-semibold">Status</th>
                        <th class="py-2.5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                      ${visibleMeds
                        .map((m) => {
                          const pred = m.refill_prediction || {};
                          const daysLeft = Number(pred.days_remaining ?? 0);
                          const isEditing = editingStockId === m.id;
                          const isLow = daysLeft <= 7 || pred.urgency === "critical" || pred.urgency === "warning";
                          return `
                            <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td class="py-3 pr-3">
                                <div class="flex items-center gap-2">
                                  <span class="text-teal-700 dark:text-teal-400">${medicineFormIcon(m.medicine_type, "w-4 h-4")}</span>
                                  <span class="font-semibold text-slate-900 dark:text-white">${escapeHtml(m.name)} <span class="font-normal text-slate-500">${escapeHtml(m.dosage)}</span></span>
                                </div>
                              </td>
                              <td class="py-3 pr-3 tabular-nums">
                                ${
                                  isEditing
                                    ? `
                                      <div class="inline-flex items-center gap-1">
                                        <input id="pb-stock-input-${m.id}" type="number" min="0" step="1" value="${escapeHtml(editingStockVal)}"
                                          class="ps-input !w-20 !py-1 text-xs tabular-nums" />
                                        <button type="button" data-pb-save-stock="${m.id}" class="px-2 py-1 rounded-lg ps-btn-primary text-[11px] font-semibold cursor-pointer">Save</button>
                                        <button type="button" id="pb-cancel-stock" class="px-1.5 py-1 text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer">Cancel</button>
                                      </div>
                                    `
                                    : `
                                      <div class="inline-flex items-center gap-1.5">
                                        <button type="button" data-pb-step="${m.id}" data-step-delta="-1" title="Decrease stock"
                                          class="h-6 w-6 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                                          ${iconSvg("minus", "w-3 h-3")}
                                        </button>
                                        <button type="button" data-pb-edit-stock="${m.id}" data-current-stock="${m.remaining_stock}"
                                          class="font-semibold hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer min-w-[56px] text-center" title="Click to set exact stock">
                                          ${m.remaining_stock} ${escapeHtml(m.unit)}
                                        </button>
                                        <button type="button" data-pb-step="${m.id}" data-step-delta="1" title="Increase stock"
                                          class="h-6 w-6 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                                          ${iconSvg("plus", "w-3 h-3")}
                                        </button>
                                      </div>
                                    `
                                }
                              </td>
                              <td class="py-3 pr-3 tabular-nums">${Number(pred.avg_daily_consumption || 1).toFixed(2)}/day</td>
                              <td class="py-3 pr-3 font-semibold tabular-nums ${
                                daysLeft <= 5 ? "text-rose-600 dark:text-rose-400" : daysLeft <= 10 ? "text-amber-600 dark:text-amber-400" : "text-teal-700 dark:text-teal-400"
                              }">${daysLeft} days</td>
                              <td class="py-3 pr-3 font-mono-tabular">${escapeHtml(pred.estimated_depletion_date || "—")}</td>
                              <td class="py-3 pr-3 font-mono-tabular">${escapeHtml(pred.recommended_refill_date || "—")}</td>
                              <td class="py-3 pr-3 font-semibold ${isLow ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"}">
                                ${isLow ? "Low Stock" : "Healthy"}
                              </td>
                              <td class="py-3 text-right whitespace-nowrap">
                                <button type="button" data-pb-refill="${m.id}" class="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-semibold hover:bg-teal-100 cursor-pointer">+30 Refill</button>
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

    container.querySelectorAll("[data-pb-kpi]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stockFilter = btn.getAttribute("data-pb-kpi") || "all";
        draw();
        container.querySelector("#pb-refill-section")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    });

    container.querySelectorAll("[data-pb-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stockFilter = btn.getAttribute("data-pb-filter") || "all";
        draw();
      });
    });

    container.querySelectorAll("[data-pb-batch]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.getAttribute("data-pb-batch");
        const pending = doses.filter(
          (d) => d.slot === key && (d.status === "pending" || d.status === "snoozed")
        );
        for (const d of pending) {
          await state.onDoseAction(d.id, "taken");
        }
      });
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

    container.querySelectorAll("[data-pb-step]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-pb-step"));
        const delta = Number(btn.getAttribute("data-step-delta") || 0);
        const med = meds.find((m) => m.id === id);
        if (!med) return;
        const nextVal = Math.max(0, Number(med.remaining_stock || 0) + delta);
        await state.onAdjustStock(id, nextVal);
      });
    });

    container.querySelectorAll("[data-pb-edit-stock]").forEach((btn) => {
      btn.addEventListener("click", () => {
        editingStockId = Number(btn.getAttribute("data-pb-edit-stock"));
        editingStockVal = String(btn.getAttribute("data-current-stock") ?? "0");
        draw();
        const input = /** @type {HTMLInputElement | null} */ (container.querySelector(`#pb-stock-input-${editingStockId}`));
        input?.focus();
        input?.select();
      });
    });

    container.querySelector("#pb-cancel-stock")?.addEventListener("click", () => {
      editingStockId = null;
      draw();
    });

    container.querySelectorAll("[data-pb-save-stock]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-pb-save-stock"));
        const input = /** @type {HTMLInputElement | null} */ (container.querySelector(`#pb-stock-input-${id}`));
        const nextVal = Math.max(0, Number(input?.value ?? 0));
        editingStockId = null;
        await state.onAdjustStock(id, nextVal);
      });
    });
  }

  draw();
}
