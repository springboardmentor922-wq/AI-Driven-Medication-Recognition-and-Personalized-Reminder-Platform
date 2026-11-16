import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function AnalyticsView({ analytics, loading }) {
  if (loading && !analytics) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  const data = analytics || {
    adherence_rate: 0,
    streak_days: 0,
    taken_count: 0,
    missed_count: 0,
    low_stock_count: 0,
    daily_trend: [],
    slot_consistency: [],
    condition_distribution: [],
    refill_runway: [],
  };

  const hasActivity =
    (data.active_medications ?? 0) > 0 || data.taken_count > 0 || data.missed_count > 0;

  if (!hasActivity) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          No adherence analytics yet
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Add medications and log daily doses in the Daily Pillbox to populate 14-day adherence trends,
          window consistency, and refill runway forecasts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">14-Day Adherence</p>
          <p className="mt-1.5 font-display text-3xl font-bold text-slate-900 dark:text-white font-mono-tabular">
            {data.adherence_rate}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {data.taken_count} taken · {data.missed_count} missed
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Consistency Streak</p>
          <p className="mt-1.5 font-display text-3xl font-bold text-teal-700 dark:text-teal-400 font-mono-tabular">
            {data.streak_days}d
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Zero missed doses streak
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Prescriptions</p>
          <p className="mt-1.5 font-display text-3xl font-bold text-slate-900 dark:text-white font-mono-tabular">
            {data.active_medications ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Across {data.condition_distribution.length} conditions
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Refill Attention</p>
          <p
            className={`mt-1.5 font-display text-3xl font-bold font-mono-tabular ${
              data.low_stock_count > 0
                ? "text-amber-600 dark:text-amber-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {data.low_stock_count}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Meds within 10-day window
          </p>
        </div>
      </div>

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 14-Day Adherence Area Chart */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                14-Day Adherence Trend
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Daily percentage of scheduled doses marked taken
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-teal-700 dark:text-teal-400 font-semibold">
              Target 90%+
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.daily_trend} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="adherenceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F766E" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0F766E" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #CBD5E1",
                    fontSize: "12px",
                  }}
                  formatter={(value) => [`${value}%`, "Adherence"]}
                />
                <ReferenceLine y={90} stroke="#94A3B8" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="adherence_pct"
                  stroke="#0F766E"
                  strokeWidth={2.5}
                  fill="url(#adherenceGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Time-of-Day Slot Consistency */}
        <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="mb-6">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Window Consistency
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Adherence rate across Morning, Afternoon, and Night
            </p>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.slot_consistency} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="slot"
                  tick={{ fontSize: 12, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #CBD5E1",
                    fontSize: "12px",
                  }}
                  formatter={(value) => [`${value}%`, "Completion"]}
                />
                <Bar dataKey="rate" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {data.slot_consistency.map((entry, idx) => (
                    <Cell
                      key={entry.slot}
                      fill={idx === 0 ? "#0F766E" : idx === 1 ? "#0369A1" : "#334155"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Bottom Row: Refill Runway BarChart + Condition Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Predicted Stock Runway (Days)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Days until estimated depletion with 5-day refill lead threshold
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.refill_runway}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748B" }} unit="d" />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  tick={{ fontSize: 12, fill: "#475569" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #CBD5E1",
                    fontSize: "12px",
                  }}
                  formatter={(value) => [`${value} days`, "Runway"]}
                />
                <ReferenceLine x={5} stroke="#DC2626" strokeDasharray="3 3" />
                <Bar dataKey="days_remaining" radius={[0, 6, 6, 0]} maxBarSize={22}>
                  {data.refill_runway.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.urgency === "critical"
                          ? "#DC2626"
                          : entry.urgency === "warning"
                          ? "#D97706"
                          : "#0F766E"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Condition Refill Summary
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="text-left font-medium px-6 py-3">Medication</th>
                  <th className="text-right font-medium px-4 py-3">Stock</th>
                  <th className="text-right font-medium px-6 py-3">Refill Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.refill_runway.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-6 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{row.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {row.condition} · {row.dosage}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                      {row.remaining_stock} {row.unit}
                    </td>
                    <td
                      className={`px-6 py-3 text-right font-mono-tabular font-medium ${
                        row.urgency === "critical"
                          ? "text-rose-700 dark:text-rose-400"
                          : row.urgency === "warning"
                          ? "text-amber-700 dark:text-amber-400"
                          : "text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {row.recommended_refill_date}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
