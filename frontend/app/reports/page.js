"use client";
import React, { useState } from "react";
import { useSchedule } from "@/hooks";
import { GovBreadcrumbs, GovNoticeBanner, GovStatCard, GovBadge } from "@/components/common";
import { calculateAdherence } from "@/lib";
import { BarChart2, TrendingUp, CheckCircle, XCircle, AlertCircle, Info, Calendar } from "lucide-react";

export default function ReportsPage() {
  const { history } = useSchedule();
  const [periodDays, setPeriodDays] = useState(7);

  const adherence = calculateAdherence(history, periodDays);

  // Group history by date for daily compliance table
  const dailyGroups = {};
  history.forEach((d) => {
    if (!dailyGroups[d.date]) {
      dailyGroups[d.date] = { date: d.date, taken: 0, missed: 0, pending: 0 };
    }
    if (d.status === "taken") dailyGroups[d.date].taken++;
    if (d.status === "missed") dailyGroups[d.date].missed++;
    if (d.status === "pending") dailyGroups[d.date].pending++;
  });

  const dailyList = Object.values(dailyGroups).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Patient Portal", href: "/dashboard" },
          { label: "Medication Adherence Compliance Reports" },
        ]}
      />

      {/* Top Header & Period Selector */}
      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Adherence Reports & Analytics
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Review your medication consistency to share with your healthcare provider.
            </p>
          </div>

          <div className="flex items-center gap-2 border border-slate-200 p-1.5 bg-slate-50 rounded-lg text-sm">
            <span className="font-semibold text-slate-700 mr-1 text-sm">Period:</span>
            <button
              onClick={() => setPeriodDays(7)}
              className={`px-3 py-1.5 font-semibold rounded-md text-sm border ${
                periodDays === 7
                  ? "bg-[#0b386b] text-white border-[#0b386b]"
                  : "bg-white text-slate-800 border-slate-300 hover:bg-slate-100"
              }`}
            >
              7 Days
            </button>
            <button
              onClick={() => setPeriodDays(14)}
              className={`px-2.5 py-1 font-semibold rounded-sm border ${
                periodDays === 14
                  ? "bg-[#0b386b] text-white border-[#0b386b]"
                  : "bg-white text-slate-800 border-slate-300 hover:bg-slate-100"
              }`}
            >
              14 Days
            </button>
            <button
              onClick={() => setPeriodDays(30)}
              className={`px-2.5 py-1 font-semibold rounded-sm border ${
                periodDays === 30
                  ? "bg-[#0b386b] text-white border-[#0b386b]"
                  : "bg-white text-slate-800 border-slate-300 hover:bg-slate-100"
              }`}
            >
              30 Days
            </button>
          </div>
        </div>
      </div>

      {/* Key Metric Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <GovStatCard
          title="Overall Adherence Rate"
          value={`${adherence.percentage}%`}
          subtitle={`Formula: (${adherence.takenCount} / ${adherence.totalEligible}) × 100`}
          icon={TrendingUp}
          badge={
            adherence.percentage >= 80 ? (
              <GovBadge status="taken" label="SATISFACTORY" />
            ) : (
              <GovBadge status="missed" label="BELOW TARGET" />
            )
          }
        />

        <GovStatCard
          title="Confirmed Taken Doses"
          value={adherence.takenCount}
          subtitle="Doses recorded on time"
          icon={CheckCircle}
          badge={<GovBadge status="taken" label="Taken" />}
        />

        <GovStatCard
          title="Recorded Missed Doses"
          value={adherence.missedCount}
          subtitle="Expired beyond grace period"
          icon={XCircle}
          badge={<GovBadge status="missed" label="Missed" />}
        />

        <GovStatCard
          title="Total Eligible Occurrences"
          value={adherence.totalEligible}
          subtitle="Excludes future & pending doses"
          icon={Calendar}
          badge={<GovBadge status="active" label="Eligible" />}
        />
      </div>

      {/* Daily Compliance Breakdown Table */}
      <div className="gov-card border border-slate-300">
        <div className="gov-card-header flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider font-serif">
            Day-by-Day Adherence Audit Breakdown
          </h3>
          <span className="text-xs text-slate-500">
            Past Days Historical Summary
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full gov-table text-left text-xs">
            <thead>
              <tr>
                <th>Date</th>
                <th>Doses Taken</th>
                <th>Doses Missed</th>
                <th>Doses Pending</th>
                <th>Daily Compliance %</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {dailyList.map((day) => {
                const total = day.taken + day.missed;
                const pct = total > 0 ? Math.round((day.taken / total) * 100) : 100;

                return (
                  <tr key={day.date} className="hover:bg-slate-50">
                    <td className="font-mono font-bold text-slate-900 whitespace-nowrap">
                      {day.date}
                    </td>
                    <td className="font-mono text-green-800 font-bold">
                      {day.taken}
                    </td>
                    <td className="font-mono text-red-700 font-bold">
                      {day.missed}
                    </td>
                    <td className="font-mono text-amber-700 font-bold">
                      {day.pending}
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-800 w-10">
                          {pct}%
                        </span>
                        <div className="w-24 bg-slate-200 h-2 border border-slate-300 rounded-sm overflow-hidden">
                          <div
                            className={`h-full ${pct >= 80 ? "bg-[#0b386b]" : "bg-red-700"}`}
                            style={{ width: `${pct}%` }}
                          ></div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <GovBadge
                        status={pct >= 80 ? "taken" : "missed"}
                        label={pct >= 80 ? "COMPLIANT" : "IRREGULAR"}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
