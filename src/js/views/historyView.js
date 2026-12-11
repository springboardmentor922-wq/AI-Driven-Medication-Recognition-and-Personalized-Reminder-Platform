import { api } from "../api.js";
import { escapeHtml, formatDateTime, formatTime12h, iconSvg, statusBadgeHtml } from "../utils.js";

/**
 * Milestone 2 Step 5: Medication History Tracking (Daily / Weekly / Monthly + Date & Status Filters).
 * @param {HTMLElement} container
 * @param {{
 *   activePatientId: number | null,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderHistoryView(container, state) {
  let period = "weekly"; // 'daily' | 'weekly' | 'monthly'
  let statusFilter = "all"; // 'all' | 'taken' | 'missed' | 'snoozed' | 'pending'
  let dateFilter = "";
  let history = [];
  let summary = { taken: 0, missed: 0, snoozed: 0, pending: 0 };
  let loading = true;

  async function loadHistory() {
    loading = true;
    draw();
    try {
      const res = await api.getDoseHistory(state.activePatientId, {
        period,
        date: dateFilter,
        status: statusFilter,
      });
      history = res.history || [];
      summary = res.summary || { taken: 0, missed: 0, snoozed: 0, pending: 0 };
    } catch (err) {
      state.showToast(err?.message || "Failed to load medication history", "error");
    } finally {
      loading = false;
      draw();
    }
  }

  function draw() {
    container.innerHTML = `
      <div class="space-y-5">
        <div>
          <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Medication History</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Review daily, weekly, and monthly records of taken, missed, and snoozed doses with action timestamps.
          </p>
        </div>

        <!-- Filters -->
        <div class="ps-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            ${["daily", "weekly", "monthly"]
              .map(
                (p) => `
              <button type="button" data-hist-period="${p}"
                class="px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  period === p && !dateFilter
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }">
                ${p}
              </button>
            `
              )
              .join("")}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <input id="hist-date-input" type="date" value="${escapeHtml(dateFilter)}" class="ps-input !w-auto text-xs" />
            ${
              dateFilter
                ? `<button type="button" id="hist-clear-date" class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">Clear Date</button>`
                : ""
            }
            <select id="hist-status-select" class="ps-input !w-auto text-xs">
              ${["all", "taken", "missed", "snoozed", "pending"]
                .map(
                  (s) =>
                    `<option value="${s}" ${statusFilter === s ? "selected" : ""}>Status: ${
                      s.charAt(0).toUpperCase() + s.slice(1)
                    }</option>`
                )
                .join("")}
            </select>
          </div>
        </div>

        <!-- Summary Cards -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Taken Doses</div>
            <div class="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">${summary.taken}</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Missed Doses</div>
            <div class="font-display text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-1">${summary.missed}</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Snoozed</div>
            <div class="font-display text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">${summary.snoozed}</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Pending</div>
            <div class="font-display text-2xl font-bold text-sky-600 dark:text-sky-400 tabular-nums mt-1">${summary.pending}</div>
          </div>
        </div>

        <!-- History Table -->
        <div class="ps-card p-5">
          ${
            loading
              ? `<div class="py-10 text-center text-sm text-slate-500">Loading medication history...</div>`
              : history.length === 0
              ? `<div class="py-10 text-center text-sm text-slate-500">No medication dose logs found for this filter.</div>`
              : `
                <div class="overflow-x-auto">
                  <table class="w-full text-left text-xs">
                    <thead>
                      <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th class="py-2.5 pr-3 font-semibold">Date</th>
                        <th class="py-2.5 pr-3 font-semibold">Medicine</th>
                        <th class="py-2.5 pr-3 font-semibold">Dosage</th>
                        <th class="py-2.5 pr-3 font-semibold">Window</th>
                        <th class="py-2.5 pr-3 font-semibold">Scheduled Time</th>
                        <th class="py-2.5 pr-3 font-semibold">Actual Action Time</th>
                        <th class="py-2.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                      ${history
                        .map(
                          (row) => `
                        <tr>
                          <td class="py-2.5 pr-3 font-mono-tabular text-slate-700 dark:text-slate-300">${escapeHtml(row.scheduled_date)}</td>
                          <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">${escapeHtml(row.medication_name)}</td>
                          <td class="py-2.5 pr-3 text-slate-600 dark:text-slate-300">${escapeHtml(row.dosage)}</td>
                          <td class="py-2.5 pr-3 capitalize text-slate-600 dark:text-slate-300">${escapeHtml(row.slot)}</td>
                          <td class="py-2.5 pr-3 font-mono-tabular">${escapeHtml(formatTime12h(row.scheduled_time))}</td>
                          <td class="py-2.5 pr-3 text-slate-500">${escapeHtml(formatDateTime(row.action_at))}</td>
                          <td class="py-2.5">${statusBadgeHtml(row.status)}</td>
                        </tr>
                      `
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>
              `
          }
        </div>
      </div>
    `;

    container.querySelectorAll("[data-hist-period]").forEach((btn) => {
      btn.addEventListener("click", () => {
        period = btn.getAttribute("data-hist-period") || "weekly";
        dateFilter = "";
        loadHistory();
      });
    });

    container.querySelector("#hist-date-input")?.addEventListener("change", (e) => {
      dateFilter = /** @type {HTMLInputElement} */ (e.currentTarget).value;
      loadHistory();
    });

    container.querySelector("#hist-clear-date")?.addEventListener("click", () => {
      dateFilter = "";
      loadHistory();
    });

    container.querySelector("#hist-status-select")?.addEventListener("change", (e) => {
      statusFilter = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
      loadHistory();
    });
  }

  loadHistory();
}
