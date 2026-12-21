import { useCallback, useEffect, useState } from "react";
import { Activity, Shield, Users } from "lucide-react";
import api from "../api/client";
import { useNotifications } from "../context/NotificationContext";

export default function AdminPage() {
  const { showToast } = useNotifications();
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);

  const loadAdmin = useCallback(async () => {
    try {
      const [anaRes, usrRes] = await Promise.all([
        api.get("/admin/analytics"),
        api.get("/admin/users"),
      ]);
      setAnalytics(anaRes.data);
      setUsers(usrRes.data);
    } catch (err) {
      showToast(err.response?.data?.detail || "Admin access required", "error");
    }
  }, [showToast]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const toggleUserStatus = async (u) => {
    try {
      await api.patch(`/admin/users/${u.id}`, { is_active: !u.is_active });
      showToast(`Updated ${u.full_name} status`);
      loadAdmin();
    } catch (err) {
      showToast(err.response?.data?.detail || "Update failed", "error");
    }
  };

  if (!analytics) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading Admin Console...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Operations & System Performance</h1>
        <p className="text-sm text-slate-500">
          Platform-wide analytics, API latency metrics, user governance, and security audit logs.
        </p>
      </div>

      {/* Platform KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">TOTAL USERS</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{analytics.users.total}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            P: {analytics.users.by_role.patient} • C: {analytics.users.by_role.caregiver} • A:{" "}
            {analytics.users.by_role.admin}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">ACTIVE MEDICINES</div>
          <div className="text-2xl font-bold text-teal-700 mt-1">{analytics.active_medicines}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            {analytics.prescriptions_uploaded} prescriptions uploaded
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">NOTIFICATION DELIVERY</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {analytics.notifications.delivery_success_rate_pct}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {analytics.notifications.total_dispatched} total alerts sent
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">API RESPONSE TIME</div>
          <div className="text-2xl font-bold text-indigo-700 mt-1">
            {analytics.performance.avg_response_time_ms} ms
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            P95: {analytics.performance.p95_response_time_ms} ms •{" "}
            {analytics.performance.total_requests} reqs
          </div>
        </div>
      </div>

      {/* User Management */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
        <h2 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
          <Users className="h-4 w-4 text-teal-600" /> User Governance
        </h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-4">Name</th>
              <th className="py-2 pr-4">Email</th>
              <th className="py-2 pr-4">Role</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">{u.full_name}</td>
                <td className="py-2.5 pr-4 text-slate-600">{u.email}</td>
                <td className="py-2.5 pr-4 capitalize font-medium">{u.role}</td>
                <td className="py-2.5 pr-4">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      u.is_active ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {u.is_active ? "Active" : "Disabled"}
                  </span>
                </td>
                <td className="py-2.5">
                  <button
                    onClick={() => toggleUserStatus(u)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold"
                  >
                    {u.is_active ? "Disable" : "Enable"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Audit Logs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
          <Shield className="h-4 w-4 text-indigo-600" /> Recent Security & Operational Audit Logs
        </h2>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {analytics.recent_audit_logs.map((log) => (
            <div
              key={log.id}
              className="rounded-xl bg-slate-50 px-3.5 py-2 text-xs flex flex-wrap justify-between gap-2"
            >
              <div>
                <span className="font-bold text-slate-900">{log.action}</span>{" "}
                <span className="text-slate-500">
                  ({log.resource_type} #{log.resource_id || "-"})
                </span>
              </div>
              <div className="text-slate-400 flex items-center gap-1">
                <Activity className="h-3 w-3" />
                {new Date(log.created_at).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
