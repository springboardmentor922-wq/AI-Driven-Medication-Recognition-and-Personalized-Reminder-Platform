"use client";
import React from "react";
import { useAdmin } from "@/hooks";
import { GovBreadcrumbs, GovNoticeBanner } from "@/components/common";
import { AuditLogTable } from "@/components/admin";
import { Activity, Shield } from "lucide-react";

export default function AdminActivityPage() {
  const { activity } = useAdmin();

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Admin Console", href: "/admin/dashboard" },
          { label: "System Activity & Security Audit Logs" },
        ]}
      />

      <GovNoticeBanner
        type="info"
        title="System Audit Requirement"
      >
        All administrative state modifications, account status updates, and caregiver permission changes
        are securely appended to this activity audit ledger.
      </GovNoticeBanner>

      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <h2 className="text-2xl font-bold text-slate-900">
          Platform Activity & Security Audit Logs
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Compliance record of all administrative and security events.
        </p>
      </div>

      <AuditLogTable activity={activity} />
    </div>
  );
}
