import { api } from "../api.js";
import { escapeHtml, formatTime12h, iconSvg } from "../utils.js";

const CONDITIONS = [
  "All",
  "Blood Pressure",
  "Diabetes",
  "Thyroid",
  "Heart Medications",
  "Antibiotics",
  "Vitamins",
  "General Wellness",
];

const MEDICINE_TYPES = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Injection",
  "Inhaler",
  "Drops",
  "Ointment",
];

/**
 * Milestone 2 Step 1: My Medicines Module (CRUD + Search + Active/Discontinued Filter + Details).
 * @param {HTMLElement} container
 * @param {{
 *   activePatientId: number | null,
 *   medications: any[],
 *   onRefresh: () => Promise<void>,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderMedicinesView(container, state) {
  let searchQ = "";
  let statusFilter = "all"; // 'all' | 'active' | 'discontinued'
  let conditionFilter = "All";
  let editingMed = null; // null | {} (new) | med obj (edit)
  let detailMed = null;

  async function saveMedicationForm(form) {
    const fd = new FormData(form);
    const freq = Number(fd.get("frequency_per_day") || 1);
    let slots = ["morning"];
    if (freq === 2) slots = ["morning", "night"];
    if (freq >= 3) slots = ["morning", "afternoon", "night"];

    const payload = {
      patient_id: state.activePatientId,
      name: String(fd.get("name") || "").trim(),
      medicine_type: String(fd.get("medicine_type") || "Tablet"),
      dosage: String(fd.get("dosage") || "").trim(),
      condition_category: String(fd.get("condition_category") || "General Wellness"),
      initial_quantity: Number(fd.get("initial_quantity") || 30),
      remaining_stock: Number(fd.get("remaining_stock") || fd.get("initial_quantity") || 30),
      unit: String(fd.get("unit") || "tablets"),
      qty_per_dose: Number(fd.get("qty_per_dose") || 1),
      frequency_per_day: freq,
      schedule_slots: slots,
      start_date: String(fd.get("start_date") || "") || null,
      end_date: String(fd.get("end_date") || "") || null,
      instructions: String(fd.get("instructions") || "").trim(),
      is_active: form.querySelector("[name='is_active']")
        ? /** @type {HTMLInputElement} */ (form.querySelector("[name='is_active']")).checked
        : true,
    };

    if (editingMed && editingMed.id) {
      await api.updateMedication(editingMed.id, payload);
      state.showToast(`Updated ${payload.name}`, "success");
    } else {
      await api.createMedication(payload);
      state.showToast(`Added ${payload.name} to My Medicines`, "success");
    }
    editingMed = null;
    await state.onRefresh();
  }

  function draw() {
    const allMeds = state.medications || [];
    const filtered = allMeds.filter((m) => {
      if (statusFilter === "active" && m.is_active === false) return false;
      if (statusFilter === "discontinued" && m.is_active !== false) return false;
      if (conditionFilter !== "All" && m.condition_category !== conditionFilter) return false;
      if (searchQ) {
        const q = searchQ.toLowerCase();
        const match =
          (m.name || "").toLowerCase().includes(q) ||
          (m.condition_category || "").toLowerCase().includes(q) ||
          (m.medicine_type || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    const todayIso = new Date().toISOString().slice(0, 10);

    container.innerHTML = `
      <div class="space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">My Medicines</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Add, search, inspect, update, refill, or discontinue prescribed medicines.
            </p>
          </div>
          <button type="button" id="med-add-btn"
            class="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            ${iconSvg("plus", "w-4 h-4")} Add Medicine
          </button>
        </div>

        <!-- Search & Filter Bar -->
        <div class="ps-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div class="relative flex-1 max-w-sm">
              <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">${iconSvg("search", "w-4 h-4")}</span>
              <input id="med-search-input" type="search" value="${escapeHtml(searchQ)}"
                placeholder="Search medicine by name or condition..."
                class="ps-input pl-9" />
            </div>
            <select id="med-condition-select" class="ps-input !w-auto">
              ${CONDITIONS.map(
                (c) =>
                  `<option value="${escapeHtml(c)}" ${
                    conditionFilter === c ? "selected" : ""
                  }>${escapeHtml(c)}</option>`
              ).join("")}
            </select>
          </div>

          <div class="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            ${["all", "active", "discontinued"]
              .map(
                (st) => `
              <button type="button" data-status-filter="${st}"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  statusFilter === st
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }">
                ${st}
              </button>
            `
              )
              .join("")}
          </div>
        </div>

        <!-- Medicine Cards -->
        ${
          filtered.length === 0
            ? `
              <div class="ps-card p-10 text-center">
                <p class="text-sm text-slate-500 dark:text-slate-400 mb-3">No medicines match your current search or filter.</p>
                <button type="button" id="med-empty-add" class="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer">
                  + Add New Medicine
                </button>
              </div>
            `
            : `
              <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                ${filtered
                  .map((med) => {
                    const pred = med.refill_prediction || {};
                    const isLow = pred.urgency === "critical" || pred.urgency === "warning";
                    return `
                      <article class="ps-card p-5 flex flex-col justify-between gap-4 ${
                        med.is_active === false ? "opacity-75" : ""
                      }">
                        <div>
                          <div class="flex items-start justify-between gap-2">
                            <div>
                              <div class="flex items-center gap-2">
                                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">${escapeHtml(med.name)}</h3>
                                <span class="rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                  med.is_active === false
                                    ? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                    : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                }">
                                  ${med.is_active === false ? "Discontinued" : "Active"}
                                </span>
                              </div>
                              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                ${escapeHtml(med.medicine_type || "Tablet")} · ${escapeHtml(med.dosage)} · ${escapeHtml(med.condition_category)}
                              </p>
                            </div>
                          </div>

                          <div class="mt-4 grid grid-cols-3 gap-2 text-center rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                            <div>
                              <div class="text-[11px] text-slate-500">Remaining</div>
                              <div class="font-display text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                                ${med.remaining_stock} ${escapeHtml(med.unit)}
                              </div>
                            </div>
                            <div>
                              <div class="text-[11px] text-slate-500">Frequency</div>
                              <div class="font-display text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                                ${med.frequency_per_day}x / day
                              </div>
                            </div>
                            <div>
                              <div class="text-[11px] text-slate-500">Runway</div>
                              <div class="font-display text-sm font-bold tabular-nums ${
                                isLow ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"
                              }">
                                ${pred.days_remaining ?? 0}d
                              </div>
                            </div>
                          </div>

                          <p class="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            ${escapeHtml(med.instructions || "Take as prescribed.")}
                          </p>
                        </div>

                        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                          <div class="flex items-center gap-1.5">
                            <button type="button" data-detail-id="${med.id}"
                              class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                              Details
                            </button>
                            <button type="button" data-edit-id="${med.id}"
                              class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer">
                              ${iconSvg("edit", "w-3.5 h-3.5")} Edit
                            </button>
                            <button type="button" data-refill-id="${med.id}"
                              class="px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-semibold hover:bg-teal-100 cursor-pointer">
                              +30 Refill
                            </button>
                          </div>
                          <button type="button" data-delete-id="${med.id}"
                            class="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer" title="Delete medicine">
                            ${iconSvg("trash", "w-4 h-4")}
                          </button>
                        </div>
                      </article>
                    `;
                  })
                  .join("")}
              </div>
            `
        }
      </div>

      ${
        editingMed
          ? `
        <div class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div class="ps-card w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div class="flex items-center justify-between mb-4">
              <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">
                ${editingMed.id ? `Edit ${escapeHtml(editingMed.name)}` : "Add New Medicine"}
              </h3>
              <button type="button" id="med-modal-close" class="text-slate-400 hover:text-slate-700 text-sm font-semibold cursor-pointer">Close</button>
            </div>

            <form id="med-form" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Medicine Name *</label>
                  <input name="name" required value="${escapeHtml(editingMed.name || "")}" placeholder="e.g. Metformin" class="ps-input" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Medicine Type</label>
                  <select name="medicine_type" class="ps-input">
                    ${MEDICINE_TYPES.map(
                      (t) =>
                        `<option value="${t}" ${
                          (editingMed.medicine_type || "Tablet") === t ? "selected" : ""
                        }>${t}</option>`
                    ).join("")}
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Dosage *</label>
                  <input name="dosage" required value="${escapeHtml(editingMed.dosage || "")}" placeholder="e.g. 500 mg" class="ps-input" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Total Quantity</label>
                  <input name="initial_quantity" type="number" min="1" step="1" value="${escapeHtml(editingMed.initial_quantity ?? 30)}" class="ps-input" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Remaining Stock</label>
                  <input name="remaining_stock" type="number" min="0" step="0.5" value="${escapeHtml(editingMed.remaining_stock ?? editingMed.initial_quantity ?? 30)}" class="ps-input" />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Unit</label>
                  <select name="unit" class="ps-input">
                    ${["tablets", "capsules", "ml", "drops", "puffs", "units"]
                      .map(
                        (u) =>
                          `<option value="${u}" ${(editingMed.unit || "tablets") === u ? "selected" : ""}>${u}</option>`
                      )
                      .join("")}
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Frequency</label>
                  <select name="frequency_per_day" class="ps-input">
                    <option value="1" ${Number(editingMed.frequency_per_day || 1) === 1 ? "selected" : ""}>Once daily (1x)</option>
                    <option value="2" ${Number(editingMed.frequency_per_day || 1) === 2 ? "selected" : ""}>Twice daily (2x)</option>
                    <option value="3" ${Number(editingMed.frequency_per_day || 1) >= 3 ? "selected" : ""}>Three times daily (3x)</option>
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Qty Per Dose</label>
                  <input name="qty_per_dose" type="number" min="0.25" step="0.25" value="${escapeHtml(editingMed.qty_per_dose ?? 1)}" class="ps-input" />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Health Condition</label>
                  <select name="condition_category" class="ps-input">
                    ${CONDITIONS.filter((c) => c !== "All")
                      .map(
                        (c) =>
                          `<option value="${escapeHtml(c)}" ${
                            (editingMed.condition_category || "General Wellness") === c ? "selected" : ""
                          }>${escapeHtml(c)}</option>`
                      )
                      .join("")}
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Start Date</label>
                  <input name="start_date" type="date" value="${escapeHtml(editingMed.start_date || todayIso)}" class="ps-input" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">End Date (Optional)</label>
                  <input name="end_date" type="date" value="${escapeHtml(editingMed.end_date || "")}" class="ps-input" />
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Instructions</label>
                <textarea name="instructions" rows="2" placeholder="e.g. Take after meals with water" class="ps-input">${escapeHtml(editingMed.instructions || "")}</textarea>
              </div>

              <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input type="checkbox" name="is_active" ${editingMed.is_active !== false ? "checked" : ""} class="rounded" />
                Active prescription (uncheck to mark Discontinued)
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button type="button" id="med-form-cancel" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">Cancel</button>
                <button type="submit" class="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer">
                  ${editingMed.id ? "Save Changes" : "Add Medicine"}
                </button>
              </div>
            </form>
          </div>
        </div>
      `
          : ""
      }

      ${
        detailMed
          ? `
        <div class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div class="ps-card w-full max-w-lg p-6 shadow-xl space-y-4">
            <div class="flex items-start justify-between">
              <div>
                <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">${escapeHtml(detailMed.name)}</h3>
                <p class="text-xs text-slate-500">${escapeHtml(detailMed.medicine_type || "Tablet")} · ${escapeHtml(detailMed.dosage)} · ${escapeHtml(detailMed.condition_category)}</p>
              </div>
              <button type="button" id="med-detail-close" class="text-slate-400 hover:text-slate-700 text-sm font-semibold cursor-pointer">Close</button>
            </div>
            <dl class="grid grid-cols-2 gap-3 text-xs">
              <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <dt class="text-slate-500">Status</dt>
                <dd class="font-semibold mt-0.5">${detailMed.is_active !== false ? "Active" : "Discontinued"}</dd>
              </div>
              <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <dt class="text-slate-500">Stock Remaining</dt>
                <dd class="font-semibold mt-0.5 tabular-nums">${detailMed.remaining_stock} / ${detailMed.initial_quantity} ${escapeHtml(detailMed.unit)}</dd>
              </div>
              <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <dt class="text-slate-500">Start / End Date</dt>
                <dd class="font-semibold mt-0.5">${escapeHtml(detailMed.start_date || "—")} to ${escapeHtml(detailMed.end_date || "Ongoing")}</dd>
              </div>
              <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <dt class="text-slate-500">Schedule &amp; Repeat</dt>
                <dd class="font-semibold mt-0.5">${escapeHtml((detailMed.schedule_slots || []).join(", "))} (${escapeHtml(detailMed.repeat_days || "Daily")})</dd>
              </div>
              <div class="col-span-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <dt class="text-slate-500">Scheduled Times</dt>
                <dd class="font-semibold mt-0.5">Morning ${escapeHtml(formatTime12h(detailMed.morning_time))} · Afternoon ${escapeHtml(formatTime12h(detailMed.afternoon_time))} · Night ${escapeHtml(formatTime12h(detailMed.night_time))}</dd>
              </div>
              <div class="col-span-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <dt class="text-slate-500">Instructions</dt>
                <dd class="font-medium mt-0.5">${escapeHtml(detailMed.instructions || "Take as directed.")}</dd>
              </div>
            </dl>
          </div>
        </div>
      `
          : ""
      }
    `;

    container.querySelector("#med-search-input")?.addEventListener("input", (e) => {
      searchQ = /** @type {HTMLInputElement} */ (e.currentTarget).value;
      draw();
      const input = /** @type {HTMLInputElement | null} */ (container.querySelector("#med-search-input"));
      if (input) {
        input.focus();
        input.setSelectionRange(searchQ.length, searchQ.length);
      }
    });

    container.querySelector("#med-condition-select")?.addEventListener("change", (e) => {
      conditionFilter = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
      draw();
    });

    container.querySelectorAll("[data-status-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        statusFilter = btn.getAttribute("data-status-filter") || "all";
        draw();
      });
    });

    const openNew = () => {
      editingMed = { is_active: true };
      draw();
    };
    container.querySelector("#med-add-btn")?.addEventListener("click", openNew);
    container.querySelector("#med-empty-add")?.addEventListener("click", openNew);

    container.querySelectorAll("[data-edit-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-edit-id"));
        editingMed = allMeds.find((m) => m.id === id) || null;
        draw();
      });
    });

    container.querySelectorAll("[data-detail-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-detail-id"));
        detailMed = allMeds.find((m) => m.id === id) || null;
        draw();
      });
    });

    container.querySelectorAll("[data-refill-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-refill-id"));
        if (!id) return;
        await api.refillMedication(id, 30);
        state.showToast("Refill (+30 units) recorded", "success");
        await state.onRefresh();
      });
    });

    container.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-delete-id"));
        if (!id) return;
        await api.deleteMedication(id);
        state.showToast("Medicine removed", "info");
        await state.onRefresh();
      });
    });

    container.querySelector("#med-modal-close")?.addEventListener("click", () => {
      editingMed = null;
      draw();
    });
    container.querySelector("#med-form-cancel")?.addEventListener("click", () => {
      editingMed = null;
      draw();
    });
    container.querySelector("#med-detail-close")?.addEventListener("click", () => {
      detailMed = null;
      draw();
    });

    container.querySelector("#med-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await saveMedicationForm(/** @type {HTMLFormElement} */ (e.currentTarget));
      } catch (err) {
        state.showToast(err?.message || "Failed to save medicine", "error");
      }
    });
  }

  draw();
}
