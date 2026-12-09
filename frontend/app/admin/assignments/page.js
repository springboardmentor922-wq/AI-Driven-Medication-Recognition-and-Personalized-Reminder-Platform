"use client";
import React, { useState, useMemo } from "react";
import { useAdmin } from "@/hooks";
import { GovBreadcrumbs, GovNoticeBanner, GovBadge, GovModal } from "@/components/common";
import { GovButton, GovSelect } from "@/components/forms";
import { Plus, Edit2, ShieldCheck, ShieldOff } from "lucide-react";

export default function AdminAssignmentsPage() {
  const { assignments, users, createAssignment, updateAssignment } = useAdmin();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAssign, setEditingAssign] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [formError, setFormError] = useState("");

  const patients = useMemo(
    () => (users || []).filter((u) => u.role === "patient"),
    [users]
  );
  const caregivers = useMemo(
    () => (users || []).filter((u) => u.role === "caregiver"),
    [users]
  );

  const [formData, setFormData] = useState({
    patientId: "",
    caregiverId: "",
    status: "active",
    permissions: "read_only",
  });

  const handleOpenCreate = () => {
    setEditingAssign(null);
    setFormError("");
    setFormData({
      patientId: patients[0]?.id || patients[0]?._id || "",
      caregiverId: caregivers[0]?.id || caregivers[0]?._id || "",
      status: "active",
      permissions: "read_only",
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (assign) => {
    setEditingAssign(assign);
    setFormError("");
    setFormData({
      patientId: assign.patientId || "",
      caregiverId: assign.caregiverId || "",
      status: assign.status || "active",
      permissions: assign.permissions || "read_only",
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.patientId || !formData.caregiverId) {
      setFormError("Please select both a patient and a caregiver.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      if (editingAssign) {
        await updateAssignment(editingAssign.id || editingAssign._id, formData);
      } else {
        await createAssignment(formData);
      }
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err?.message || "Failed to save caregiver authorization.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusToggle = async (assign) => {
    const nextStatus = assign.status === "active" ? "revoked" : "active";
    setBusyId(assign.id);
    try {
      await updateAssignment(assign.id || assign._id, { status: nextStatus });
    } catch (err) {
      alert(err?.message || "Failed to update authorization status.");
    } finally {
      setBusyId(null);
    }
  };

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

      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Caregiver-Patient Authorization Matrix
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Authorize caregivers for citizen patients and manage active or revoked delegations across the platform.
          </p>
        </div>

        <GovButton variant="primary" icon={Plus} onClick={handleOpenCreate}>
          Authorize Caregiver
        </GovButton>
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
                <th className="text-right">Actions</th>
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
                  <td className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(assign)}
                        className="gov-btn-secondary text-xs py-1 px-2.5"
                        title="Edit patient, caregiver, or delegation status"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === assign.id}
                        onClick={() => handleQuickStatusToggle(assign)}
                        className={`gov-btn-secondary text-xs py-1 px-2.5 ${
                          assign.status === "active"
                            ? "text-red-700 border-red-200 hover:bg-red-50"
                            : "text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                        }`}
                        title={assign.status === "active" ? "Revoke caregiver access" : "Activate caregiver access"}
                      >
                        {assign.status === "active" ? (
                          <>
                            <ShieldOff className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Activate</span>
                          </>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Authorize / Update Caregiver Modal */}
      <GovModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          editingAssign
            ? `Update Authorization: ${editingAssign.id}`
            : "Authorize Caregiver for Patient"
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="bg-blue-50 border-l-4 border-[#0b386b] p-2.5 text-slate-800">
            <strong>Administrative Consent Control:</strong> Authorized caregivers receive read-only access to monitor
            the patient's medication schedule and adherence metrics. All changes are recorded in System Audit Logs.
          </div>

          {formError && (
            <div className="bg-red-50 border-l-4 border-red-600 p-2.5 text-red-800">
              <strong>Error:</strong> {formError}
            </div>
          )}

          <GovSelect
            label="Patient (Grantor)"
            value={formData.patientId}
            onChange={(e) => setFormData({ ...formData, patientId: e.target.value })}
            options={
              patients.length > 0
                ? patients.map((p) => ({
                    value: p.id || p._id,
                    label: `${p.name} (${p.email})`,
                  }))
                : [{ value: "", label: "No patient accounts found" }]
            }
            required
          />

          <GovSelect
            label="Caregiver (Grantee)"
            value={formData.caregiverId}
            onChange={(e) => setFormData({ ...formData, caregiverId: e.target.value })}
            options={
              caregivers.length > 0
                ? caregivers.map((c) => ({
                    value: c.id || c._id,
                    label: `${c.name} (${c.email})`,
                  }))
                : [{ value: "", label: "No caregiver accounts found" }]
            }
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <GovSelect
              label="Delegation Status"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              options={[
                { value: "active", label: "Active (Authorized)" },
                { value: "pending", label: "Pending Consent" },
                { value: "revoked", label: "Revoked" },
              ]}
              required
            />

            <GovSelect
              label="Access Permissions"
              value={formData.permissions}
              onChange={(e) => setFormData({ ...formData, permissions: e.target.value })}
              options={[
                { value: "read_only", label: "Read-Only Monitoring" },
              ]}
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <GovButton variant="secondary" onClick={() => setIsModalOpen(false)} disabled={saving}>
              Cancel
            </GovButton>
            <GovButton type="submit" variant="primary" disabled={saving}>
              {saving
                ? "Saving..."
                : editingAssign
                  ? "Update Authorization"
                  : "Authorize Caregiver"}
            </GovButton>
          </div>
        </form>
      </GovModal>
    </div>
  );
}
