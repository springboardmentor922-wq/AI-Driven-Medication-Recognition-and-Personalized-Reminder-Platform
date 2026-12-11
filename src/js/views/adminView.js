import { api } from "../api.js";
import { escapeHtml } from "../utils.js";

/**
 * Admin Console View (User Management & Caregiver-to-Patient Assignment Matrix).
 * @param {HTMLElement} container
 * @param {{
 *   showToast: (msg: string, type?: string) => void,
 *   onRefreshAll: () => Promise<void>,
 * }} state
 */
export function renderAdminView(container, state) {
  let overview = null;
  let loading = true;

  async function loadAdmin() {
    loading = true;
    draw();
    try {
      overview = await api.getAdminOverview();
    } catch (err) {
      state.showToast(err?.message || "Failed to load admin overview", "error");
    } finally {
      loading = false;
      draw();
    }
  }

  function draw() {
    if (loading || !overview) {
      container.innerHTML = `<div class="ps-card p-8 text-center text-sm text-slate-500">Loading Admin Console...</div>`;
      return;
    }

    const stats = overview.stats || {};
    const users = overview.users || [];
    const patients = overview.patients || [];
    const caregivers = users.filter((u) => u.role === "caregiver");

    container.innerHTML = `
      <div class="space-y-6">
        <div>
          <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Admin Console</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Manage platform accounts, caregiver-to-patient assignments, and system oversight.
          </p>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Registered Users</div>
            <div class="font-display text-2xl font-bold tabular-nums mt-1">${stats.total_users ?? 0}</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Patient Profiles</div>
            <div class="font-display text-2xl font-bold tabular-nums mt-1">${stats.total_patients ?? 0}</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Active Medications</div>
            <div class="font-display text-2xl font-bold tabular-nums mt-1">${stats.active_medications ?? 0}</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Platform Adherence</div>
            <div class="font-display text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-1">${stats.platform_adherence ?? 0}%</div>
          </div>
        </div>

        <!-- Caregiver-Patient Assignment Matrix -->
        <section class="ps-card p-5">
          <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">Caregiver-to-Patient Assignments</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th class="py-2.5 pr-3 font-semibold">Patient</th>
                  <th class="py-2.5 pr-3 font-semibold">Condition</th>
                  <th class="py-2.5 pr-3 font-semibold">Current Caregiver</th>
                  <th class="py-2.5 font-semibold">Assign Caregiver</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                ${patients
                  .map(
                    (p) => `
                  <tr>
                    <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">${escapeHtml(p.full_name)}</td>
                    <td class="py-2.5 pr-3">${escapeHtml(p.primary_condition)}</td>
                    <td class="py-2.5 pr-3">${escapeHtml(p.caregiver_name || "Unassigned")}</td>
                    <td class="py-2.5">
                      <select data-assign-patient="${p.id}" class="ps-input !w-auto !py-1.5 text-xs">
                        <option value="">Unassigned</option>
                        ${caregivers
                          .map(
                            (cg) =>
                              `<option value="${cg.id}" ${
                                p.caregiver_id === cg.id ? "selected" : ""
                              }>${escapeHtml(cg.name)}</option>`
                          )
                          .join("")}
                      </select>
                    </td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </section>

        <!-- Registered User Directory -->
        <section class="ps-card p-5">
          <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">User Directory</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th class="py-2.5 pr-3 font-semibold">Name</th>
                  <th class="py-2.5 pr-3 font-semibold">Email</th>
                  <th class="py-2.5 pr-3 font-semibold">Role</th>
                  <th class="py-2.5 font-semibold">Phone</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                ${users
                  .map(
                    (u) => `
                  <tr>
                    <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">${escapeHtml(u.name)}</td>
                    <td class="py-2.5 pr-3">${escapeHtml(u.email)}</td>
                    <td class="py-2.5 pr-3 capitalize font-semibold text-teal-700 dark:text-teal-400">${escapeHtml(u.role)}</td>
                    <td class="py-2.5">${escapeHtml(u.phone || "—")}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;

    container.querySelectorAll("[data-assign-patient]").forEach((sel) => {
      sel.addEventListener("change", async (e) => {
        const selectEl = /** @type {HTMLSelectElement} */ (e.currentTarget);
        const patientId = Number(selectEl.getAttribute("data-assign-patient"));
        const caregiverId = selectEl.value ? Number(selectEl.value) : null;
        try {
          await api.assignCaregiver(patientId, caregiverId);
          state.showToast("Caregiver assignment updated", "success");
          await loadAdmin();
          await state.onRefreshAll();
        } catch (err) {
          state.showToast(err?.message || "Assignment failed", "error");
        }
      });
    });
  }

  loadAdmin();
}
