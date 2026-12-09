"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, useCaregiver } from "@/hooks";
import api from "@/services/api";
import { calculateRefillEstimate } from "@/lib";
import {
  Users,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ChevronRight,
  TrendingUp,
  Bell,
  Clock,
  Check,
  X,
  Pill,
} from "lucide-react";

export default function CaregiverDashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { patients, assignments, acceptInvitation } = useCaregiver();
  const [alertFilter, setAlertFilter] = useState("all"); // "all" | "missed" | "refill"
  const [acceptingId, setAcceptingId] = useState(null);
  const [fallbackRefillAlerts, setFallbackRefillAlerts] = useState([]);

  // Fallback: if backend hasn't restarted to include lowStockMedications, compute from patient medications
  useEffect(() => {
    const needsFallback = (patients || []).filter(
      (p) => !Array.isArray(p.lowStockMedications) && (p.lowStockCount || 0) > 0
    );
    if (needsFallback.length === 0) {
      setFallbackRefillAlerts([]);
      return;
    }

    let isMounted = true;
    Promise.all(
      needsFallback.map(async (p) => {
        try {
          const meds = await api.caregiver.getPatientMedications(p.patientId);
          return (Array.isArray(meds) ? meds : [])
            .filter((m) => m.status === "active")
            .map((m) => {
              const est = calculateRefillEstimate(m, []);
              return {
                id: m.id || m._id,
                name: m.name,
                strength: m.strength || "",
                currentStock: m.currentStock,
                dosageUnit: m.dosageUnit || "tablet",
                remainingDays: est.remainingDays,
                depletionDate: est.depletionDate,
                isLowStock: est.isLowStock,
                isCritical: est.isCritical,
                kind: "refill",
                patientId: p.patientId,
                patientName: p.name,
              };
            })
            .filter((m) => m.isLowStock);
        } catch {
          return [];
        }
      })
    ).then((nested) => {
      if (isMounted) {
        setFallbackRefillAlerts(nested.flat());
      }
    });

    return () => {
      isMounted = false;
    };
  }, [patients]);

  const totalPatients = patients.length;
  const avgAdherence =
    totalPatients > 0
      ? Math.round(
          patients.reduce((acc, p) => acc + (p.adherencePercentage ?? 100), 0) / totalPatients
        )
      : 100;

  const pendingInvitations = (assignments || []).filter((a) => a.status === "pending");

  const missedAlerts = patients.flatMap((p) =>
    (p.missedDoseAlerts || []).map((alert) => ({
      ...alert,
      kind: "missed",
      patientId: p.patientId,
      patientName: p.name,
    }))
  );

  const backendRefillAlerts = patients.flatMap((p) =>
    (p.lowStockMedications || []).map((med) => ({
      ...med,
      kind: "refill",
      patientId: p.patientId,
      patientName: p.name,
    }))
  );

  const refillAlerts =
    backendRefillAlerts.length > 0 ? backendRefillAlerts : fallbackRefillAlerts;

  const totalMissed =
    missedAlerts.length > 0
      ? missedAlerts.length
      : patients.reduce((acc, p) => acc + (p.missedDosesLast7Days || 0), 0);
  const totalLowStock =
    refillAlerts.length > 0
      ? refillAlerts.length
      : patients.reduce((acc, p) => acc + (p.lowStockCount || 0), 0);

  const criticalRefillsCount = refillAlerts.filter((r) => r.isCritical).length;
  const allAlerts = [...missedAlerts, ...refillAlerts];
  const displayedAlerts =
    alertFilter === "missed"
      ? missedAlerts
      : alertFilter === "refill"
        ? refillAlerts
        : allAlerts;

  const patientsOnTrack = patients.filter((p) => (p.adherencePercentage ?? 100) >= 80).length;

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (avgAdherence / 100) * circumference;

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const handleAcceptInvite = async (assignId) => {
    setAcceptingId(assignId);
    try {
      await acceptInvitation(assignId);
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* ======================================================== */}
      {/* 4 Summary Metric Cards (Matches Patient Dashboard Style) */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Monitored Patients (Soft Blue Tint) */}
        <div className="bg-[#f0f5ff] border border-[#d6e4ff] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Monitored Patients
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {totalPatients}
            </div>
            <div className="text-xs text-slate-500 mt-1 font-medium">
              Authorized delegations
            </div>
          </div>
          <div className="w-13 h-13 bg-[#dae7ff] text-blue-600 flex items-center justify-center shadow-xs">
            <Users className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Average Adherence (Soft Green Tint) */}
        <div className="bg-[#eefdf2] border border-[#cef6d8] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Average Adherence
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {avgAdherence}%
            </div>
            <div className="text-xs text-emerald-700 mt-1 font-semibold">
              {patientsOnTrack} of {totalPatients} On Track
            </div>
          </div>
          <div className="w-13 h-13 bg-[#d1f7dc] text-emerald-600 flex items-center justify-center shadow-xs">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Missed Doses (Soft Amber Tint) */}
        <div className="bg-[#fff9ed] border border-[#fde8c2] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Missed Doses
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {totalMissed}
            </div>
            <div className="text-xs text-amber-700 mt-1 font-semibold">
              7-Day Patient Window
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
              {totalLowStock}
            </div>
            <div className="text-xs text-purple-700 mt-1 font-medium">
              {criticalRefillsCount} Critical Refills
            </div>
          </div>
          <div className="w-13 h-13 bg-[#f4e0ff] text-purple-600 flex items-center justify-center shadow-xs">
            <RefreshCw className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Pending Caregiver Invitations (when applicable) */}
      {pendingInvitations.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 p-4 shadow-xs space-y-2">
          <div className="font-bold text-amber-900 text-xs uppercase tracking-wider flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-700" />
            <span>Pending Patient Authorization Invitations ({pendingInvitations.length})</span>
          </div>
          <div className="space-y-2">
            {pendingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="bg-white border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">{inv.patientName}</span>{" "}
                  <span className="text-slate-500 font-mono">({inv.patientEmail})</span> invited you to monitor their medication schedule.
                </div>
                <button
                  type="button"
                  disabled={acceptingId === inv.id}
                  onClick={() => handleAcceptInvite(inv.id)}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
                >
                  {acceptingId === inv.id ? "Accepting..." : "Accept & Monitor"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 12-Column Split Grid (Monotonic with Patient Dashboard)  */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Assigned Patients + Overall Adherence Ring */}
        <div className="lg:col-span-5 space-y-6">
          {/* Assigned Patients List Card */}
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                Assigned Patients
              </h3>
              <Link
                href="/caregiver/patients"
                className="text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
              >
                View All ({patients.length})
              </Link>
            </div>

            <div className="divide-y divide-slate-100 mt-2">
              {patients.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  No authorized patients assigned yet.
                </div>
              ) : (
                patients.slice(0, 4).map((pat) => (
                  <div
                    key={pat.patientId}
                    onClick={() => router.push(`/caregiver/patients?id=${pat.patientId}`)}
                    className="py-3 flex items-center justify-between gap-3 group hover:bg-slate-50/60 px-2 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm shrink-0 border border-blue-100">
                        {pat.name ? pat.name.charAt(0).toUpperCase() : "P"}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm truncate">
                          {pat.name}
                        </div>
                        <div className="text-xs text-slate-500 font-medium truncate">
                          {pat.activeMedicineCount} Active Meds • {pat.adherencePercentage ?? 100}% Adherence
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5">
                        Missed: {pat.missedDosesLast7Days || 0}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Circular Adherence Ring Card */}
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                Patient Adherence
              </h3>
              <span className="text-xs font-semibold text-slate-500">7-Day Analysis</span>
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
                    {avgAdherence}%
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
                    Patients On Track:
                  </span>
                  <span className="font-mono font-bold text-sm">{patientsOnTrack}</span>
                </div>

                <div className="flex items-center justify-between sm:justify-start gap-3 p-2 bg-rose-50 text-rose-900 border border-rose-100">
                  <span className="flex items-center gap-1.5 font-bold">
                    <X className="w-3.5 h-3.5 text-rose-600" />
                    Missed Doses (7d):
                  </span>
                  <span className="font-mono font-bold text-sm">{totalMissed}</span>
                </div>

                <div className="flex items-center justify-between sm:justify-start gap-3 p-2 bg-slate-50 text-slate-800 border border-slate-200">
                  <span className="flex items-center gap-1.5 font-bold">
                    <Pill className="w-3.5 h-3.5 text-slate-600" />
                    Refill Warnings:
                  </span>
                  <span className="font-mono font-bold text-sm">{totalLowStock}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Missed-Dose Alerts & Refill Notifications */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-600" />
                <h3 className="font-extrabold text-slate-900 text-base">
                  Missed-Dose & Refill Alerts
                </h3>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-slate-500 bg-slate-100 px-2.5 py-1 font-medium">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>{todayFormatted}</span>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-2 mt-4 mb-4">
              <button
                type="button"
                onClick={() => setAlertFilter("all")}
                className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  alertFilter === "all"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All Alerts ({allAlerts.length})
              </button>
              <button
                type="button"
                onClick={() => setAlertFilter("missed")}
                className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  alertFilter === "missed"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Missed Doses ({missedAlerts.length})
              </button>
              <button
                type="button"
                onClick={() => setAlertFilter("refill")}
                className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  alertFilter === "refill"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Refill Alerts ({refillAlerts.length})
              </button>
            </div>

            {/* Alert Rows */}
            <div className="space-y-2.5">
              {displayedAlerts.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs bg-slate-50 border border-slate-100">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                  <span>No active missed-dose or refill alerts in this filter.</span>
                </div>
              ) : (
                displayedAlerts.map((item) => {
                  const isMissed = item.kind === "missed";
                  return (
                    <div
                      key={`${item.kind}_${item.patientId}_${item.id}`}
                      className="p-3.5 border border-slate-200/80 bg-slate-50/40 hover:bg-white transition-colors flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-2.5 h-2.5 shrink-0 ${
                            isMissed
                              ? "bg-rose-500"
                              : item.isCritical
                                ? "bg-rose-500"
                                : "bg-amber-400"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-sm truncate">
                            {item.patientName} — {isMissed ? item.medicineName : item.name}
                            {item.strength ? (
                              <span className="ml-1.5 text-xs font-mono text-slate-500">
                                ({item.strength})
                              </span>
                            ) : null}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {isMissed
                              ? `Missed scheduled dose on ${item.date}`
                              : `${item.currentStock} ${item.dosageUnit}(s) left • ${
                                  item.remainingDays === Infinity
                                    ? "Check stock"
                                    : `${item.remainingDays} day(s) remaining (${item.depletionDate})`
                                }`}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-slate-600 bg-white border border-slate-200 px-2 py-1">
                          {isMissed ? item.scheduledTime : item.isCritical ? "CRITICAL" : "LOW STOCK"}
                        </span>
                        <Link
                          href={`/caregiver/patients?id=${item.patientId}`}
                          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] transition-colors"
                        >
                          Inspect
                        </Link>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
