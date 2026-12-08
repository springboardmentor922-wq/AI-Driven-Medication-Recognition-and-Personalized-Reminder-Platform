"use client";
import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useCaregiver } from "@/hooks";
import api from "@/services/api";
import { GovBreadcrumbs, GovNoticeBanner, GovBadge, GovStatCard } from "@/components/common";
import { User, Pill, Clock, AlertTriangle, CheckCircle, TrendingUp, Shield } from "lucide-react";

function CaregiverPatientsContent() {
  const searchParams = useSearchParams();
  const { patients } = useCaregiver();
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [patientMeds, setPatientMeds] = useState([]);
  const [adherenceData, setAdherenceData] = useState({ percentage: 100, takenCount: 0, missedCount: 0, totalEligible: 0 });
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    const idFromQuery = searchParams.get("id");
    if (idFromQuery) {
      setSelectedPatientId(idFromQuery);
    } else if (patients.length > 0) {
      setSelectedPatientId(patients[0].patientId);
    }
  }, [searchParams, patients]);

  useEffect(() => {
    if (!selectedPatientId) return;
    let isMounted = true;
    setLoadingDetails(true);

    Promise.all([
      api.caregiver.getPatientMedications(selectedPatientId).catch(() => []),
      api.caregiver.getPatientAdherence(selectedPatientId, 7).catch(() => ({
        percentage: 100,
        takenCount: 0,
        missedCount: 0,
        totalEligible: 0,
      })),
    ]).then(([meds, adh]) => {
      if (isMounted) {
        setPatientMeds(Array.isArray(meds) ? meds.filter((m) => m.status === "active") : []);
        setAdherenceData(adh || { percentage: 100, takenCount: 0, missedCount: 0, totalEligible: 0 });
        setLoadingDetails(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [selectedPatientId]);

  const currentPatient = patients.find((p) => p.patientId === selectedPatientId) || patients[0];

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Caregiver Portal", href: "/caregiver/dashboard" },
          { label: "Patient Medication Monitoring" },
        ]}
      />

      {/* Header & Patient Selector */}
      <div className="gov-card p-4 bg-white border border-slate-300">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold font-serif text-slate-900">
              Authorized Patient Regimen Audit
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Read-only inspection of active prescriptions, dose outcomes, and inventory reserves.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-700">Select Patient:</span>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="border border-slate-400 bg-white px-3 py-1.5 rounded-sm text-xs font-bold text-[#0b386b] focus:outline-none"
            >
              {patients.map((p) => (
                <option key={p.patientId} value={p.patientId}>
                  {p.name} ({p.patientId})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {currentPatient ? (
        <div className="space-y-6">
          {/* Patient Overview Strip */}
          <div className="p-4 bg-slate-50 border border-slate-300 rounded-sm flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-[#0b386b] text-white flex items-center justify-center font-bold text-sm rounded-sm">
                {currentPatient.name?.charAt(0)}
              </div>
              <div>
                <div className="font-bold text-slate-900 text-sm">{currentPatient.name}</div>
                <div className="text-slate-500 font-mono">
                  Email: {currentPatient.email} • Mobile: {currentPatient.contactNumber}
                </div>
              </div>
            </div>
            <div>
              <span className="bg-green-50 text-green-800 border border-green-300 px-2 py-1 rounded-sm font-semibold">
                ✓ Consent Authorized & Active
              </span>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <GovStatCard
              title="7-Day Adherence Rate"
              value={`${adherenceData.percentage}%`}
              subtitle={`${adherenceData.takenCount} taken / ${adherenceData.totalEligible || adherenceData.takenCount + adherenceData.missedCount} due`}
              icon={TrendingUp}
              badge={
                adherenceData.percentage >= 80 ? (
                  <GovBadge status="taken" label="COMPLIANT" />
                ) : (
                  <GovBadge status="missed" label="BELOW TARGET" />
                )
              }
            />

            <GovStatCard
              title="Active Prescriptions"
              value={patientMeds.length}
              subtitle="Current active medications"
              icon={Pill}
              badge={<GovBadge status="active" label="Active" />}
            />

            <GovStatCard
              title="Missed Doses (Last 7 Days)"
              value={adherenceData.missedCount}
              subtitle="Unresolved missed occurrences"
              icon={AlertTriangle}
              alert={adherenceData.missedCount > 0}
              badge={
                adherenceData.missedCount > 0 ? (
                  <GovBadge status="missed" label="ACTION REQUIRED" />
                ) : (
                  <GovBadge status="taken" label="NONE" />
                )
              }
            />
          </div>

          {/* Active Medicines & Inventory Projection */}
          <div className="gov-card border border-slate-300">
            <div className="gov-card-header flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider font-serif">
                Active Prescribed Regimens & Stock Status
              </h3>
              <span className="text-xs text-slate-500">Read-Only Monitoring</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full gov-table text-left text-xs">
                <thead>
                  <tr>
                    <th>Medicine & Strength</th>
                    <th>Dosage & Frequency</th>
                    <th>Instructions</th>
                    <th>In-Hand Stock</th>
                    <th>Estimated Run-out</th>
                    <th>Stock Alert</th>
                  </tr>
                </thead>
                <tbody>
                  {patientMeds.map((med) => {
                    const est = calculateRefillEstimate(med, []);

                    return (
                      <tr key={med.id || med._id} className="hover:bg-slate-50">
                        <td className="font-bold text-slate-900">
                          {med.name} {med.strength && `(${med.strength})`}
                        </td>
                        <td className="text-slate-700 capitalize">
                          {med.dosagePerIntake} {med.dosageUnit}(s) • {med.frequency?.replace(/_/g, " ")}
                        </td>
                        <td className="text-slate-600 italic">
                          {med.instructions || "—"}
                        </td>
                        <td className="font-mono font-bold text-slate-900">
                          {med.currentStock} {med.dosageUnit}(s)
                        </td>
                        <td className="font-mono text-slate-700">
                          {est.depletionDate}
                        </td>
                        <td>
                          <GovBadge
                            status={
                              est.isCritical
                                ? "critical"
                                : est.isLowStock
                                ? "low stock"
                                : "active"
                            }
                            label={
                              est.isCritical
                                ? "CRITICAL"
                                : est.isLowStock
                                ? "LOW STOCK"
                                : "SUFFICIENT"
                            }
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
      ) : (
        <div className="gov-card p-6 text-center text-slate-500 text-xs">
          No authorized patient selected.
        </div>
      )}
    </div>
  );
}

export default function CaregiverPatientsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500 text-xs">Loading patient monitoring terminal...</div>}>
      <CaregiverPatientsContent />
    </Suspense>
  );
}
