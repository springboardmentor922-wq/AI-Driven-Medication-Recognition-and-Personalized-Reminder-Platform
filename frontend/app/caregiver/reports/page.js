"use client";
import React, { useState, useEffect } from "react";
import { useCaregiver } from "@/hooks";
import api from "@/services/api";
import { GovBreadcrumbs, GovBadge } from "@/components/common";
import { TrendingUp, CheckCircle2, AlertTriangle, Pill, Users } from "lucide-react";

export default function CaregiverReportsPage() {
  const { patients } = useCaregiver();
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [daysWindow, setDaysWindow] = useState(7);
  const [report, setReport] = useState({
    percentage: 100,
    takenCount: 0,
    missedCount: 0,
    totalEligible: 0,
    recentLogs: [],
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedPatientId && patients.length > 0) {
      setSelectedPatientId(patients[0].patientId);
    }
  }, [patients, selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) return;
    let isMounted = true;
    setLoading(true);
    api.caregiver
      .getPatientAdherence(selectedPatientId, daysWindow)
      .then((res) => {
        if (isMounted && res) setReport(res);
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [selectedPatientId, daysWindow]);

  const currentPatient = patients.find((p) => p.patientId === selectedPatientId);

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Caregiver Portal", href: "/caregiver/dashboard" },
          { label: "Adherence Reports" },
        ]}
      />

      {/* Patient & Period Selector */}
      <div className="bg-white border border-slate-200/80 shadow-xs p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs">
          <Users className="w-4 h-4 text-blue-600" />
          <span className="font-bold text-slate-700">Patient:</span>
          <select
            value={selectedPatientId}
            onChange={(e) => setSelectedPatientId(e.target.value)}
            className="border border-slate-200 bg-slate-50 px-3 py-1.5 rounded font-bold text-slate-900"
          >
            {patients.length === 0 ? (
              <option value="">No assigned patients</option>
            ) : (
              patients.map((p) => (
                <option key={p.patientId} value={p.patientId}>
                  {p.name} ({p.email})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg p-1 text-xs">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDaysWindow(d)}
              className={`px-3 py-1.5 rounded font-bold cursor-pointer transition-colors ${
                daysWindow === d
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-200"
              }`}
            >
              {d} Days
            </button>
          ))}
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#eefdf2] border border-[#cef6d8] p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              {daysWindow}-Day Adherence
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {loading ? "..." : `${report.percentage}%`}
            </div>
            <div className="text-xs text-emerald-700 mt-1 font-medium">
              {currentPatient?.name || "Selected Patient"}
            </div>
          </div>
          <div className="w-12 h-12 bg-[#d1f7dc] text-emerald-600 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#f0f5ff] border border-[#d6e4ff] p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Doses Taken
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {loading ? "..." : report.takenCount}
            </div>
            <div className="text-xs text-slate-500 mt-1 font-medium">
              Out of {report.totalEligible || report.takenCount + report.missedCount} scheduled
            </div>
          </div>
          <div className="w-12 h-12 bg-[#dae7ff] text-blue-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#fff9ed] border border-[#fde8c2] p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Doses Missed
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {loading ? "..." : report.missedCount}
            </div>
            <div className="text-xs text-amber-700 mt-1 font-medium">
              Last {daysWindow} days
            </div>
          </div>
          <div className="w-12 h-12 bg-[#fdeecf] text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Dose History Table */}
      <div className="bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
            <Pill className="w-4 h-4 text-blue-600" />
            Dose Compliance Audit ({(report.recentLogs || []).length})
          </h3>
          <span className="text-xs text-slate-500">Read-Only Report</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full gov-table text-left text-xs">
            <thead>
              <tr>
                <th>Date</th>
                <th>Time</th>
                <th>Medicine</th>
                <th>Dosage</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {(report.recentLogs || []).length > 0 ? (
                report.recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="font-mono text-slate-700">{log.date}</td>
                    <td className="font-mono font-bold text-slate-900">{log.scheduledTime}</td>
                    <td className="font-bold text-slate-900">
                      {log.medicineName} {log.strength && `(${log.strength})`}
                    </td>
                    <td className="text-slate-700">
                      {log.dosagePerIntake} {log.dosageUnit}(s)
                    </td>
                    <td>
                      <GovBadge status={log.status} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No dose outcomes recorded in this {daysWindow}-day window.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
