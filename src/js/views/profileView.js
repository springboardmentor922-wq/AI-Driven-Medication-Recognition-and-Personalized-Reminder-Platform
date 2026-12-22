import { api } from "../api.js";
import { escapeHtml, iconSvg } from "../utils.js";

/**
 * Milestone 1 Step 9: Patient and Caregiver Profile Management View.
 * @param {HTMLElement} container
 * @param {{
 *   user: any,
 *   onProfileUpdated: () => Promise<void>,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderProfileView(container, state) {
  let profileData = null;
  let loading = true;

  async function loadProfile() {
    loading = true;
    draw();
    try {
      profileData = await api.getProfile();
    } catch (err) {
      state.showToast(err?.message || "Failed to load profile", "error");
    } finally {
      loading = false;
      draw();
    }
  }

  function draw() {
    if (loading || !profileData) {
      container.innerHTML = `<div class="ps-card p-8 text-center text-sm text-slate-500">Loading profile...</div>`;
      return;
    }

    const user = profileData.user || state.user;
    const role = user.role;

    if (role === "caregiver") {
      const cg = profileData.caregiver_profile || {};
      const assigned = profileData.assigned_patients || [];

      container.innerHTML = `
        <div class="space-y-6">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Caregiver Profile</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">Manage your caregiver contact details and review assigned patients.</p>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section class="lg:col-span-6 ps-card p-5">
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">Personal &amp; Clinical Details</h3>
              <form id="prof-cg-form" class="space-y-3.5">
                <div>
                  <label class="block text-xs font-semibold mb-1">Full Name</label>
                  <input name="full_name" required value="${escapeHtml(cg.full_name || user.name)}" class="ps-input" />
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-semibold mb-1">Email Address</label>
                    <input value="${escapeHtml(cg.email || user.email)}" disabled class="ps-input opacity-70" />
                  </div>
                  <div>
                    <label class="block text-xs font-semibold mb-1">Contact Number</label>
                    <input name="phone" value="${escapeHtml(cg.phone || user.phone || "")}" placeholder="+91 98765 43210" class="ps-input" />
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-semibold mb-1">Specialization / Care Focus</label>
                  <input name="specialization" value="${escapeHtml(cg.specialization || "Medication Care")}" class="ps-input" />
                </div>
                <div>
                  <label class="block text-xs font-semibold mb-1">Notes</label>
                  <textarea name="notes" rows="3" class="ps-input">${escapeHtml(cg.notes || "")}</textarea>
                </div>
                <button type="submit" class="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer">
                  Save Caregiver Profile
                </button>
              </form>
            </section>

            <section class="lg:col-span-6 ps-card p-5">
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">Assigned Patient Information (${assigned.length})</h3>
              ${
                assigned.length === 0
                  ? `<p class="text-sm text-slate-500 py-4">No patients currently assigned.</p>`
                  : `
                    <div class="space-y-2.5">
                      ${assigned
                        .map(
                          (p) => `
                        <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                          <div class="font-semibold text-sm text-slate-900 dark:text-white">${escapeHtml(p.full_name)}</div>
                          <div class="text-xs text-slate-500 mt-0.5">
                            ${p.age ? `Age ${p.age} · ` : ""}${escapeHtml(p.primary_condition || "General Care")}
                          </div>
                          ${p.emergency_contact ? `<div class="text-xs text-slate-500 mt-1">Emergency: ${escapeHtml(p.emergency_contact)}</div>` : ""}
                        </div>
                      `
                        )
                        .join("")}
                    </div>
                  `
              }
            </section>
          </div>
        </div>
      `;

      container.querySelector("#prof-cg-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(/** @type {HTMLFormElement} */ (e.currentTarget));
        try {
          await api.updateProfile({
            full_name: String(fd.get("full_name") || "").trim(),
            name: String(fd.get("full_name") || "").trim(),
            phone: String(fd.get("phone") || "").trim(),
            specialization: String(fd.get("specialization") || "").trim(),
            notes: String(fd.get("notes") || "").trim(),
          });
          state.showToast("Caregiver profile updated", "success");
          await state.onProfileUpdated();
          await loadProfile();
        } catch (err) {
          state.showToast(err?.message || "Failed to update profile", "error");
        }
      });
      return;
    }

    if (role === "patient") {
      const p = profileData.patient_profile || {};
      container.innerHTML = `
        <div class="space-y-6 max-w-3xl">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Patient Profile</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Update your personal information, date of birth, contact details, and basic health conditions.
            </p>
          </div>

          <section class="ps-card p-6">
            <form id="prof-patient-form" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-semibold mb-1">Full Name</label>
                  <input name="full_name" required value="${escapeHtml(p.full_name || user.name)}" class="ps-input" />
                </div>
                <div>
                  <label class="block text-xs font-semibold mb-1">Email Address</label>
                  <input value="${escapeHtml(p.email || user.email)}" disabled class="ps-input opacity-70" />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label class="block text-xs font-semibold mb-1">Date of Birth</label>
                  <input name="date_of_birth" type="date" value="${escapeHtml(p.date_of_birth || "")}" class="ps-input" />
                </div>
                <div>
                  <label class="block text-xs font-semibold mb-1">Age</label>
                  <input name="age" type="number" min="1" max="120" value="${escapeHtml(p.age ?? "")}" class="ps-input" />
                </div>
                <div>
                  <label class="block text-xs font-semibold mb-1">Contact Number</label>
                  <input name="phone" value="${escapeHtml(p.phone || user.phone || "")}" placeholder="+91 98765 43210" class="ps-input" />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-semibold mb-1">Basic Health Conditions</label>
                  <input name="primary_condition" value="${escapeHtml(p.primary_condition || "General Wellness")}" placeholder="e.g. Hypertension, Diabetes" class="ps-input" />
                </div>
                <div>
                  <label class="block text-xs font-semibold mb-1">Emergency Contact</label>
                  <input name="emergency_contact" value="${escapeHtml(p.emergency_contact || "")}" placeholder="Name & phone" class="ps-input" />
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold mb-1">Medical Notes</label>
                <textarea name="notes" rows="3" class="ps-input">${escapeHtml(p.notes || "")}</textarea>
              </div>

              ${
                p.caregiver_name
                  ? `<div class="rounded-xl bg-teal-50 dark:bg-teal-950/40 px-3.5 py-2.5 text-xs text-teal-800 dark:text-teal-200">
                      Assigned Caregiver: <strong>${escapeHtml(p.caregiver_name)}</strong>
                    </div>`
                  : ""
              }

              <button type="submit" class="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer">
                Save Patient Profile
              </button>
            </form>
          </section>
        </div>
      `;

      container.querySelector("#prof-patient-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(/** @type {HTMLFormElement} */ (e.currentTarget));
        try {
          await api.updateProfile({
            full_name: String(fd.get("full_name") || "").trim(),
            name: String(fd.get("full_name") || "").trim(),
            date_of_birth: String(fd.get("date_of_birth") || "") || null,
            age: fd.get("age") ? Number(fd.get("age")) : null,
            phone: String(fd.get("phone") || "").trim(),
            primary_condition: String(fd.get("primary_condition") || "General Wellness").trim(),
            emergency_contact: String(fd.get("emergency_contact") || "").trim(),
            notes: String(fd.get("notes") || "").trim(),
          });
          state.showToast("Patient profile updated", "success");
          await state.onProfileUpdated();
          await loadProfile();
        } catch (err) {
          state.showToast(err?.message || "Failed to update profile", "error");
        }
      });
      return;
    }

    // Admin Profile
    container.innerHTML = `
      <div class="space-y-6 max-w-2xl">
        <div>
          <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Administrator Profile</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400">Account details for platform administration.</p>
        </div>
        <section class="ps-card p-6">
          <form id="prof-admin-form" class="space-y-4">
            <div>
              <label class="block text-xs font-semibold mb-1">Full Name</label>
              <input name="name" required value="${escapeHtml(user.name)}" class="ps-input" />
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Email Address</label>
              <input value="${escapeHtml(user.email)}" disabled class="ps-input opacity-70" />
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Phone</label>
              <input name="phone" value="${escapeHtml(user.phone || "")}" class="ps-input" />
            </div>
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer">
              Save Admin Profile
            </button>
          </form>
        </section>
      </div>
    `;

    container.querySelector("#prof-admin-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(/** @type {HTMLFormElement} */ (e.currentTarget));
      try {
        await api.updateProfile({
          name: String(fd.get("name") || "").trim(),
          phone: String(fd.get("phone") || "").trim(),
        });
        state.showToast("Profile updated", "success");
        await state.onProfileUpdated();
        await loadProfile();
      } catch (err) {
        state.showToast(err?.message || "Failed to update profile", "error");
      }
    });
  }

  loadProfile();
}
