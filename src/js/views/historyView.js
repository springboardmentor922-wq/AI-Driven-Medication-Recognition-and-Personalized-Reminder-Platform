import { api } from "../api.js";
import { escapeHtml, formatDateTime, formatTime12h, iconSvg, statusBadgeHtml } from "../utils.js";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Medication History with Interactive Color-Coded Dose Calendar,
 * Daily / Weekly / Monthly toggles, live search, clickable KPI filter cards, and CSV export.
 * @param {HTMLElement} container
 * @param {{
 *   activePatientId: number | null,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderHistoryView(container, state) {
  let period = "monthly"; // 'daily' | 'weekly' | 'monthly'
  let statusFilter = "all"; // 'all' | 'taken' | 'missed' | 'snoozed' | 'pending'
  let dateFilter = "";
  let searchQ = "";
  let history = [];
  let calendarRows = [];
  let summary = { taken: 0, missed: 0, snoozed: 0, pending: 0 };
  let loading = true;

  const now = new Date();
  let calYear = now.getFullYear();
  let calMonth = now.getMonth();

  async function loadHistory() {
    loading = true;
    draw();
    try {
      const [res, monthRes] = await Promise.all([
        api.getDoseHistory(state.activePatientId, {
          period,
          date: dateFilter,
          status: statusFilter,
        }),
        api.getDoseHistory(state.activePatientId, {
          period: "monthly",
          date: "",
          status: "all",
        }),
      ]);
      history = res.history || [];
      summary = res.summary || { taken: 0, missed: 0, snoozed: 0, pending: 0 };
      calendarRows = monthRes.history || history;
    } catch (err) {
      state.showToast(err?.message || "Failed to load medication history", "error");
    } finally {
      loading = false;
      draw();
    }
  }

  function getFilteredRows() {
    const q = searchQ.trim().toLowerCase();
    if (!q) return history;
    return history.filter((row) =>
      `${row.medication_name || ""} ${row.dosage || ""} ${row.slot || ""} ${row.scheduled_date || ""}`
        .toLowerCase()
        .includes(q)
    );
  }

  function buildCalendarMap() {
    const map = new Map();
    for (const row of calendarRows) {
      const d = String(row.scheduled_date || "").slice(0, 10);
      if (!d) continue;
      if (!map.has(d)) map.set(d, { taken: 0, missed: 0, snoozed: 0, pending: 0 });
      const entry = map.get(d);
      if (row.status === "taken") entry.taken += 1;
      else if (row.status === "missed") entry.missed += 1;
      else if (row.status === "snoozed") entry.snoozed += 1;
      else entry.pending += 1;
    }
    return map;
  }

  function renderCalendarHtml() {
    const map = buildCalendarMap();
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const blanks = Array.from({ length: firstDay })
      .map(() => `<div class="h-14"></div>`)
      .join("");

    const cells = Array.from({ length: daysInMonth })
      .map((_, i) => {
        const day = i + 1;
        const iso = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const stats = map.get(iso);
        const isToday = iso === todayIso;
        const isSelected = iso === dateFilter;

        let tone = "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800";
        let indicatorHtml = "";
        if (stats) {
          if (stats.missed > 0) {
            tone = "bg-rose-50/70 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800";
            indicatorHtml = `<span class="text-[10px] font-bold text-rose-700 dark:text-rose-300 tabular-nums">${stats.missed} missed</span>`;
          } else if (stats.taken > 0 && stats.pending === 0 && stats.snoozed === 0) {
            tone = "bg-emerald-50/75 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800";
            indicatorHtml = `<span class="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">${stats.taken} taken</span>`;
          } else if (stats.snoozed > 0) {
            tone = "bg-amber-50/75 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800";
            indicatorHtml = `<span class="text-[10px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">${stats.taken}t · ${stats.snoozed}s</span>`;
          } else {
            tone = "bg-teal-50/60 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800";
            indicatorHtml = `<span class="text-[10px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">${stats.taken}/${stats.taken + stats.pending}</span>`;
          }
        }

        return `
          <button type="button" data-cal-date="${iso}"
            class="ps-cal-day h-14 rounded-xl border p-1.5 text-left flex flex-col justify-between cursor-pointer ${tone} ${
              isSelected ? "ring-2 ring-teal-600 border-teal-600" : isToday ? "ring-1 ring-slate-400" : ""
            }">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold tabular-nums ${isToday ? "text-teal-700 dark:text-teal-300" : "text-slate-700 dark:text-slate-200"}">${day}</span>
              ${isToday ? `<span class="text-[9px] font-semibold text-teal-700 dark:text-teal-400">Today</span>` : ""}
            </div>
            <div class="truncate">${indicatorHtml}</div>
          </button>
        `;
      })
      .join("");

    return `
      <section class="ps-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Medicine Calendar</h3>
            <p class="text-xs text-slate-500">Click any date to inspect its exact dose logs.</p>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" id="cal-prev" aria-label="Previous month"
              class="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              ${iconSvg("chevronLeft", "w-4 h-4")}
            </button>
            <span class="font-display text-sm font-bold text-slate-900 dark:text-white min-w-[130px] text-center">${escapeHtml(monthLabel)}</span>
            <button type="button" id="cal-next" aria-label="Next month"
              class="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              ${iconSvg("chevronRight", "w-4 h-4")}
            </button>
          </div>
        </div>

        <div class="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500">
          ${WEEKDAYS.map((d) => `<div>${d}</div>`).join("")}
        </div>
        <div class="grid grid-cols-7 gap-1.5">
          ${blanks}${cells}
        </div>

        <div class="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500">
          <span class="font-semibold text-emerald-700 dark:text-emerald-400">Green: All Taken</span>
          <span class="font-semibold text-rose-700 dark:text-rose-400">Rose: Missed Dose</span>
          <span class="font-semibold text-amber-700 dark:text-amber-400">Amber: Snoozed</span>
          <span class="font-semibold text-teal-700 dark:text-teal-400">Teal: In Progress</span>
        </div>
      </section>
    `;
  }

  function exportHistoryCsv() {
    const rows = getFilteredRows();
    if (!rows.length) {
      state.showToast("No dose history rows to export", "info");
      return;
    }
    const headers = [
      "Date",
      "Medicine",
      "Dosage",
      "Window",
      "Scheduled Time",
      "Actual Action Time",
      "Status",
    ];
    const csvCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const lines = [
      headers.join(","),
      ...rows.map((row) =>
        [
          row.scheduled_date,
          row.medication_name,
          row.dosage,
          row.slot,
          formatTime12h(row.scheduled_time),
          row.action_at || "",
          row.status,
        ]
          .map(csvCell)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pillsync-history-${dateFilter || period}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    state.showToast(`Exported ${rows.length} row(s)`, "success");
  }

  function draw() {
    const visibleRows = getFilteredRows();

    container.innerHTML = `
      <div class="space-y-5 ps-view-enter">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Medication History &amp; Calendar</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Visual dose calendar with color-coded taken and missed history, live search, and CSV export.
            </p>
          </div>
          <button type="button" id="hist-export-csv"
            class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer">
            ${iconSvg("download", "w-4 h-4")} Export CSV
          </button>
        </div>

        <!-- Interactive Color-Coded Dose Calendar -->
        ${renderCalendarHtml()}

        <!-- Filters -->
        <div class="ps-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="ps-tab-bar">
            ${["daily", "weekly", "monthly"]
              .map(
                (p) => `
              <button type="button" data-hist-period="${p}"
                class="ps-tab capitalize ${period === p && !dateFilter ? "ps-tab-active" : ""}">
                ${p}
              </button>
            `
              )
              .join("")}
          </div>

          <div class="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[240px]">
            <div class="relative w-full sm:w-52">
              <span class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">${iconSvg("search", "w-3.5 h-3.5")}</span>
              <input id="hist-search-input" type="search" value="${escapeHtml(searchQ)}"
                placeholder="Search medicine..." class="ps-input !py-1.5 !pl-8 text-xs" />
            </div>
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

        <!-- Interactive Summary Filter Cards -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          ${[
            { key: "taken", label: "Taken Doses", count: summary.taken, color: "text-emerald-700 dark:text-emerald-400" },
            { key: "missed", label: "Missed Doses", count: summary.missed, color: "text-rose-600 dark:text-rose-400" },
            { key: "snoozed", label: "Snoozed", count: summary.snoozed, color: "text-amber-600 dark:text-amber-400" },
            { key: "pending", label: "Pending", count: summary.pending, color: "text-slate-700 dark:text-slate-300" },
          ]
            .map(
              (c) => `
            <button type="button" data-hist-kpi="${c.key}"
              class="ps-card ps-card-interactive p-4 text-left cursor-pointer ${
                statusFilter === c.key ? "ring-2 ring-teal-600" : ""
              }">
              <div class="text-xs text-slate-500">${c.label}</div>
              <div class="font-display text-2xl font-bold ${c.color} tabular-nums mt-1">${c.count}</div>
              <div class="text-[11px] text-slate-400 mt-0.5">${statusFilter === c.key ? "Filtered (click to reset)" : "Click to filter"}</div>
            </button>
          `
            )
            .join("")}
        </div>

        <!-- History Table -->
        <div class="ps-card p-5">
          ${
            loading
              ? `<div class="py-10 text-center text-sm text-slate-500">Loading medication history...</div>`
              : visibleRows.length === 0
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
                      ${visibleRows
                        .map(
                          (row) => `
                        <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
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

    container.querySelector("#cal-prev")?.addEventListener("click", () => {
      calMonth -= 1;
      if (calMonth < 0) {
        calMonth = 11;
        calYear -= 1;
      }
      draw();
    });
    container.querySelector("#cal-next")?.addEventListener("click", () => {
      calMonth += 1;
      if (calMonth > 11) {
        calMonth = 0;
        calYear += 1;
      }
      draw();
    });
    container.querySelectorAll("[data-cal-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const picked = btn.getAttribute("data-cal-date") || "";
        dateFilter = dateFilter === picked ? "" : picked;
        loadHistory();
      });
    });

    const sInput = /** @type {HTMLInputElement | null} */ (container.querySelector("#hist-search-input"));
    sInput?.addEventListener("input", () => {
      searchQ = sInput.value;
      const pos = sInput.selectionStart ?? searchQ.length;
      draw();
      const next = /** @type {HTMLInputElement | null} */ (container.querySelector("#hist-search-input"));
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    container.querySelectorAll("[data-hist-period]").forEach((btn) => {
      btn.addEventListener("click", () => {
        period = btn.getAttribute("data-hist-period") || "weekly";
        dateFilter = "";
        loadHistory();
      });
    });

    container.querySelectorAll("[data-hist-kpi]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-hist-kpi") || "all";
        statusFilter = statusFilter === key ? "all" : key;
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

    container.querySelector("#hist-export-csv")?.addEventListener("click", exportHistoryCsv);
  }

  loadHistory();
}
