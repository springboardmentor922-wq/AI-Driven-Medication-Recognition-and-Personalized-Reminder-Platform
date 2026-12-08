"use client";
import React, { useState } from "react";
import {
  Users,
  Shield,
  Activity,
  Sliders,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Lock,
  Search,
} from "lucide-react";
import { GovBadge, GovModal } from "@/components/common";
import { GovButton, GovInput } from "@/components/forms";

// ----------------------------------------------------
// User Management Table (Section 3.9 & 8.3)
// ----------------------------------------------------
export function UserManagementTable({ users, onToggleStatus }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [selectedUser, setSelectedUser] = useState(null);

  const filtered = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === "all" ? true : u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="gov-card border border-slate-300">
      <div className="gov-card-header flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5 uppercase tracking-wider">
          <Users className="w-4 h-4 text-[#0b386b]" />
          Platform User Accounts Directory
        </h3>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <input
              type="text"
              placeholder="Search name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="text-xs px-2.5 py-1.5 border border-slate-400 rounded-sm w-48 sm:w-60 focus:outline-none focus:ring-1 focus:ring-[#0b386b]"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="text-xs px-2 py-1.5 border border-slate-400 bg-white rounded-sm focus:outline-none"
          >
            <option value="all">All Roles</option>
            <option value="patient">Patients</option>
            <option value="caregiver">Caregivers</option>
            <option value="admin">Administrators</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full gov-table text-left">
          <thead>
            <tr>
              <th>User ID</th>
              <th>Full Name</th>
              <th>Official Email</th>
              <th>Assigned Role</th>
              <th>Status</th>
              <th>Registered At</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((user) => (
              <tr key={user.id} className="hover:bg-slate-50 transition-colors">
                <td className="font-mono text-xs text-slate-600">{user.id}</td>
                <td className="font-semibold text-slate-900">{user.name}</td>
                <td className="text-slate-700">{user.email}</td>
                <td>
                  <span className="capitalize font-medium text-xs text-slate-800">
                    {user.role}
                  </span>
                </td>
                <td>
                  <GovBadge status={user.status} />
                </td>
                <td className="text-xs text-slate-500">
                  {new Date(user.createdAt).toLocaleDateString("en-IN")}
                </td>
                <td className="text-right">
                  {user.role !== "admin" ? (
                    <button
                      onClick={() => setSelectedUser(user)}
                      className={`text-xs px-2.5 py-1 font-semibold rounded-sm border ${
                        user.status === "active"
                          ? "bg-red-50 text-red-800 border-red-300 hover:bg-red-100"
                          : "bg-green-50 text-green-800 border-green-300 hover:bg-green-100"
                      }`}
                    >
                      {user.status === "active" ? "Deactivate" : "Activate"}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">Protected</span>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan="7" className="p-4 text-center text-slate-500 text-xs italic">
                  No matching user accounts found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Confirmation Modal */}
      <GovModal
        isOpen={!!selectedUser}
        onClose={() => setSelectedUser(null)}
        title="Administrative Account Status Modification"
      >
        <div className="space-y-3 text-xs">
          <p className="text-slate-800 leading-relaxed">
            Are you sure you want to change the account status for{" "}
            <strong>{selectedUser?.name}</strong> ({selectedUser?.email}) to{" "}
            <strong className="uppercase">
              {selectedUser?.status === "active" ? "Inactive" : "Active"}
            </strong>
            ?
          </p>
          <div className="bg-amber-50 p-3 border-l-4 border-amber-600 text-slate-700">
            <strong>Security Notice:</strong> Inactive accounts are immediately prevented from accessing
            protected platform endpoints and reminder services.
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <GovButton variant="secondary" onClick={() => setSelectedUser(null)}>
              Cancel
            </GovButton>
            <GovButton
              variant={selectedUser?.status === "active" ? "danger" : "success"}
              onClick={() => {
                onToggleStatus(selectedUser.id, selectedUser.status);
                setSelectedUser(null);
              }}
            >
              Confirm Status Change
            </GovButton>
          </div>
        </div>
      </GovModal>
    </div>
  );
}

// ----------------------------------------------------
// System Audit Log Table (Section 3.9 & 12)
// ----------------------------------------------------
export function AuditLogTable({ activity }) {
  return (
    <div className="gov-card border border-slate-300">
      <div className="gov-card-header">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5 uppercase tracking-wider">
          <Activity className="w-4 h-4 text-[#0b386b]" />
          Platform Security & Operational Audit Log
        </h3>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full gov-table text-left">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Action Category</th>
              <th>Administrator</th>
              <th>Target Entity</th>
              <th>Audit Narrative</th>
            </tr>
          </thead>
          <tbody>
            {(activity || []).map((log) => (
              <tr key={log.id} className="hover:bg-slate-50">
                <td className="font-mono text-xs text-slate-600 whitespace-nowrap">
                  {new Date(log.timestamp).toLocaleString("en-IN")}
                </td>
                <td>
                  <span className="font-mono font-bold text-xs text-[#0b386b] bg-blue-50 px-1.5 py-0.5 border border-blue-200">
                    {log.action}
                  </span>
                </td>
                <td className="font-medium text-slate-900">{log.adminName}</td>
                <td className="font-mono text-xs text-slate-700">{log.target}</td>
                <td className="text-slate-700 text-xs">{log.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
