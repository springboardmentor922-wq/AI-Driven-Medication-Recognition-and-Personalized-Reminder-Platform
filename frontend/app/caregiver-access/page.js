"use client";
import React, { useState } from "react";
import { useCaregiver } from "@/hooks";
import { GovBreadcrumbs, GovNoticeBanner, GovBadge, GovModal } from "@/components/common";
import { GovButton, GovInput } from "@/components/forms";
import { Users, UserPlus, Shield, XCircle, CheckCircle, AlertTriangle } from "lucide-react";

export default function CaregiverAccessPage() {
  const { assignments, inviteCaregiver, revokeAccess } = useCaregiver();
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [formData, setFormData] = useState({ name: "", email: "" });
  const [selectedRevokeId, setSelectedRevokeId] = useState(null);

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    await inviteCaregiver(formData.email, formData.name);
    setFormData({ name: "", email: "" });
    setIsInviteOpen(false);
  };

  const handleConfirmRevoke = async () => {
    if (selectedRevokeId) {
      await revokeAccess(selectedRevokeId);
      setSelectedRevokeId(null);
    }
  };

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Patient Portal", href: "/dashboard" },
          { label: "Authorized Caregiver Delegation" },
        ]}
      />

      {/* Statutory Consent Notice */}
      <GovNoticeBanner
        type="info"
        title="Caregiver Access & Consent"
      >
        You have complete control over who can view your schedule. Caregivers have read-only access
        and can never alter your dosages. You can grant or revoke access at any time.
      </GovNoticeBanner>

      {/* Header and Action */}
      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Caregiver Access Management
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Designate trusted family members or attendants to view your medication adherence.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <GovButton
              variant="primary"
              icon={UserPlus}
              onClick={() => setIsInviteOpen(true)}
              className="text-xs py-2 px-3"
            >
              Authorize New Caregiver
            </GovButton>
          </div>
        </div>
      </div>

      {/* Authorized Caregiver List Table */}
      <div className="gov-card border border-slate-300">
        <div className="gov-card-header flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider font-serif">
            Delegation Authorization Registry ({assignments.length})
          </h3>
          <span className="text-xs text-slate-500">
            Read-Only Permitted Scope
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full gov-table text-left text-xs">
            <thead>
              <tr>
                <th>Caregiver Name</th>
                <th>Caregiver Email</th>
                <th>Permission Level</th>
                <th>Authorization Status</th>
                <th>Delegated Date</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((assign) => (
                <tr key={assign.id} className="hover:bg-slate-50">
                  <td className="font-bold text-slate-900">
                    {assign.caregiverName}
                  </td>
                  <td className="text-slate-700 font-mono">
                    {assign.caregiverEmail}
                  </td>
                  <td>
                    <span className="bg-slate-100 text-slate-800 border border-slate-300 px-1.5 py-0.5 font-semibold text-[11px] uppercase">
                      Read-Only Oversight
                    </span>
                  </td>
                  <td>
                    <GovBadge status={assign.status} />
                  </td>
                  <td className="text-slate-600">
                    {new Date(assign.createdAt).toLocaleDateString("en-IN")}
                  </td>
                  <td className="text-right">
                    {assign.status === "active" ? (
                      <button
                        onClick={() => setSelectedRevokeId(assign.id)}
                        className="gov-btn-danger text-xs py-1 px-2.5"
                        title="Immediately terminate caregiver monitoring permissions"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Revoke Access</span>
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 italic">
                        Access Terminated
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {assignments.length === 0 && (
                <tr>
                  <td colSpan="6" className="p-6 text-center text-slate-500 text-xs italic">
                    No caregivers are currently authorized to monitor your medications.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Authorize New Caregiver Modal */}
      <GovModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        title="Authorize Caregiver Delegation"
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4 text-xs">
          <div className="bg-blue-50 p-2.5 border-l-4 border-[#0b386b] text-slate-700">
            <strong>Caregiver Privileges:</strong> Authorized caregivers can view upcoming dose schedules,
            adherence percentages, missed-dose notices, and refill requirements. They cannot alter prescribed
            dosages or delete records.
          </div>

          <GovInput
            label="Caregiver Full Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g. Sunita Sharma"
            required
          />

          <GovInput
            label="Caregiver Official Email Address"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            placeholder="caregiver@domain.gov.in"
            required
            helpText="Invitation and verification link will be associated with this address."
          />

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <GovButton variant="secondary" onClick={() => setIsInviteOpen(false)}>
              Cancel
            </GovButton>
            <GovButton type="submit" variant="primary">
              Issue Authorization
            </GovButton>
          </div>
        </form>
      </GovModal>

      {/* Revoke Confirmation Modal */}
      <GovModal
        isOpen={!!selectedRevokeId}
        onClose={() => setSelectedRevokeId(null)}
        title="Revoke Caregiver Monitoring Authorization"
      >
        <div className="space-y-3 text-xs">
          <p className="text-slate-800 leading-relaxed">
            Are you sure you want to revoke caregiver access for this user?
            Their ability to monitor your medication schedule, adherence rates, and refill alerts will be terminated immediately.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <GovButton variant="secondary" onClick={() => setSelectedRevokeId(null)}>
              Cancel
            </GovButton>
            <GovButton variant="danger" onClick={handleConfirmRevoke}>
              Confirm Revocation
            </GovButton>
          </div>
        </div>
      </GovModal>
    </div>
  );
}
