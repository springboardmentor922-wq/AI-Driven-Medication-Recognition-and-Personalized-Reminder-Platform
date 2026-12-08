"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useAuth,
  useMedications,
  useSchedule,
  useRefills,
} from "@/hooks";
import {
  LayoutDashboard,
  Pill,
  ScanLine,
  Calendar,
  RefreshCw,
  History,
  FileBarChart,
  Users,
  LogOut,
  Bell,
  CheckCircle2,
  AlertTriangle,
  Clock,
  TrendingUp,
  Plus,
  ChevronRight,
  ChevronDown,
  User,
  Heart,
  Check,
  X,
  RotateCcw,
} from "lucide-react";
import { calculateAdherence } from "@/lib";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const { medications } = useMedications();
  const { todayDoses, history, markTaken, markMissed, snooze } = useSchedule();
  const { refills, lowStockCount, criticalCount } = useRefills();

  const [scheduleFilter, setScheduleFilter] = useState("all"); // "all" | "pending" | "taken"

  // Redirect if role is caregiver or admin
  React.useEffect(() => {
    if (user?.role === "caregiver") {
      router.push("/caregiver/dashboard");
    } else if (user?.role === "admin") {
      router.push("/admin/dashboard");
    }
  }, [user, router]);

  const [periodDays, setPeriodDays] = useState(7)
  const activeMeds = medications.filter((m) => m.status === "active");
  const adherence = calculateAdherence(history, periodDays);

  const takenToday = todayDoses.filter((d) => d.status === "taken").length;
  const pendingToday = todayDoses.filter((d) => d.status === "pending").length;
  const missedToday = todayDoses.filter((d) => d.status === "missed").length;

  // Filtered doses for today's regimen
  const displayedDoses = todayDoses.filter((d) => {
    if (scheduleFilter === "pending") return d.status === "pending";
    if (scheduleFilter === "taken") return d.status === "taken";
    return true;
  });

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  // Circular progress math for Adherence Ring
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (adherence.rate / 100) * circumference;

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="space-y-6">
      {/* ======================================================== */}
      {/* 4 Summary Metric Cards (Exact Match to Reference Style)  */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Active Medicines (Soft Blue Tint) */}
        <div className="bg-[#f0f5ff] border border-[#d6e4ff] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Active Medicines
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {activeMeds.length}
            </div>
            <div className="text-xs text-slate-500 mt-1 font-medium">
              Currently prescribed
            </div>
          </div>
          <div className="w-13 h-13 bg-[#dbe8fe] text-blue-600 flex items-center justify-center shadow-xs">
            <Pill className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Doses Taken Today (Soft Green Tint) */}
        <div className="bg-[#edfbf2] border border-[#c6f3d5] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Doses Taken Today
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {takenToday}
            </div>
            <div className="text-xs text-slate-500 mt-1 font-medium">
              {pendingToday} Pending • {missedToday} Missed
            </div>
          </div>
          <div className="w-13 h-13 bg-[#d1f7dc] text-emerald-600 flex items-center justify-center shadow-xs">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Missed Doses / Adherence (Soft Amber Tint) */}
        <div className="bg-[#fff9ed] border border-[#fde8c2] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Missed Doses
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {missedToday}
            </div>
            <div className="text-xs text-amber-700 mt-1 font-semibold">
              {adherence.rate}% {periodDays}-Day Adherence
            </div>
          </div>
          <div className="w-13 h-13 bg-[#fdeecf] text-amber-600 flex items-center justify-center shadow-xs">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        {/* Card 4: Refill Alerts (Soft Purple Tint) */}
        <div className="bg-[#fbf2ff] border border-[#f0d6fd] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Refill Alerts
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {lowStockCount}
            </div>
            <div className="text-xs text-purple-700 mt-1 font-medium">
              {criticalCount} Critical Refills
            </div>
          </div>
          <div className="w-13 h-13 bg-[#f4e0ff] text-purple-600 flex items-center justify-center shadow-xs">
            <RefreshCw className="w-6 h-6" />
          </div>
        </div>
      </div>


      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          {/* Active Medications List Card */}
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <Pill className="w-4 h-4 text-blue-600" />
                Active Medications
              </h3>
              <Link
                href="/medications"
                className="text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
              >
                View All ({activeMeds.length})
              </Link>
            </div>

            <div className="divide-y divide-slate-100 mt-2">
              {activeMeds.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  No active medications recorded yet.
                  <div className="mt-2">
                    <Link
                      href="/prescriptions"
                      className="text-blue-600 font-bold hover:underline"
                    >
                      Upload a prescription to begin →
                    </Link>
                  </div>
                </div>
              ) : (
                activeMeds.slice(0, 4).map((med) => (
                  <div
                    key={med.id}
                    className="py-3 flex items-center justify-between gap-3 group hover:bg-slate-50/60 px-2 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm shrink-0 border border-blue-100">
                        <Pill className="w-5 h-5 -rotate-45" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm truncate">
                          {med.name}
                        </div>
                        <div className="text-xs text-slate-500 font-medium">
                          {med.strength || "Standard"} • {med.dosageUnit || "tablet"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5">
                        Stock: {med.currentStock}
                      </span>
                      <Link href="/medications" className="text-slate-400 group-hover:text-blue-600">
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Circular Adherence Ring Card (Exact Match to Reference Style) */}
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                Medication Adherence
              </h3>
              <select
                value={periodDays}
                onChange={(e) => setPeriodDays(Number(e.target.value))}
                className="text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded px-2 py-1 cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value={7}>7-Day Analysis</option>
                <option value={14}>14-Day Analysis</option>
                <option value={30}>30-Day Analysis</option>
              </select>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row items-center justify-around gap-6">
              {/* Circular SVG Ring */}
              <div className="relative flex flex-col items-center justify-center">
                <svg className="w-28 h-28 transform -rotate-90">
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    stroke="#e2e8f0"
                    strokeWidth="9"
                    fill="transparent"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    stroke="#10b981"
                    strokeWidth="9"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-700 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black text-slate-900">
                    {adherence.rate}%
                  </span>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                    Adherence
                  </span>
                </div>
              </div>

              {/* Adherence Breakdown Details */}
              <div className="space-y-2 text-xs font-semibold w-full sm:w-auto">
                <div className="flex items-center justify-between sm:justify-start gap-3 p-2 bg-emerald-50 text-emerald-900 border border-emerald-100">
                  <span className="flex items-center gap-1.5 font-bold">
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Doses Taken:
                  </span>
                  <span className="font-mono font-bold text-sm">{adherence.taken}</span>
                </div>

                <div className="flex items-center justify-between sm:justify-start gap-3 p-2 bg-rose-50 text-rose-900 border border-rose-100">
                  <span className="flex items-center gap-1.5 font-bold">
                    <X className="w-3.5 h-3.5 text-rose-600" />
                    Doses Missed:
                  </span>
                  <span className="font-mono font-bold text-sm">{adherence.missed}</span>
                </div>

                <div className="flex items-center justify-between sm:justify-start gap-3 p-2 bg-slate-50 text-slate-800 border border-slate-200">
                  <span className="flex items-center gap-1.5 font-bold">
                    <Pill className="w-3.5 h-3.5 text-slate-600" />
                    Total Scheduled:
                  </span>
                  <span className="font-mono font-bold text-sm">{adherence.total}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          {/* Today's Medication Schedule Card (Matching Reference Schedule) */}
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                <h3 className="font-extrabold text-slate-900 text-base">
                  Today's Medication Schedule
                </h3>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>{todayFormatted}</span>
              </div>
            </div>

            {/* Filter Tabs (All / Pending / Taken) */}
            <div className="flex items-center gap-2 mt-4">
              <button
                onClick={() => setScheduleFilter("all")}
                className={`px-3.5 py-1.5 text-xs font-bold transition-all ${scheduleFilter === "all"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                All Doses ({todayDoses.length})
              </button>
              <button
                onClick={() => setScheduleFilter("pending")}
                className={`px-3.5 py-1.5 text-xs font-bold transition-all ${scheduleFilter === "pending"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                Pending ({pendingToday})
              </button>
              <button
                onClick={() => setScheduleFilter("taken")}
                className={`px-3.5 py-1.5 text-xs font-bold transition-all ${scheduleFilter === "taken"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                Taken ({takenToday})
              </button>
            </div>

            {/* Scheduled Doses Rows */}
            <div className="mt-4 space-y-2.5">
              {displayedDoses.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  No medication doses scheduled under this filter for today.
                </div>
              ) : (
                displayedDoses.map((dose) => {
                  const med = medications.find((m) => m.id === dose.medicineId) || {};
                  const isTaken = dose.status === "taken";
                  const isMissed = dose.status === "missed";
                  const isPending = dose.status === "pending";

                  return (
                    <div
                      key={dose.id}
                      className="p-3.5 bg-slate-50 border border-slate-200/70 flex flex-wrap items-center justify-between gap-3 hover:border-slate-300 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Dot indicator */}
                        <span
                          className={`w-3 h-3 shrink-0 ${isTaken
                            ? "bg-emerald-500 ring-2 ring-emerald-200"
                            : isMissed
                              ? "bg-rose-500 ring-2 ring-rose-200"
                              : "bg-amber-400 ring-2 ring-amber-200"
                            }`}
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-sm truncate">
                            {med.name || "Scheduled Medication"}
                          </div>
                          <div className="text-xs text-slate-500 font-medium">
                            {med.strength || "Standard"} • 1 {med.dosageUnit || "dose"}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {/* Scheduled Time Pill */}
                        <div className="text-xs font-bold font-mono text-slate-700 bg-white border border-slate-200 px-2.5 py-1 shadow-2xs">
                          {dose.scheduledTime}
                        </div>

                        {/* Action Buttons or Status Badge */}
                        {isTaken && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-100 text-emerald-800 font-bold text-xs">
                            <Check className="w-3.5 h-3.5" /> Taken
                          </span>
                        )}

                        {isMissed && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-rose-100 text-rose-800 font-bold text-xs">
                            <X className="w-3.5 h-3.5" /> Missed
                          </span>
                        )}

                        {isPending && (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => markTaken(dose.id)}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors"
                            >
                              Take
                            </button>
                            <button
                              onClick={() => snooze(dose.id, 15)}
                              className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-800 font-semibold text-xs transition-colors"
                              title="Snooze for 15 minutes"
                            >
                              Snooze
                            </button>
                            <button
                              onClick={() => markMissed(dose.id)}
                              className="px-2.5 py-1 bg-slate-200 hover:bg-rose-100 hover:text-rose-700 text-slate-700 font-semibold text-xs transition-colors"
                              title="Mark as missed"
                            >
                              Miss
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Alerts & Reminders Card (Exact Match to Reference Alerts) */}
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-600" />
                Alerts & Reminders
              </h3>
              <span className="text-xs font-semibold text-slate-400">Real-time alerts</span>
            </div>

            <div className="mt-4 space-y-3">
              {/* Missed Dose Alert */}
              {missedToday > 0 ? (
                <div className="p-3.5 bg-rose-50 border border-rose-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                      <Pill className="w-5 h-5 -rotate-45" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-rose-900">
                        Missed Dose Recorded
                      </div>
                      <div className="text-[11px] text-rose-700">
                        {missedToday} medication dose(s) were missed today.
                      </div>
                    </div>
                  </div>
                  <Link
                    href="/schedule"
                    className="px-3 py-1.5 bg-white text-rose-700 hover:bg-rose-100 border border-rose-300 text-xs font-bold shrink-0 shadow-2xs"
                  >
                    View
                  </Link>
                </div>
              ) : null}

              {/* Refill Needed Alert */}
              {lowStockCount > 0 ? (
                <div className="p-3.5 bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-amber-900">
                        Refill Needed
                      </div>
                      <div className="text-[11px] text-amber-700">
                        {lowStockCount} medication(s) running low on stock (&lt; 7 days).
                      </div>
                    </div>
                  </div>
                  <Link
                    href="/refills"
                    className="px-3 py-1.5 bg-white text-amber-800 hover:bg-amber-100 border border-amber-300 text-xs font-bold shrink-0 shadow-2xs"
                  >
                    View
                  </Link>
                </div>
              ) : null}

              {/* Healthy Status when no alerts */}
              {missedToday === 0 && lowStockCount === 0 && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-emerald-900">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div className="text-xs font-semibold">
                    All medications are well-stocked and scheduled doses are up-to-date!
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
