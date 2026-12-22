import {
  bindChartTooltips,
  escapeHtml,
  iconSvg,
  renderBarTrendSvg,
  renderDonutSvg,
  renderProgressBarHtml,
} from "../utils.js";

/**
 * Interactive Adherence Analytics & Reports View:
 * - Bar / Area chart toggle with smooth floating mouseover tooltips + click-to-inspect
 * - Refill urgency tabs, Prescription Expiry Watch, Circadian Consistency & CSV Export
 * @param {HTMLElement} container
 * @param {{ analytics: any, showToast?: (msg: string, type?: string) => void }} state
 */
export function renderAnalyticsView(container, state) {
  let selectedDayIdx = -1;
  let chartMode = "bar"; // 'bar' | 'area'
  let runwayFilter = "all"; // 'all' | 'refill' | 'expiry'

  function draw() {
    const data = state.analytics || {};
    const trend = data.daily_trend || [];
    const slots = data.slot_consistency || [];
    const conditions = data.condition_distribution || [];
    const runway = data.refill_runway || [];
    const expiryItems = runway.filter(
      (r) => r.expiry_status === "expired" || r.expiry_status === "expiring_soon"
    );
    const refillItems = runway.filter(
      (r) => r.urgency === "critical" || r.urgency === "warning"
    );

    const visibleRunway = runway.filter((r) => {
      if (runwayFilter === "refill") return r.urgency === "critical" || r.urgency === "warning";
      if (runwayFilter === "expiry") {
        return r.expiry_status === "expired" || r.expiry_status === "expiring_soon";
      }
      return true;
    });

    if (selectedDayIdx >= trend.length) selectedDayIdx = trend.length - 1;
    const selectedDay = selectedDayIdx >= 0 ? trend[selectedDayIdx] : null;

    function exportAnalyticsCsv() {
      const csvCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
      const sections = [
        ["PillSync Adherence & Refill Report"],
        ["Overall Adherence (%)", data.adherence_rate ?? 0],
        ["Current Streak (days)", data.streak_days ?? 0],
        ["Taken Doses (14d)", data.taken_count ?? 0],
        ["Missed Doses (14d)", data.missed_count ?? 0],
        [],
        ["14-Day Adherence Trend"],
        ["Date", "Taken", "Missed", "Adherence (%)"],
        ...trend.map((d) => [d.label, d.taken, d.missed, d.adherence_pct]),
        [],
        ["Refill Prediction & Prescription Expiry Runway"],
        [
          "Medicine",
          "Dosage",
          "Condition",
          "Remaining Stock",
          "Unit",
          "Days Left",
          "Estimated Depletion Date",
          "Recommended Refill Date",
          "Status",
          "Prescription Expiry",
          "Expiry Status",
        ],
        ...runway.map((r) => [
          r.name,
          r.dosage,
          r.condition,
          r.remaining_stock,
          r.unit,
          r.days_remaining,
          r.estimated_depletion_date || "",
          r.recommended_refill_date || "",
          r.status_label,
          r.prescription_expiry || "",
          r.expiry_status || "valid",
        ]),
      ];

      const csv = sections.map((row) => row.map(csvCell).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `pillsync-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      state.showToast?.("Analytics report CSV exported", "success");
    }

    container.innerHTML = `
      <div class="space-y-6 ps-view-enter">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Adherence Reports &amp; Analytics</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Hover or click any day in the 14-day trend, compare circadian windows, and monitor expiry &amp; refill runway.
            </p>
          </div>
          <button type="button" id="an-export-csv"
            class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer">
            ${iconSvg("download", "w-4 h-4")} Export Report CSV
          </button>
        </div>

        <!-- Summary Row -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Overall Adherence</div>
            <div class="font-display text-3xl font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-1">${data.adherence_rate ?? 0}%</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Current Streak</div>
            <div class="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">${data.streak_days ?? 0}d</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Doses Taken (14d)</div>
            <div class="font-display text-3xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">${data.taken_count ?? 0}</div>
          </div>
          <button type="button" data-jump-runway="expiry" class="ps-card ps-card-interactive p-4 text-left cursor-pointer">
            <div class="text-xs text-slate-500">Low Stock / Expiry Alerts</div>
            <div class="font-display text-3xl font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-1">${refillItems.length + expiryItems.length}</div>
          </button>
        </div>

        <!-- 14-Day Trend + Adherence Donut -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section class="lg:col-span-8 ps-card p-5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">14-Day Adherence Trend</h3>
                <p class="text-xs text-slate-500">Hover for instant tooltip or click a point to pin details.</p>
              </div>
              <div class="ps-tab-bar">
                <button type="button" data-an-mode="bar" class="ps-tab ${chartMode === "bar" ? "ps-tab-active" : ""}">Bars</button>
                <button type="button" data-an-mode="area" class="ps-tab ${chartMode === "area" ? "ps-tab-active" : ""}">Area</button>
              </div>
            </div>
            ${renderBarTrendSvg(trend, selectedDayIdx, chartMode)}
            ${
              selectedDay
                ? `
              <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ps-view-enter">
                <div class="flex flex-wrap items-center gap-4">
                  <span class="font-bold text-slate-900 dark:text-white">${escapeHtml(selectedDay.label)}</span>
                  <span class="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">${selectedDay.taken} taken</span>
                  <span class="text-rose-600 dark:text-rose-400 font-semibold tabular-nums">${selectedDay.missed} missed</span>
                  <span class="font-display font-bold text-teal-700 dark:text-teal-400 tabular-nums">${Math.round(selectedDay.adherence_pct || 0)}% adherence</span>
                </div>
                <button type="button" id="an-clear-day" class="text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold cursor-pointer">Clear</button>
              </div>
            `
                : ""
            }
          </section>

          <section class="lg:col-span-4 ps-card p-5 flex flex-col items-center justify-center gap-4">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white self-start">Completion Ratio</h3>
            ${renderDonutSvg(data.adherence_rate ?? 0, 168)}
            <div class="text-xs text-slate-500 text-center tabular-nums">
              ${data.taken_count ?? 0} taken · ${data.missed_count ?? 0} missed logged doses
            </div>
          </section>
        </div>

        <!-- Prescription Expiry Watch -->
        <section class="ps-card p-5 space-y-3">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              ${iconSvg("alert", `w-4 h-4 ${expiryItems.length > 0 ? "text-amber-600" : "text-emerald-600"}`)}
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Prescription Expiry Watch</h3>
            </div>
            <span class="text-xs text-slate-500">${expiryItems.length} attention item(s)</span>
          </div>
          ${
            expiryItems.length === 0
              ? `<p class="text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl px-4 py-3 font-medium">All active prescriptions with expiry dates are valid beyond 30 days.</p>`
              : `
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  ${expiryItems
                    .map((r) => {
                      const isExpired = r.expiry_status === "expired";
                      return `
                        <div class="rounded-xl border p-3.5 ${
                          isExpired
                            ? "border-rose-300 bg-rose-50/60 dark:border-rose-800 dark:bg-rose-950/30"
                            : "border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/30"
                        }">
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-semibold text-sm text-slate-900 dark:text-white">${escapeHtml(r.name)}</span>
                            <span class="text-[11px] font-bold ${
                              isExpired ? "text-rose-700 dark:text-rose-300" : "text-amber-700 dark:text-amber-300"
                            }">${isExpired ? "Expired" : "Expiring Soon"}</span>
                          </div>
                          <p class="text-xs text-slate-600 dark:text-slate-300 mt-1">
                            ${escapeHtml(r.dosage)} · ${escapeHtml(r.condition)}
                          </p>
                          <p class="text-[11px] font-semibold mt-1.5 font-mono-tabular ${
                            isExpired ? "text-rose-700 dark:text-rose-300" : "text-amber-700 dark:text-amber-300"
                          }">
                            ${escapeHtml(r.prescription_expiry || "—")}
                            (${isExpired ? `${Math.abs(r.expiry_days_left)}d ago` : `in ${r.expiry_days_left}d`})
                          </p>
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `
          }
        </section>

        <!-- Circadian Slot Consistency & Condition Distribution -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section class="ps-card p-5 space-y-3.5">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Circadian Slot Consistency</h3>
            ${slots
              .map(
                (s) => `
              <div>
                <div class="flex justify-between text-xs font-semibold mb-1.5">
                  <span>${escapeHtml(s.slot)}</span>
                  <span class="tabular-nums text-slate-600 dark:text-slate-300">${s.rate}% (${s.taken} taken / ${s.missed} missed)</span>
                </div>
                ${renderProgressBarHtml(s.rate, s.rate >= 80 ? "#0F766E" : s.rate >= 50 ? "#D97706" : "#DC2626")}
              </div>
            `
              )
              .join("")}
          </section>

          <section class="ps-card p-5 space-y-3">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Condition Coverage</h3>
            ${
              conditions.length === 0
                ? `<p class="text-sm text-slate-500">No active medications grouped yet.</p>`
                : `
                  <div class="space-y-2.5">
                    ${conditions
                      .map(
                        (c) => `
                      <div class="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <span class="font-semibold text-slate-900 dark:text-white">${escapeHtml(c.condition)}</span>
                        <span class="text-slate-500 tabular-nums">${c.count} medicine(s) · avg ${c.avg_days_left}d runway</span>
                      </div>
                    `
                      )
                      .join("")}
                  </div>
                `
            }
          </section>
        </div>

        <!-- Refill Runway Table with Filter Tabs -->
        <section id="an-runway-section" class="ps-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Predicted Refill Runway &amp; Expiry Analytics</h3>
            <div class="ps-tab-bar">
              <button type="button" data-runway-filter="all" class="ps-tab ${runwayFilter === "all" ? "ps-tab-active" : ""}">All (${runway.length})</button>
              <button type="button" data-runway-filter="refill" class="ps-tab ${runwayFilter === "refill" ? "ps-tab-active" : ""}">Refill Soon (${refillItems.length})</button>
              <button type="button" data-runway-filter="expiry" class="ps-tab ${runwayFilter === "expiry" ? "ps-tab-active" : ""}">Expiry Alerts (${expiryItems.length})</button>
            </div>
          </div>

          ${
            visibleRunway.length === 0
              ? `<p class="text-sm text-slate-500 py-6 text-center">No medications match this filter.</p>`
              : `
                <div class="overflow-x-auto">
                  <table class="w-full text-left text-xs">
                    <thead>
                      <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th class="py-2 pr-3 font-semibold">Medicine</th>
                        <th class="py-2 pr-3 font-semibold">Condition</th>
                        <th class="py-2 pr-3 font-semibold">Stock</th>
                        <th class="py-2 pr-3 font-semibold">Days Left</th>
                        <th class="py-2 pr-3 font-semibold">Depletion Date</th>
                        <th class="py-2 pr-3 font-semibold">Recommended Refill</th>
                        <th class="py-2 pr-3 font-semibold">Rx Expiry</th>
                        <th class="py-2 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                      ${visibleRunway
                        .map(
                          (r) => `
                        <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">${escapeHtml(r.name)} (${escapeHtml(r.dosage)})</td>
                          <td class="py-2.5 pr-3">${escapeHtml(r.condition)}</td>
                          <td class="py-2.5 pr-3 tabular-nums">${r.remaining_stock} ${escapeHtml(r.unit)}</td>
                          <td class="py-2.5 pr-3 font-semibold tabular-nums">${r.days_remaining} days</td>
                          <td class="py-2.5 pr-3 font-mono-tabular">${escapeHtml(r.estimated_depletion_date || "—")}</td>
                          <td class="py-2.5 pr-3 font-mono-tabular">${escapeHtml(r.recommended_refill_date)}</td>
                          <td class="py-2.5 pr-3 font-mono-tabular ${
                            r.expiry_status === "expired"
                              ? "text-rose-600 dark:text-rose-400 font-semibold"
                              : r.expiry_status === "expiring_soon"
                              ? "text-amber-600 dark:text-amber-400 font-semibold"
                              : ""
                          }">
                            ${escapeHtml(r.prescription_expiry || "—")}
                            ${
                              r.expiry_days_left !== null && r.expiry_days_left !== undefined
                                ? ` (${r.expiry_days_left}d)`
                                : ""
                            }
                          </td>
                          <td class="py-2.5 font-semibold ${
                            r.urgency === "critical"
                              ? "text-rose-600 dark:text-rose-400"
                              : r.urgency === "warning"
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-emerald-700 dark:text-emerald-400"
                          }">${escapeHtml(r.status_label)}</td>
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
      </div>
    `;

    bindChartTooltips(container);

    container.querySelector("#an-export-csv")?.addEventListener("click", exportAnalyticsCsv);
    container.querySelectorAll("[data-an-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        chartMode = btn.getAttribute("data-an-mode") || "bar";
        draw();
      });
    });
    container.querySelectorAll("[data-trend-idx]").forEach((bar) => {
      bar.addEventListener("click", () => {
        const idx = Number(bar.getAttribute("data-trend-idx"));
        selectedDayIdx = selectedDayIdx === idx ? -1 : idx;
        draw();
      });
    });
    container.querySelector("#an-clear-day")?.addEventListener("click", () => {
      selectedDayIdx = -1;
      draw();
    });
    container.querySelectorAll("[data-runway-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        runwayFilter = btn.getAttribute("data-runway-filter") || "all";
        draw();
      });
    });
    container.querySelector("[data-jump-runway]")?.addEventListener("click", () => {
      runwayFilter = expiryItems.length > 0 ? "expiry" : "refill";
      draw();
      container.querySelector("#an-runway-section")?.scrollIntoView({ behavior: "smooth" });
    });
  }

  draw();
}
