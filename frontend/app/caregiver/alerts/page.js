"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useCaregiver } from "@/hooks";
import { GovBreadcrumbs, GovBadge } from "@/components/common";
import { AlertTriangle, Bell, CheckCircle2, Users } from "lucide-react";

export default function CaregiverAlertsPage() {
  const { patients, assignments, acceptInvitation } = useCaregiver();
  const [selectedPatient, setSelectedPatient] = useState("all");
  const [acceptingId, setAcceptingId] = useState(null);

  const pendingInvitations = (assignments || []).filter((a) => a.status === "pending");

  const allMissedAlerts = (patients || []).flatMap((p) =>
    (p.missedDoseAlerts || []).map((a) => ({
      ...a,
      patientId: p.patientId,
      patientName: p.name,
      patientEmail: p.email,
    }))
  );

  const filteredAlerts =
    selectedPatient === "all"
      ? allMissedAlerts
      : allMissedAlerts.filter((a) => a.patientId === selectedPatient);

  const handleAccept = async (id) => {
    setAcceptingId(id);
    try {
      await acceptInvitation(id);
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Caregiver Portal", href: "/caregiver/dashboard" },
          { label: "Missed-Dose Alerts" },
        ]}
      />

      {/* Pending Invitations */}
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
                  <span className="text-slate-500 font-mono">({inv.patientEmail})</span> invited you to monitor their medications.
                </div>
                <button
                  type="button"
                  disabled={acceptingId === inv.id}
                  onClick={() => handleAccept(inv.id)}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
                >
                  {acceptingId === inv.id ? "Accepting..." : "Accept & Monitor"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Header */}
      <div className="bg-white border border-slate-200/80 shadow-xs p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-rose-600" />
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Missed-Dose Alert Center ({filteredAlerts.length})
            </h2>
            <p className="text-xs text-slate-500">
              7-day missed dose occurrences across your authorized patients.
            </p>
          </div>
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

      {/* Alerts Table */}
      <div className="bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gov-table text-left text-xs">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Medication</th>
                <th>Date</th>
                <th>Scheduled Time</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredAlerts.length > 0 ? (
                filteredAlerts.map((alert) => (
                  <tr key={`${alert.patientId}_${alert.id}`} className="hover:bg-slate-50">
                    <td className="font-bold text-slate-900">{alert.patientName}</td>
                    <td className="font-semibold text-slate-800">
                      {alert.medicineName} {alert.strength && `(${alert.strength})`}
                    </td>
                    <td className="font-mono text-slate-700">{alert.date}</td>
                    <td className="font-mono font-bold text-slate-900">{alert.scheduledTime}</td>
                    <td>
                      <GovBadge status="missed" label="MISSED" />
                    </td>
                    <td className="text-right">
                      <Link
                        href={`/caregiver/patients?id=${alert.patientId}`}
                        className="text-blue-600 font-bold hover:underline"
                      >
                        Inspect Patient →
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                    <span>No missed-dose alerts found for the selected filter.</span>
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
