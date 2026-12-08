"use client";
import React from "react";
import { useAdmin } from "@/hooks";
import { GovBreadcrumbs, GovNoticeBanner, GovBadge } from "@/components/common";
import { Users, Shield, CheckCircle, XCircle, Clock } from "lucide-react";

export default function AdminAssignmentsPage() {
  const { assignments } = useAdmin();

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Admin Console", href: "/admin/dashboard" },
          { label: "Caregiver Authorization Relationships" },
        ]}
      />

      <GovNoticeBanner
        type="info"
        title="Delegated Consent Records"
      >
        All patient-to-caregiver access links are logged with verified timestamps to prove explicit patient consent
        in compliance with digital health standards.
      </GovNoticeBanner>

      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <h2 className="text-2xl font-bold text-slate-900">
          Caregiver-Patient Authorization Matrix
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Auditing active and revoked delegations across the platform.
        </p>
      </div>

      <div className="gov-card border border-slate-300">
        <div className="gov-card-header flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider font-serif">
            Delegation Records ({assignments.length})
          </h3>
          <span className="text-xs text-slate-500">
            Immutable Audit Trace
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full gov-table text-left text-xs">
            <thead>
              <tr>
                <th>Assignment ID</th>
                <th>Patient (Grantor)</th>
                <th>Patient Email</th>
                <th>Caregiver (Grantee)</th>
                <th>Caregiver Email</th>
                <th>Delegation State</th>
                <th>Authorized Date</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((assign) => (
                <tr key={assign.id} className="hover:bg-slate-50">
                  <td className="font-mono text-slate-600 text-xs">{assign.id}</td>
                  <td className="font-bold text-slate-900">{assign.patientName}</td>
                  <td className="text-slate-700 font-mono text-[11px]">{assign.patientEmail}</td>
                  <td className="font-bold text-[#0b386b]">{assign.caregiverName}</td>
                  <td className="text-slate-700 font-mono text-[11px]">{assign.caregiverEmail}</td>
                  <td>
                    <GovBadge status={assign.status} />
                  </td>
                  <td className="text-slate-600 whitespace-nowrap">
                    {new Date(assign.createdAt).toLocaleDateString("en-IN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
