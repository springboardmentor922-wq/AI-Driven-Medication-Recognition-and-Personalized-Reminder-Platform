import { escapeHtml, renderBarTrendSvg, renderDonutSvg } from "../utils.js";

/**
 * Adherence Analytics & Reports View (pure SVG + CSS charts, no React/Recharts).
 * @param {HTMLElement} container
 * @param {{ analytics: any }} state
 */
export function renderAnalyticsView(container, state) {
  const data = state.analytics || {};
  const trend = data.daily_trend || [];
  const slots = data.slot_consistency || [];
  const conditions = data.condition_distribution || [];
  const runway = data.refill_runway || [];

  container.innerHTML = `
    <div class="space-y-6">
      <div>
        <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Adherence Reports &amp; Analytics</h2>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          14-day adherence performance, circadian dose consistency, condition coverage, and refill runway.
        </p>
      </div>

      <!-- Summary Row -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="ps-card p-4">
          <div class="text-xs text-slate-500">Overall Adherence</div>
          <div class="font-display text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-1">${data.adherence_rate ?? 0}%</div>
        </div>
        <div class="ps-card p-4">
          <div class="text-xs text-slate-500">Current Streak</div>
          <div class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">${data.streak_days ?? 0} days</div>
        </div>
        <div class="ps-card p-4">
          <div class="text-xs text-slate-500">Doses Taken (14d)</div>
          <div class="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">${data.taken_count ?? 0}</div>
        </div>
        <div class="ps-card p-4">
          <div class="text-xs text-slate-500">Low Stock Alerts</div>
          <div class="font-display text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-1">${data.low_stock_count ?? 0}</div>
        </div>
      </div>

      <!-- 14-Day Trend + Adherence Donut -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section class="lg:col-span-8 ps-card p-5">
          <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-3">14-Day Adherence Trend</h3>
          ${renderBarTrendSvg(trend)}
        </section>

        <section class="lg:col-span-4 ps-card p-5 flex flex-col items-center justify-center gap-4">
          <h3 class="font-display text-base font-bold text-slate-900 dark:text-white self-start">Completion Ratio</h3>
          ${renderDonutSvg(data.adherence_rate ?? 0, 160)}
          <div class="text-xs text-slate-500 text-center">
            ${data.taken_count ?? 0} taken vs ${data.missed_count ?? 0} missed logged doses
          </div>
        </section>
      </div>

      <!-- Circadian Slot Consistency & Condition Distribution -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section class="ps-card p-5 space-y-3">
          <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Circadian Slot Consistency</h3>
          ${slots
            .map(
              (s) => `
            <div>
              <div class="flex justify-between text-xs font-semibold mb-1">
                <span>${escapeHtml(s.slot)}</span>
                <span class="tabular-nums">${s.rate}% (${s.taken} taken / ${s.missed} missed)</span>
              </div>
              <div class="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div class="h-full rounded-full bg-teal-600" style="width:${Math.min(100, Math.max(0, s.rate))}%"></div>
              </div>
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

      <!-- Refill Runway Table -->
      <section class="ps-card p-5">
        <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-3">Predicted Refill Runway</h3>
        ${
          runway.length === 0
            ? `<p class="text-sm text-slate-500">No active medications.</p>`
            : `
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead>
                    <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th class="py-2 pr-3 font-semibold">Medicine</th>
                      <th class="py-2 pr-3 font-semibold">Condition</th>
                      <th class="py-2 pr-3 font-semibold">Stock</th>
                      <th class="py-2 pr-3 font-semibold">Days Left</th>
                      <th class="py-2 pr-3 font-semibold">Recommended Refill</th>
                      <th class="py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                    ${runway
                      .map(
                        (r) => `
                      <tr>
                        <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">${escapeHtml(r.name)} (${escapeHtml(r.dosage)})</td>
                        <td class="py-2.5 pr-3">${escapeHtml(r.condition)}</td>
                        <td class="py-2.5 pr-3 tabular-nums">${r.remaining_stock} ${escapeHtml(r.unit)}</td>
                        <td class="py-2.5 pr-3 font-semibold tabular-nums">${r.days_remaining} days</td>
                        <td class="py-2.5 pr-3 font-mono-tabular">${escapeHtml(r.recommended_refill_date)}</td>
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
}
