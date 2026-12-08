"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, useCaregiver } from "@/hooks";
import { PatientOverviewCard } from "@/components/caregiver";
import { GovBreadcrumbs, GovNoticeBanner, GovStatCard, GovBadge } from "@/components/common";
import { Users, AlertTriangle, CheckCircle, Clock, Shield, Eye, ArrowRight } from "lucide-react";

export default function CaregiverDashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { patients } = useCaregiver();

  const totalPatients = patients.length;
  const totalMissed = patients.reduce((acc, p) => acc + (p.missedDosesLast7Days || 0), 0);
  const totalLowStock = patients.reduce((acc, p) => acc + (p.lowStockCount || 0), 0);

  const handleSelectPatient = (patient) => {
    router.push(`/caregiver/patients?id=${patient.patientId}`);
  };

  return (
    <div className="space-y-6">
      <GovBreadcrumbs items={[{ label: "Caregiver Monitoring Portal" }]} />

      {/* Caregiver Scope Banner */}
      <GovNoticeBanner
        type="info"
        title="Caregiver Read-Only Access"
      >
        You are in the Caregiver Oversight Console. For patient safety, caregiver access is read-only.
        You can monitor intake schedules, adherence rates, and refill alerts for your authorized family members.
      </GovNoticeBanner>

      {/* Header Bar */}
      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#0b386b]">
              Caregiver Portal • Family Oversight
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              Caregiver Console: {user?.name}
            </h2>
            <div className="text-sm text-slate-600 mt-1.5">
              Authorized Monitoring Account • Contact: {user?.contactNumber || user?.email}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/caregiver/patients" className="gov-btn-primary text-sm py-2 px-4 shadow-sm">
              <Eye className="w-4 h-4" />
              <span>View Monitored Patients</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <GovStatCard
          title="Monitored Patients"
          value={totalPatients}
          subtitle="Explicitly approved delegations"
          icon={Users}
          badge={<GovBadge status="active" label="Authorized" />}
        />

        <GovStatCard
          title="Missed Doses (7-Day Window)"
          value={totalMissed}
          subtitle="Across all assigned patients"
          icon={AlertTriangle}
          alert={totalMissed > 0}
          badge={
            totalMissed > 0 ? (
              <GovBadge status="missed" label="ATTENTION REQ" />
            ) : (
              <GovBadge status="taken" label="NO MISSED DOSES" />
            )
          }
        />

        <GovStatCard
          title="Critical Refill Shortages"
          value={totalLowStock}
          subtitle="Medications needing urgent refill"
          icon={Clock}
          alert={totalLowStock > 0}
          badge={
            totalLowStock > 0 ? (
              <GovBadge status="low stock" label="ACTION REQUIRED" />
            ) : (
              <GovBadge status="taken" label="INVENTORY STABLE" />
            )
          }
        />
      </div>

      {/* Authorized Patients Directory */}
      <div className="space-y-4">
        <div className="border-b-2 border-[#0b386b] pb-2">
          <h3 className="text-base font-bold text-slate-900 uppercase tracking-wider font-serif">
            Assigned Patients Roster ({patients.length})
          </h3>
          <p className="text-xs text-slate-600">
            Select a patient record to view comprehensive medication schedules, dose outcomes, and refill timelines.
          </p>
        </div>

        <div>
          {patients.map((pat) => (
            <PatientOverviewCard
              key={pat.patientId}
              patient={pat}
              onSelect={handleSelectPatient}
            />
          ))}

          {patients.length === 0 && (
            <div className="gov-card p-8 text-center text-slate-500 text-xs">
              <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="font-bold text-slate-700">No Authorized Patients Found</p>
              <p className="mt-1">
                Patients must explicitly invite and authorize your registered email address before you can monitor their medication profile.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
