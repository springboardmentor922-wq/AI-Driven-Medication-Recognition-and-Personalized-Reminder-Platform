import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Sunrise,
  X,
} from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";

const SLOT_META = [
  { key: "morning", label: "Morning Window", windowText: "07:00 – 11:00", icon: Sunrise },
  { key: "afternoon", label: "Afternoon Window", windowText: "12:00 – 16:30", icon: Sun },
  { key: "night", label: "Night Window", windowText: "19:30 – 23:00", icon: Moon },
];

export default function DailyPillbox({
  doses,
  medications,
  analytics,
  activePatientId,
  loading,
  onDoseAction,
  onNavigate,
  onRefillQuick,
  onAddPatient,
}) {
  const [slotFilter, setSlotFilter] = useState("all");
  const [busyDoseId, setBusyDoseId] = useState(null);
  const [simMedId, setSimMedId] = useState(null);
  const [simAdherencePct, setSimAdherencePct] = useState(100);

  const todayStats = useMemo(() => {
    const total = doses.length;
    const taken = doses.filter((d) => d.status === "taken").length;
    const missed = doses.filter((d) => d.status === "missed").length;
    const snoozed = doses.filter((d) => d.status === "snoozed").length;
    const pending = doses.filter((d) => d.status === "pending").length;
    const pct = total > 0 ? Math.round((taken / total) * 100) : 0;
    return { total, taken, missed, snoozed, pending, pct };
  }, [doses]);

  const urgentRefills = useMemo(
    () =>
      medications
        .filter((m) => m.refill_prediction && m.refill_prediction.urgency !== "nominal")
        .sort((a, b) => a.refill_prediction.days_remaining - b.refill_prediction.days_remaining),
    [medications]
  );

  const selectedSimMed = useMemo(() => {
    if (!medications.length) return null;
    return medications.find((m) => m.id === simMedId) || medications[0];
  }, [medications, simMedId]);

  const simulatedRunway = useMemo(() => {
    if (!selectedSimMed) return null;
    const baseDaily =
      Math.max(0.25, Number(selectedSimMed.qty_per_dose || 1)) *
      Math.max(1, Number(selectedSimMed.frequency_per_day || 1));
    const effectiveDaily = Math.max(0.1, baseDaily * (simAdherencePct / 100));
    const days = Number((selectedSimMed.remaining_stock / effectiveDaily).toFixed(1));
    const depDate = new Date();
    depDate.setDate(depDate.getDate() + Math.round(days));
    const refillDate = new Date(depDate);
    refillDate.setDate(refillDate.getDate() - Number(selectedSimMed.lead_time_days || 5));
    return {
      effectiveDaily: effectiveDaily.toFixed(2),
      days,
      depletionDate: depDate.toISOString().slice(0, 10),
      refillDate: refillDate.toISOString().slice(0, 10),
    };
  }, [selectedSimMed, simAdherencePct]);

  async function handleAction(doseId, action) {
    setBusyDoseId(doseId);
    try {
      await onDoseAction(doseId, action);
    } finally {
      setBusyDoseId(null);
    }
  }

  const ringData = [
    { name: "Taken", value: todayStats.taken || 0 },
    { name: "Remaining", value: Math.max(0, todayStats.total - todayStats.taken) || (todayStats.total === 0 ? 1 : 0) },
  ];

  const visibleSlots =
    slotFilter === "all" ? SLOT_META : SLOT_META.filter((s) => s.key === slotFilter);

  if (loading && doses.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-32 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Today&apos;s Medication Schedule
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {todayStats.taken} of {todayStats.total} doses taken
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
              <span className="tabular-nums">{todayStats.pending} pending</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{todayStats.snoozed} snoozed</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{todayStats.missed} missed</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium text-slate-900 dark:text-slate-200">
                14-day adherence {analytics?.adherence_rate ?? 0}%
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="w-24 h-24 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={ringData}
                    dataKey="value"
                    innerRadius={31}
                    outerRadius={42}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                  >
                    <Cell fill="#0F766E" />
                    <Cell fill="#E2E8F0" />
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="font-mono-tabular text-base font-semibold text-slate-900 dark:text-white">
                  {todayStats.pct}%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Streak & Refill Alert Summary */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Consistency Streak
              </p>
              <p className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {analytics?.streak_days ?? 0} days
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Low-Stock Watch
              </p>
              <p
                className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                  urgentRefills.length > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {urgentRefills.length} alerts
              </p>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
              {urgentRefills[0]
                ? `${urgentRefills[0].name} · ${urgentRefills[0].refill_prediction.days_remaining}d remaining`
                : "All medication stock levels healthy"}
            </span>
            <button
              type="button"
              onClick={() => onNavigate("medications")}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
            >
              Manage Stock
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Circadian Pillbox Schedule + Interactive Refill Simulator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        <div className="xl:col-span-8 space-y-6">
          {/* Segmented Window Filter */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
              {[
                { key: "all", label: "All Windows" },
                { key: "morning", label: "Morning" },
                { key: "afternoon", label: "Afternoon" },
                { key: "night", label: "Night" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSlotFilter(tab.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    slotFilter === tab.key
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigate("ocr")}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-600 transition-colors whitespace-nowrap shrink-0"
            >
              Scan New Prescription
            </button>
          </div>

          {!activePatientId ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                No patient profile created yet
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Create your first patient profile to begin adding medications, scanning prescriptions,
                and tracking daily reminders.
              </p>
              {onAddPatient && (
                <button
                  type="button"
                  onClick={onAddPatient}
                  className="mt-5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
                >
                  Create First Patient Profile
                </button>
              )}
            </div>
          ) : doses.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                No doses scheduled for today
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Add a medication manually or scan a prescription label with Tesseract OCR to build
                today&apos;s automated reminder timeline.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("medications")}
                className="mt-5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
              >
                Add First Medication
              </button>
            </div>
          ) : (
            visibleSlots.map((slotInfo) => {
              const slotDoses = doses.filter((d) => d.slot === slotInfo.key);
              const SlotIcon = slotInfo.icon;
              return (
                <section
                  key={slotInfo.key}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                >
                  <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <SlotIcon className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {slotInfo.label}
                      </h3>
                      <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                        {slotInfo.windowText}
                      </span>
                    </div>
                    <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      {slotDoses.filter((d) => d.status === "taken").length}/{slotDoses.length} completed
                    </span>
                  </div>

                  {slotDoses.length === 0 ? (
                    <div className="px-6 py-5 text-sm text-slate-500 dark:text-slate-400">
                      No medications scheduled in this time window.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {slotDoses.map((dose) => {
                        const isBusy = busyDoseId === dose.id;
                        const statusLabel =
                          dose.status === "taken"
                            ? "Taken"
                            : dose.status === "missed"
                            ? "Missed"
                            : dose.status === "snoozed"
                            ? "Snoozed 30m"
                            : "Due";
                        const statusTextClass =
                          dose.status === "taken"
                            ? "text-emerald-700 dark:text-emerald-400"
                            : dose.status === "missed"
                            ? "text-rose-700 dark:text-rose-400"
                            : dose.status === "snoozed"
                            ? "text-amber-700 dark:text-amber-400"
                            : "text-slate-600 dark:text-slate-300";

                        return (
                          <div
                            key={dose.id}
                            className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-3 flex-wrap">
                                <span className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-slate-400">
                                  {dose.scheduled_time}
                                </span>
                                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                                  {dose.medication_name}
                                </h4>
                                <span className={`text-xs font-semibold ${statusTextClass}`}>
                                  {statusLabel}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                <span className="font-mono-tabular">{dose.dosage}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {dose.qty_per_dose} {dose.unit}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{dose.condition_category}</span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-mono-tabular ${
                                    dose.urgency === "critical"
                                      ? "text-rose-600 dark:text-rose-400 font-semibold"
                                      : ""
                                  }`}
                                >
                                  {dose.remaining_stock} {dose.unit} left ({dose.days_remaining}d)
                                </span>
                              </div>
                              {dose.instructions && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {dose.instructions}
                                </p>
                              )}
                            </div>

                            {/* Tactile Dose Action Buttons */}
                            <div className="flex items-center gap-2 shrink-0">
                              {dose.status !== "taken" ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleAction(dose.id, "taken")}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Take Dose
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleAction(dose.id, "snoozed")}
                                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    Snooze
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleAction(dose.id, "missed")}
                                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    Missed
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleAction(dose.id, "pending")}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Undo
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>

        {/* Right Column: Urgent Refill Watch + Interactive Adherence/Refill Simulator */}
        <div className="xl:col-span-4 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Refill Countdown Watch
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                AI Depletion Engine
              </span>
            </div>

            {urgentRefills.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                All active medications have more than 10 days of remaining supply.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {urgentRefills.map((med) => {
                  const pred = med.refill_prediction;
                  const isCritical = pred.urgency === "critical";
                  return (
                    <div key={med.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                            {med.name} · {med.dosage}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                            {med.remaining_stock} {med.unit} left · Depletes {pred.estimated_depletion_date}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${
                            isCritical
                              ? "text-rose-700 dark:text-rose-400"
                              : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {pred.days_remaining}d left
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isCritical ? "bg-rose-600" : "bg-amber-500"
                            }`}
                            style={{ width: `${Math.max(8, pred.stock_percent)}%` }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => onRefillQuick(med)}
                          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          Log +30 Refill
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Interactive What-If Refill Simulator */}
          {selectedSimMed && simulatedRunway && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Refill Runway Simulator
                  </h3>
                </div>
                <span className="text-xs font-mono-tabular text-teal-700 dark:text-teal-400 font-semibold">
                  {simAdherencePct}% adherence
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Explore how dosage consistency shifts the predicted stock depletion and recommended
                pharmacy refill date.
              </p>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Medication
                </label>
                <select
                  value={selectedSimMed.id}
                  onChange={(e) => setSimMedId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {medications.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.remaining_stock} {m.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  <span>Simulated Adherence Rate</span>
                  <span className="font-mono-tabular">{simulatedRunway.effectiveDaily} {selectedSimMed.unit}/day</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={5}
                  value={simAdherencePct}
                  onChange={(e) => setSimAdherencePct(Number(e.target.value))}
                  className="w-full accent-teal-700 cursor-pointer"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Depletion Date</p>
                  <p className="mt-0.5 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
                    {simulatedRunway.depletionDate}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Refill By</p>
                  <p className="mt-0.5 font-mono-tabular text-sm font-semibold text-teal-700 dark:text-teal-400">
                    {simulatedRunway.refillDate}
                  </p>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
