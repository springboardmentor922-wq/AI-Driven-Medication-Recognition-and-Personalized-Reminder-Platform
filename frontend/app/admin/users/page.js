"use client";
import React from "react";
import { useAdmin } from "@/hooks";
import { UserManagementTable } from "@/components/admin";
import { GovBreadcrumbs, GovNoticeBanner } from "@/components/common";
import { Users, Shield } from "lucide-react";

export default function AdminUsersPage() {
  const { users, toggleUserStatus } = useAdmin();

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Admin Console", href: "/admin/dashboard" },
          { label: "User Directory & Account Status Management" },
        ]}
      />

      <GovNoticeBanner
        type="info"
        title="Account Lifecycle Policy"
      >
        Deactivated accounts are immediately blocked at the authentication gateway from issuing medication queries
        or receiving scheduled notifications. Administrator accounts are protected from deactivation through this panel.
      </GovNoticeBanner>

      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <h2 className="text-2xl font-bold text-slate-900">
          User Account Directory
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Review registered citizen patients, authorized caregivers, and platform staff.
        </p>
      </div>

      <UserManagementTable
        users={users}
        onToggleStatus={toggleUserStatus}
      />
    </div>
  );
}
