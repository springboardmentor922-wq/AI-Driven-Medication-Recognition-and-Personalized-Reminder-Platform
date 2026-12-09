"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/hooks";
import {
  Users,
  CheckCircle2,
  AlertTriangle,
  Shield,
  ChevronRight,
  TrendingUp,
  Activity,
  Clock,
  Check,
  X,
  Sliders,
} from "lucide-react";

export default function AdminDashboardPage() {
  const { overview, users, assignments, activity } = useAdmin();
  const [activityFilter, setActivityFilter] = useState("all"); // "all" | "accounts" | "authorizations"

  const totalUsers = overview?.totalUsers ?? users.length;
  const activeCount = overview?.activeCount ?? users.filter((u) => u.status === "active").length;
  const inactiveCount = overview?.inactiveCount ?? users.filter((u) => u.status !== "active").length;
  const activeRatio = totalUsers > 0 ? Math.round((activeCount / totalUsers) * 100) : 100;

  const activeAssignmentsCount = (assignments || []).filter((a) => a.status === "active").length;
  const accountLogs = (activity || []).filter((a) => a.action?.includes("ACCOUNT"));
  const authLogs = (activity || []).filter((a) => a.action?.includes("AUTHORIZATION"));

  const displayedActivity =
    activityFilter === "accounts"
      ? accountLogs
      : activityFilter === "authorizations"
        ? authLogs
        : activity || [];

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (activeRatio / 100) * circumference;

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="space-y-6">
      {/* ======================================================== */}
      {/* 4 Summary Metric Cards (Matches Patient Dashboard Style) */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Accounts (Soft Blue Tint) */}
        <div className="bg-[#f0f5ff] border border-[#d6e4ff] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Total Accounts
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {totalUsers}
            </div>
            <div className="text-xs text-slate-500 mt-1 font-medium">
              {overview?.patientCount || 0} Patients • {overview?.caregiverCount || 0} Caregivers
            </div>
          </div>
          <div className="w-13 h-13 bg-[#dae7ff] text-blue-600 flex items-center justify-center shadow-xs">
            <Users className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Active Users (Soft Green Tint) */}
        <div className="bg-[#eefdf2] border border-[#cef6d8] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Active Users
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {activeCount}
            </div>
            <div className="text-xs text-emerald-700 mt-1 font-semibold">
              {activeRatio}% Active Ratio
            </div>
          </div>
          <div className="w-13 h-13 bg-[#d1f7dc] text-emerald-600 flex items-center justify-center shadow-xs">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Deactivated Accounts (Soft Amber Tint) */}
        <div className="bg-[#fff9ed] border border-[#fde8c2] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Inactive Users
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {inactiveCount}
            </div>
            <div className="text-xs text-amber-700 mt-1 font-semibold">
              Uptime: {overview?.uptime || "99.98%"}
            </div>
          </div>
          <div className="w-13 h-13 bg-[#fdeecf] text-amber-600 flex items-center justify-center shadow-xs">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        {/* Card 4: Caregiver Authorizations (Soft Purple Tint) */}
        <div className="bg-[#fbf2ff] border border-[#f0d6fd] p-5 flex items-center justify-between shadow-2xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Authorizations
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {activeAssignmentsCount}
            </div>
            <div className="text-xs text-purple-700 mt-1 font-medium">
              {assignments.length} Total Delegations
            </div>
          </div>
          <div className="w-13 h-13 bg-[#f4e0ff] text-purple-600 flex items-center justify-center shadow-xs">
            <Shield className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 12-Column Split Grid (Monotonic with Patient Dashboard)  */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: User Accounts + Platform Health Ring */}
        <div className="lg:col-span-5 space-y-6">
          {/* User Accounts Overview Card */}
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                User Accounts
              </h3>
              <Link
                href="/admin/users"
                className="text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
              >
                View All ({users.length})
              </Link>
            </div>

            <div className="divide-y divide-slate-100 mt-2">
              {users.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  No user accounts found.
                </div>
              ) : (
                users.slice(0, 4).map((u) => (
                  <Link
                    key={u.id || u._id}
                    href="/admin/users"
                    className="py-3 flex items-center justify-between gap-3 group hover:bg-slate-50/60 px-2 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm shrink-0 border border-blue-100">
                        {u.name ? u.name.charAt(0).toUpperCase() : "U"}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm truncate">
                          {u.name}
                        </div>
                        <div className="text-xs text-slate-500 font-medium truncate">
                          {u.email} • <span className="capitalize">{u.role}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-mono font-bold px-2 py-0.5 uppercase ${
                          u.status === "active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {u.status}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>

          {/* Circular Platform Health Ring Card */}
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                Account Activation
              </h3>
              <Link
                href="/admin/settings"
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Settings</span>
              </Link>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row items-center justify-around gap-6">
              {/* Circular SVG Ring */}
              <div className="relative flex flex-col items-center justify-center">
                <svg className="w-28 h-28 transform -rotate-90">
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    stroke="#e2e8f0"
                    strokeWidth="9"
                    fill="transparent"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    stroke="#10b981"
                    strokeWidth="9"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-700 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black text-slate-900">
                    {activeRatio}%
                  </span>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                    Active
                  </span>
                </div>
              </div>

              {/* Account Breakdown Details */}
              <div className="space-y-2 text-xs font-semibold w-full sm:w-auto">
                <div className="flex items-center justify-between sm:justify-start gap-3 p-2 bg-emerald-50 text-emerald-900 border border-emerald-100">
                  <span className="flex items-center gap-1.5 font-bold">
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Active Accounts:
                  </span>
                  <span className="font-mono font-bold text-sm">{activeCount}</span>
                </div>

                <div className="flex items-center justify-between sm:justify-start gap-3 p-2 bg-rose-50 text-rose-900 border border-rose-100">
                  <span className="flex items-center gap-1.5 font-bold">
                    <X className="w-3.5 h-3.5 text-rose-600" />
                    Inactive Accounts:
                  </span>
                  <span className="font-mono font-bold text-sm">{inactiveCount}</span>
                </div>

                <div className="flex items-center justify-between sm:justify-start gap-3 p-2 bg-slate-50 text-slate-800 border border-slate-200">
                  <span className="flex items-center gap-1.5 font-bold">
                    <Shield className="w-3.5 h-3.5 text-slate-600" />
                    Active Authorizations:
                  </span>
                  <span className="font-mono font-bold text-sm">{activeAssignmentsCount}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Recent System Audit Activity */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600" />
                <h3 className="font-extrabold text-slate-900 text-base">
                  Recent System Audit Logs
                </h3>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-slate-500 bg-slate-100 px-2.5 py-1 font-medium">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>{todayFormatted}</span>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 mt-4 mb-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActivityFilter("all")}
                  className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    activityFilter === "all"
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  All Activity ({activity.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivityFilter("accounts")}
                  className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    activityFilter === "accounts"
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Accounts ({accountLogs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivityFilter("authorizations")}
                  className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    activityFilter === "authorizations"
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Authorizations ({authLogs.length})
                </button>
              </div>

              <Link
                href="/admin/activity"
                className="text-xs font-bold text-blue-600 hover:text-blue-800"
              >
                Full Audit Log →
              </Link>
            </div>

            {/* Audit Rows */}
            <div className="space-y-2.5">
              {displayedActivity.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs bg-slate-50 border border-slate-100">
                  No administrative audit logs recorded in this category.
                </div>
              ) : (
                displayedActivity.slice(0, 6).map((log) => (
                  <div
                    key={log.id || log._id}
                    className="p-3.5 border border-slate-200/80 bg-slate-50/40 hover:bg-white transition-colors flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-2.5 h-2.5 bg-blue-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm truncate">
                          {log.action?.replace(/_/g, " ")} — {log.target}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {log.details} • By {log.adminName || "System Admin"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono font-bold text-slate-600 bg-white border border-slate-200 px-2 py-1">
                        {log.timestamp
                          ? new Date(log.timestamp).toLocaleDateString("en-IN")
                          : "Recent"}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
