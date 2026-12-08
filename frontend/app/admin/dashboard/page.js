"use client";
import React from "react";
import Link from "next/link";
import { useAdmin } from "@/hooks";
import { GovBreadcrumbs, GovNoticeBanner, GovStatCard, GovBadge } from "@/components/common";
import { AuditLogTable } from "@/components/admin";
import { Users, Shield, Activity, Sliders, CheckCircle, AlertTriangle, ArrowRight } from "lucide-react";

export default function AdminDashboardPage() {
  const { overview, users, activity } = useAdmin();

  return (
    <div className="space-y-6">
      <GovBreadcrumbs items={[{ label: "Platform Administration Console" }]} />

      {/* Privacy Boundary Banner */}
      <GovNoticeBanner
        type="info"
        title="Administrative Security & Privacy Boundary"
      >
        <strong>Zero Direct Access to Private Health Records:</strong> Platform administration access is strictly
        limited to operational lifecycle management, account activations, and audit logging. Personal citizen
        prescription details are protected under end-to-end access boundaries.
      </GovNoticeBanner>

      {/* Header */}
      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#0b386b]">
              Platform Administration & Governance
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              System Operations Console
            </h2>
            <div className="text-sm text-slate-600 mt-1.5">
              Server Status: <span className="font-bold text-emerald-700">ONLINE</span> •
              Uptime: 99.98%
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link href="/admin/users" className="gov-btn-primary text-sm py-2 px-4 shadow-sm">
              <Users className="w-4 h-4" />
              <span>Manage Users</span>
            </Link>
            <Link href="/admin/settings" className="gov-btn-secondary text-sm py-2 px-4">
              <Sliders className="w-4 h-4" />
              <span>Settings</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Platform Metric Overview Tiles (Section 3.9) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <GovStatCard
          title="Total Registered Accounts"
          value={overview?.totalUsers || 0}
          subtitle="Citizen & Caregiver Records"
          icon={Users}
          badge={<GovBadge status="active" label="Verified" />}
        />

        <GovStatCard
          title="Patient Accounts"
          value={overview?.patientCount || 0}
          subtitle="Active Prescription Holders"
          icon={Users}
          badge={<GovBadge status="active" label="Patients" />}
        />

        <GovStatCard
          title="Caregiver Accounts"
          value={overview?.caregiverCount || 0}
          subtitle="Delegated Monitors"
          icon={Users}
          badge={<GovBadge status="active" label="Caregivers" />}
        />

        <GovStatCard
          title="Active System Ratio"
          value={`${overview?.activeCount || 0} / ${overview?.totalUsers || 0}`}
          subtitle={`${overview?.inactiveCount || 0} accounts deactivated`}
          icon={Activity}
          badge={
            overview?.inactiveCount > 0 ? (
              <GovBadge status="missed" label="Inactives Present" />
            ) : (
              <GovBadge status="taken" label="100% Active" />
            )
          }
        />
      </div>

      {/* Operational Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="gov-card p-4 border border-slate-300 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-serif mb-1">
              User Accounts Directory
            </h3>
            <p className="text-xs text-slate-600 mb-4">
              Inspect user registrations, search by email, and activate or deactivate accounts.
            </p>
          </div>
          <Link href="/admin/users" className="text-xs text-[#0b386b] font-bold hover:underline flex items-center gap-1">
            Open Directory <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="gov-card p-4 border border-slate-300 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-serif mb-1">
              Caregiver Authorizations
            </h3>
            <p className="text-xs text-slate-600 mb-4">
              Audit patient-to-caregiver delegation consent agreements and revocation logs.
            </p>
          </div>
          <Link href="/admin/assignments" className="text-xs text-[#0b386b] font-bold hover:underline flex items-center gap-1">
            Review Authorizations <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="gov-card p-4 border border-slate-300 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-serif mb-1">
              Platform Configurations
            </h3>
            <p className="text-xs text-slate-600 mb-4">
              Configure grace periods before marking missed doses and default stock thresholds.
            </p>
          </div>
          <Link href="/admin/settings" className="text-xs text-[#0b386b] font-bold hover:underline flex items-center gap-1">
            Configure Parameters <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Recent Security & Administrative Audit Log */}
      <div>
        <AuditLogTable activity={activity?.slice(0, 5)} />
        <div className="mt-2 text-right">
          <Link href="/admin/activity" className="text-xs text-[#0b386b] font-bold hover:underline">
            View Complete Security Audit Log →
          </Link>
        </div>
      </div>
    </div>
  );
}
