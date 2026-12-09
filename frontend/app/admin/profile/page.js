"use client";
import React, { useState, useEffect } from "react";
import { useAuth, useAdmin } from "@/hooks";
import api from "@/services/api";
import { GovBreadcrumbs, GovBadge } from "@/components/common";
import { GovButton, GovInput } from "@/components/forms";
import { User, Shield, CheckCircle2, Users } from "lucide-react";

export default function AdminProfilePage() {
  const { user, refreshUser } = useAuth();
  const { overview, assignments } = useAdmin();

  const [formData, setFormData] = useState({
    name: "",
    contactNumber: "",
  });
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || "",
        contactNumber: user.contactNumber || "",
      });
    }
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg({ type: "", text: "" });
    try {
      await api.auth.updateProfile(formData);
      await refreshUser();
      setStatusMsg({ type: "success", text: "Administrator profile updated successfully." });
    } catch (err) {
      setStatusMsg({ type: "error", text: err?.message || "Failed to update profile." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Admin Console", href: "/admin/dashboard" },
          { label: "My Profile" },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile Summary Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-blue-600 text-white font-extrabold text-xl flex items-center justify-center rounded-full">
              {user?.name ? user.name.charAt(0).toUpperCase() : "A"}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-slate-900 truncate">
                {user?.name || "System Administrator"}
              </h2>
              <div className="text-xs text-slate-500 font-mono truncate">{user?.email}</div>
              <div className="mt-1">
                <GovBadge status="active" label="PLATFORM ADMINISTRATOR" />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-blue-600" />
                Governance Scope
              </span>
              <span className="font-bold text-slate-900">Full Platform Admin</span>
            </div>
            <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-blue-600" />
                Managed Accounts
              </span>
              <span className="font-mono font-bold text-slate-900">{overview?.totalUsers || 0}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-blue-600" />
                Total Authorizations
              </span>
              <span className="font-mono font-bold text-slate-900">{(assignments || []).length}</span>
            </div>
          </div>
        </div>

        {/* Edit Profile Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200/80 shadow-xs p-6">
          <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2 pb-3 border-b border-slate-100">
            <User className="w-4 h-4 text-blue-600" />
            Update Administrator Details
          </h3>

          {statusMsg.text && (
            <div
              className={`mt-4 p-3 text-xs border-l-4 ${
                statusMsg.type === "success"
                  ? "bg-emerald-50 border-emerald-600 text-emerald-900"
                  : "bg-red-50 border-red-600 text-red-900"
              }`}
            >
              {statusMsg.type === "success" && <CheckCircle2 className="w-4 h-4 inline mr-1.5" />}
              {statusMsg.text}
            </div>
          )}

          <form onSubmit={handleSave} className="mt-4 space-y-4 text-xs">
            <GovInput
              label="Full Name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />

            <GovInput
              label="Registered Email (Read-Only)"
              value={user?.email || ""}
              disabled
            />

            <GovInput
              label="Contact Number"
              value={formData.contactNumber}
              onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value })}
              placeholder="+91 98123 45678"
            />

            <div className="pt-2 flex justify-end">
              <GovButton type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving..." : "Save Profile"}
              </GovButton>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
