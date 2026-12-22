import { api } from "../api.js";
import {
  escapeHtml,
  formatTime12h,
  getCourseEndingInfo,
  iconSvg,
  lookupMedicineInfo,
  medicineFormIcon,
  renderProgressBarHtml,
} from "../utils.js";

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
 * Interactive My Medicines Module:
 * - Form icons per dosage type (Tablet, Capsule, Syrup, Inhaler, Drops, Injection)
 * - Stock progress bars + inline course-ending & expiry indicators
 * - Built-in Medicine Info & External Sources lookup (Uses, Symptoms, Active Ingredients, MedlinePlus / Drugs.com / RxList)
 * @param {HTMLElement} container
 * @param {{
 *   activePatientId: number | null,
 *   patientName?: string | null,
 *   medications: any[],
 *   onRefresh: () => Promise<void>,
 *   onAdjustStock?: (medId: number, nextStock: number) => Promise<void>,
 *   onScheduleMed?: (medId: number) => void,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderMedicinesView(container, state) {
  let searchQ = "";
  let statusFilter = "all"; // 'all' | 'active' | 'discontinued'
  let conditionFilter = "All";
  let editingMed = null;
  let detailMed = null;
  let infoLookupName = "";
  let infoDrawerOpen = false;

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
      prescription_expiry: String(fd.get("prescription_expiry") || "") || null,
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
    const activeInfo = infoDrawerOpen ? lookupMedicineInfo(infoLookupName) : null;

    container.innerHTML = `
      <div class="space-y-5 ps-view-enter">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">${
              state.patientName ? `${escapeHtml(state.patientName)}'s Medicines` : "My Medicines"
            }</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Manage prescriptions, adjust stock, inspect uses &amp; ingredients, and jump straight to scheduling.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="med-info-lookup-btn"
              class="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer">
              ${iconSvg("info", "w-4 h-4 text-teal-700 dark:text-teal-400")} Medicine Info Lookup
            </button>
            <button type="button" id="med-add-btn"
              class="px-4 py-2.5 rounded-xl ps-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              ${iconSvg("plus", "w-4 h-4")} Add Medicine
            </button>
          </div>
        </div>

        <!-- Search & Filter Bar -->
        <div class="ps-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div class="relative flex-1 max-w-sm">
              <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">${iconSvg("search", "w-4 h-4")}</span>
              <input id="med-search-input" type="search" value="${escapeHtml(searchQ)}"
                placeholder="Search medicine by name or condition..."
                class="ps-input !pl-9" />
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

          <div class="ps-tab-bar">
            ${["all", "active", "discontinued"]
              .map(
                (st) => `
              <button type="button" data-status-filter="${st}"
                class="ps-tab capitalize ${statusFilter === st ? "ps-tab-active" : ""}">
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
                <button type="button" id="med-empty-add" class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold cursor-pointer">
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
                    const initQty = Math.max(Number(med.initial_quantity || 30), Number(med.remaining_stock || 0), 1);
                    const pct = Math.min(100, Math.round((Number(med.remaining_stock || 0) / initQty) * 100));
                    const course = getCourseEndingInfo(med.end_date);
                    const alertNote =
                      pred.expiry_status === "expired"
                        ? `<span class="text-[11px] font-semibold text-rose-700 dark:text-rose-400">Rx Expired</span>`
                        : pred.expiry_status === "expiring_soon"
                        ? `<span class="text-[11px] font-semibold text-amber-700 dark:text-amber-400">Rx exp ${pred.expiry_days_left}d</span>`
                        : course && (course.status === "ending_soon" || course.status === "ended")
                        ? `<span class="text-[11px] font-semibold text-amber-700 dark:text-amber-400">${escapeHtml(course.label)}</span>`
                        : "";

                    return `
                      <article class="ps-card ps-card-interactive p-5 flex flex-col justify-between gap-4 ${
                        med.is_active === false ? "opacity-75" : ""
                      }">
                        <div class="space-y-3.5">
                          <div class="flex items-start justify-between gap-3">
                            <div class="flex items-start gap-3 min-w-0">
                              <span class="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                                ${medicineFormIcon(med.medicine_type, "w-5 h-5")}
                              </span>
                              <div class="min-w-0">
                                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white truncate">${escapeHtml(med.name)}</h3>
                                <p class="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  ${escapeHtml(med.medicine_type || "Tablet")} · ${escapeHtml(med.dosage)} · ${escapeHtml(med.condition_category)}
                                </p>
                              </div>
                            </div>
                            <span class="text-[11px] font-semibold shrink-0 ${
                              med.is_active === false ? "text-slate-400" : "text-emerald-700 dark:text-emerald-400"
                            }">
                              ${med.is_active === false ? "Inactive" : "Active"}
                            </span>
                          </div>

                          <div class="space-y-1.5">
                            <div class="flex items-center justify-between text-xs">
                              <span class="text-slate-500 tabular-nums">${med.remaining_stock} / ${med.initial_quantity} ${escapeHtml(med.unit)}</span>
                              <span class="font-bold tabular-nums ${isLow ? "text-rose-600 dark:text-rose-400" : "text-teal-700 dark:text-teal-400"}">
                                ${pred.days_remaining ?? 0}d left
                              </span>
                            </div>
                            ${renderProgressBarHtml(pct, isLow ? "#DC2626" : "#0F766E")}
                            <div class="flex items-center justify-between text-[11px] text-slate-500">
                              <span>${med.frequency_per_day}x/day · ${escapeHtml(med.repeat_days || "Daily")}</span>
                              ${alertNote}
                            </div>
                          </div>

                          <p class="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            ${escapeHtml(med.instructions || "Take as prescribed.")}
                          </p>
                        </div>

                        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-lookup-name="${escapeHtml(med.name)}"
                              class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer">
                              Uses &amp; Info
                            </button>
                            <button type="button" data-detail-id="${med.id}"
                              class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                              Details
                            </button>
                            <button type="button" data-edit-id="${med.id}"
                              class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer" title="Edit medicine">
                              ${iconSvg("edit", "w-3.5 h-3.5")}
                            </button>
                            <button type="button" data-refill-id="${med.id}"
                              class="px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-semibold hover:bg-teal-100 cursor-pointer">
                              +30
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

      <!-- Medicine Info & External Sources Slide-Over Drawer -->
      ${
        infoDrawerOpen && activeInfo
          ? `
        <div id="med-info-backdrop" class="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end ps-backdrop-fade">
          <aside class="ps-drawer-panel w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 p-6 flex flex-col gap-5 overflow-y-auto">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h3 class="font-display text-xl font-bold text-slate-900 dark:text-white">Medicine Information</h3>
                <p class="text-xs text-slate-500 mt-0.5">Search uses, symptoms, ingredients, and verified sources.</p>
              </div>
              <button type="button" id="med-info-close" class="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">Close</button>
            </div>

            <form id="med-info-search-form" class="flex gap-2">
              <input id="med-info-query" type="search" value="${escapeHtml(infoLookupName)}"
                placeholder="e.g. Metformin, Amlodipine, Amoxicillin..." class="ps-input flex-1 text-xs" />
              <button type="submit" class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold cursor-pointer">Search</button>
            </form>

            ${
              infoLookupName.trim()
                ? `
                  <div class="space-y-4">
                    <div>
                      <div class="text-xs font-semibold text-teal-700 dark:text-teal-400">Reference Summary</div>
                      <h4 class="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">${escapeHtml(activeInfo.name)}</h4>
                    </div>

                    <div class="space-y-3 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      <div class="pb-3">
                        <div class="font-semibold text-slate-900 dark:text-white mb-1">Common Uses</div>
                        <p class="text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(activeInfo.uses)}</p>
                      </div>
                      <div class="py-3">
                        <div class="font-semibold text-slate-900 dark:text-white mb-1">Symptoms / Conditions Addressed</div>
                        <p class="text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(activeInfo.symptoms)}</p>
                      </div>
                      <div class="py-3">
                        <div class="font-semibold text-slate-900 dark:text-white mb-1">Active Ingredients</div>
                        <p class="text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(activeInfo.ingredients)}</p>
                      </div>
                      <div class="pt-3">
                        <div class="font-semibold text-slate-900 dark:text-white mb-1">General Guidance</div>
                        <p class="text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(activeInfo.guidance)}</p>
                      </div>
                    </div>

                    <div class="space-y-2 pt-2">
                      <div class="text-xs font-semibold text-slate-900 dark:text-white">External Clinical Sources</div>
                      <div class="grid grid-cols-1 gap-2">
                        ${activeInfo.links
                          .map(
                            (l) => `
                          <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer"
                            class="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-teal-400 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100 transition">
                            <span>View ${escapeHtml(activeInfo.name)} on ${escapeHtml(l.label)}</span>
                            ${iconSvg("external", "w-3.5 h-3.5 text-teal-700 dark:text-teal-400")}
                          </a>
                        `
                          )
                          .join("")}
                      </div>
                    </div>

                    <p class="text-[11px] text-slate-400 leading-relaxed">
                      Educational reference only — always confirm dosage, side effects, and interactions with your prescribing doctor or pharmacist.
                    </p>
                  </div>
                `
                : `<div class="py-10 text-center text-xs text-slate-500">Type a medicine name above or click <strong>Uses &amp; Info</strong> on any card to look up clinical details.</div>`
            }
          </aside>
        </div>
      `
          : ""
      }

      ${
        editingMed
          ? `
        <div class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div class="ps-card w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 shadow-xl ps-view-enter">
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

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Prescription Expiry (Optional)</label>
                  <input name="prescription_expiry" type="date" value="${escapeHtml(editingMed.prescription_expiry || "")}" class="ps-input" />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                <button type="submit" class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold cursor-pointer">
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
          <div class="ps-card w-full max-w-lg p-6 shadow-xl space-y-4 ps-view-enter">
            <div class="flex items-start justify-between">
              <div class="flex items-center gap-3">
                <span class="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                  ${medicineFormIcon(detailMed.medicine_type, "w-5 h-5")}
                </span>
                <div>
                  <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">${escapeHtml(detailMed.name)}</h3>
                  <p class="text-xs text-slate-500">${escapeHtml(detailMed.medicine_type || "Tablet")} · ${escapeHtml(detailMed.dosage)} · ${escapeHtml(detailMed.condition_category)}</p>
                </div>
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
            <div class="flex flex-wrap justify-end gap-2 pt-1">
              <button type="button" data-lookup-name="${escapeHtml(detailMed.name)}"
                class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">
                Uses &amp; Ingredients
              </button>
              ${
                state.onScheduleMed
                  ? `<button type="button" id="med-detail-schedule" class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold cursor-pointer">Edit Schedule</button>`
                  : ""
              }
            </div>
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

    container.querySelector("#med-info-lookup-btn")?.addEventListener("click", () => {
      infoDrawerOpen = true;
      infoLookupName = allMeds[0]?.name || "";
      draw();
    });
    container.querySelectorAll("[data-lookup-name]").forEach((btn) => {
      btn.addEventListener("click", () => {
        detailMed = null;
        infoLookupName = btn.getAttribute("data-lookup-name") || "";
        infoDrawerOpen = true;
        draw();
      });
    });
    container.querySelector("#med-info-close")?.addEventListener("click", () => {
      infoDrawerOpen = false;
      draw();
    });
    container.querySelector("#med-info-backdrop")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) {
        infoDrawerOpen = false;
        draw();
      }
    });
    container.querySelector("#med-info-search-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const qEl = /** @type {HTMLInputElement | null} */ (container.querySelector("#med-info-query"));
      infoLookupName = qEl?.value.trim() || "";
      draw();
    });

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

    container.querySelector("#med-detail-schedule")?.addEventListener("click", () => {
      const id = detailMed?.id;
      detailMed = null;
      if (id && state.onScheduleMed) state.onScheduleMed(id);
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
