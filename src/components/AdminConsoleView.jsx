import React from "react";

export default function AdminConsoleView({ overview, onAssignCaregiver, loading }) {
  if (loading && !overview) {
    return <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  if (!overview) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
        Admin overview data is unavailable for the current session.
      </div>
    );
  }

  const caregivers = (overview.users || []).filter((u) => u.role === "caregiver");

  return (
    <div className="space-y-8">
      {/* Platform Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Registered Users</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
            {overview.stats.total_users}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Patient Profiles</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
            {overview.stats.total_patients}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Prescriptions</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
            {overview.stats.active_medications}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Platform Adherence</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-teal-700 dark:text-teal-400">
            {overview.stats.platform_adherence}%
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Alerts Dispatched</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
            {overview.stats.notifications_dispatched}
          </p>
        </div>
      </div>

      {/* Caregiver Assignment Matrix */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Caregiver-Patient Assignment Matrix
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Route missed-dose alerts and refill monitoring responsibilities across clinicians.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            DB: {overview.database?.mode}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="text-left font-medium px-6 py-3">Patient Profile</th>
                <th className="text-left font-medium px-4 py-3">Primary Condition</th>
                <th className="text-left font-medium px-4 py-3">Emergency Contact</th>
                <th className="text-right font-medium px-6 py-3">Assigned Caregiver</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.patients.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-6 py-3.5">
                    <p className="font-medium text-slate-900 dark:text-white">{p.full_name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.relationship_label} {p.age ? `· Age ${p.age}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                    {p.primary_condition}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                    {p.emergency_contact || "—"}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <select
                      value={p.caregiver_id || ""}
                      onChange={(e) =>
                        onAssignCaregiver(p.id, e.target.value ? Number(e.target.value) : null)
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-200"
                    >
                      <option value="">Unassigned</option>
                      {caregivers.map((cg) => (
                        <option key={cg.id} value={cg.id}>
                          {cg.name}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* User Directory */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Platform Accounts & RBAC Roles
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="text-left font-medium px-6 py-3">Name</th>
                <th className="text-left font-medium px-4 py-3">Email</th>
                <th className="text-left font-medium px-4 py-3">Role</th>
                <th className="text-right font-medium px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.users.map((u) => (
                <tr key={u.id}>
                  <td className="px-6 py-3 font-medium text-slate-900 dark:text-white">{u.name}</td>
                  <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                    {u.email}
                  </td>
                  <td className="px-4 py-3 capitalize text-slate-700 dark:text-slate-300">
                    {u.role}
                  </td>
                  <td className="px-6 py-3 text-right text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {u.is_active ? "Active" : "Disabled"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
