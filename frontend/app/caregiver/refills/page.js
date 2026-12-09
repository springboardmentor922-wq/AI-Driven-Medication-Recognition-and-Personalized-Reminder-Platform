"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useCaregiver } from "@/hooks";
import api from "@/services/api";
import { calculateRefillEstimate } from "@/lib";
import { GovBreadcrumbs, GovBadge } from "@/components/common";
import { RefreshCw, AlertTriangle, CheckCircle2, Users } from "lucide-react";

export default function CaregiverRefillsPage() {
  const { patients } = useCaregiver();
  const [selectedPatient, setSelectedPatient] = useState("all");
  const [allMeds, setAllMeds] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!patients || patients.length === 0) {
      setAllMeds([]);
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);

    Promise.all(
      patients.map(async (p) => {
        try {
          const meds = await api.caregiver.getPatientMedications(p.patientId);
          return (Array.isArray(meds) ? meds : [])
            .filter((m) => m.status === "active")
            .map((m) => {
              const est = calculateRefillEstimate(m, []);
              return {
                ...m,
                patientId: p.patientId,
                patientName: p.name,
                est,
              };
            });
        } catch {
          return [];
        }
      })
    )
      .then((nested) => {
        if (isMounted) setAllMeds(nested.flat());
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [patients]);

  const filteredMeds =
    selectedPatient === "all"
      ? allMeds
      : allMeds.filter((m) => m.patientId === selectedPatient);

  const criticalCount = filteredMeds.filter((m) => m.est.isCritical).length;
  const lowStockCount = filteredMeds.filter((m) => m.est.isLowStock).length;

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Caregiver Portal", href: "/caregiver/dashboard" },
          { label: "Patient Refills & Stock" },
        ]}
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#f0f5ff] border border-[#d6e4ff] p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Tracked Medicines
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">{filteredMeds.length}</div>
          </div>
          <div className="w-12 h-12 bg-[#dae7ff] text-blue-600 flex items-center justify-center">
            <RefreshCw className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#fff9ed] border border-[#fde8c2] p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Low Stock Alerts
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">{lowStockCount}</div>
          </div>
          <div className="w-12 h-12 bg-[#fdeecf] text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#fbf2ff] border border-[#f0d6fd] p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Critical Refills
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">{criticalCount}</div>
          </div>
          <div className="w-12 h-12 bg-[#f4e0ff] text-purple-600 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200/80 shadow-xs p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Patient Medication Stock & Refill Forecast
          </h2>
          <p className="text-xs text-slate-500">
            Read-only stock visibility across all assigned patients.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Users className="w-4 h-4 text-slate-400" />
          <select
            value={selectedPatient}
            onChange={(e) => setSelectedPatient(e.target.value)}
            className="border border-slate-200 bg-slate-50 px-3 py-1.5 rounded font-semibold text-slate-700"
          >
            <option value="all">All Patients ({patients.length})</option>
            {patients.map((p) => (
              <option key={p.patientId} value={p.patientId}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stock Table */}
      <div className="bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gov-table text-left text-xs">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Medicine</th>
                <th>In-Hand Stock</th>
                <th>Daily Usage</th>
                <th>Remaining Days</th>
                <th>Est. Depletion</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Loading patient stock levels...
                  </td>
                </tr>
              ) : filteredMeds.length > 0 ? (
                filteredMeds.map((med) => (
                  <tr key={`${med.patientId}_${med.id || med._id}`} className="hover:bg-slate-50">
                    <td className="font-bold text-slate-900">{med.patientName}</td>
                    <td className="font-semibold text-slate-800">
                      {med.name} {med.strength && `(${med.strength})`}
                    </td>
                    <td className="font-mono font-bold text-slate-900">
                      {med.currentStock} {med.dosageUnit}(s)
                    </td>
                    <td className="font-mono text-slate-700">{med.est.dailyConsumption} / day</td>
                    <td className="font-mono text-slate-700">
                      {med.est.remainingDays === Infinity ? "N/A" : `${med.est.remainingDays} days`}
                    </td>
                    <td className="text-slate-600">{med.est.depletionDate}</td>
                    <td>
                      <GovBadge
                        status={med.est.isCritical ? "critical" : med.est.isLowStock ? "low stock" : "active"}
                        label={med.est.isCritical ? "CRITICAL" : med.est.isLowStock ? "LOW STOCK" : "SUFFICIENT"}
                      />
                    </td>
                    <td className="text-right">
                      <Link
                        href={`/caregiver/patients?id=${med.patientId}`}
                        className="text-blue-600 font-bold hover:underline"
                      >
                        View Patient →
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                    <span>No active medications found.</span>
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
