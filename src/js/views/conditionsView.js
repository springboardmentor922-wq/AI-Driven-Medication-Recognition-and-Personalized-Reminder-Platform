import { api } from "../api.js";
import { escapeHtml, formatTime12h, iconSvg } from "../utils.js";

const PRIMARY_CATEGORIES = [
  {
    name: "Blood Pressure",
    subtitle: "Antihypertensives & daily BP control",
  },
  {
    name: "Diabetes",
    subtitle: "Glycemic management & insulin support",
  },
  {
    name: "Thyroid",
    subtitle: "Hormone replacement & endocrine balance",
  },
  {
    name: "Antibiotics",
    subtitle: "Course-based infection treatment",
  },
  {
    name: "Vitamins",
    subtitle: "Daily supplements & nutritional support",
  },
  {
    name: "Heart Medications",
    subtitle: "Cardiac, cholesterol & statin therapy",
  },
];

const FALLBACK_META = {
  name: "General Wellness",
  subtitle: "Other prescribed therapies & daily care",
};

/**
 * Disease-Based Medication Organization View (Module 7).
 * Calm neutral slate + single teal accent (amber/rose reserved strictly for real alerts),
 * live search, collapsible condition cards, and quick Schedule / Refill actions.
 * @param {HTMLElement} container
 * @param {{
 *   medications: any[],
 *   onRefresh: () => Promise<void>,
 *   onNavigate: (tab: string) => void,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderConditionsView(container, state) {
  let selectedCategory = "All";
  let searchQ = "";
  const collapsed = new Set();

  function draw() {
    const q = searchQ.trim().toLowerCase();
    const allMeds = state.medications || [];
    const matchingMeds = q
      ? allMeds.filter((m) =>
          `${m.name || ""} ${m.dosage || ""} ${m.condition_category || ""} ${m.instructions || ""}`
            .toLowerCase()
            .includes(q)
        )
      : allMeds;

    /** @type {Record<string, any[]>} */
    const grouped = {};
    for (const cat of PRIMARY_CATEGORIES) {
      grouped[cat.name] = [];
    }

    for (const med of matchingMeds) {
      const key = PRIMARY_CATEGORIES.some((c) => c.name === med.condition_category)
        ? med.condition_category
        : "General Wellness";
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(med);
    }

    const categories = [...PRIMARY_CATEGORIES];
    if ((grouped["General Wellness"] || []).length > 0) {
      categories.push(FALLBACK_META);
    }

    const visibleCategories =
      selectedCategory === "All"
        ? categories
        : categories.filter((c) => c.name === selectedCategory);

    const totalLowStock = allMeds.filter((m) => {
      const u = m.refill_prediction?.urgency;
      return m.is_active !== false && (u === "critical" || u === "warning");
    }).length;

    const totalExpiryAlerts = allMeds.filter((m) => {
      const es = m.refill_prediction?.expiry_status;
      return es === "expired" || es === "expiring_soon";
    }).length;

    container.innerHTML = `
      <div class="space-y-6 ps-view-enter">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Medications by Condition</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Disease-based organization across Blood Pressure, Diabetes, Thyroid, Antibiotics, Vitamins, and Heart Medications.
            </p>
          </div>
          <button type="button" id="cond-go-medicines"
            class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            ${iconSvg("pill", "w-4 h-4")} Manage Medicines
          </button>
        </div>

        <!-- Summary KPI Row -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Active Groups</div>
            <div class="font-display text-2xl font-bold tabular-nums mt-1">${
              categories.filter((c) => (grouped[c.name] || []).length > 0).length
            }</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Total Medications</div>
            <div class="font-display text-2xl font-bold tabular-nums mt-1">${allMeds.length}</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Refill Alerts</div>
            <div class="font-display text-2xl font-bold ${
              totalLowStock > 0 ? "text-amber-600 dark:text-amber-400" : "text-teal-700 dark:text-teal-400"
            } tabular-nums mt-1">${totalLowStock}</div>
          </div>
          <div class="ps-card p-4">
            <div class="text-xs text-slate-500">Expiry Warnings</div>
            <div class="font-display text-2xl font-bold ${
              totalExpiryAlerts > 0 ? "text-rose-600 dark:text-rose-400" : "text-teal-700 dark:text-teal-400"
            } tabular-nums mt-1">${totalExpiryAlerts}</div>
          </div>
        </div>

        <!-- Search + Category Filter Strip -->
        <div class="ps-card p-4 space-y-3">
          <div class="relative max-w-sm">
            <span class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">${iconSvg("search", "w-3.5 h-3.5")}</span>
            <input id="cond-search-input" type="search" value="${escapeHtml(searchQ)}"
              placeholder="Search medicine or condition..." class="ps-input !py-1.5 !pl-8 text-xs" />
          </div>

          <div class="flex flex-wrap gap-2">
            <button type="button" data-cond-filter="All"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                selectedCategory === "All"
                  ? "bg-teal-700 text-white border-teal-700"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              }">
              All (${matchingMeds.length})
            </button>
            ${categories
              .map((cat) => {
                const count = (grouped[cat.name] || []).length;
                const active = selectedCategory === cat.name;
                return `
                  <button type="button" data-cond-filter="${escapeHtml(cat.name)}"
                    class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? "bg-teal-700 text-white border-teal-700"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }">
                    ${escapeHtml(cat.name)} (${count})
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>

        <!-- Condition Sections (Collapsible) -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          ${visibleCategories
            .map((cat) => {
              const items = grouped[cat.name] || [];
              const isCollapsed = collapsed.has(cat.name);
              const lowCount = items.filter((m) => {
                const u = m.refill_prediction?.urgency;
                return m.is_active !== false && (u === "critical" || u === "warning");
              }).length;
              const expCount = items.filter((m) => {
                const es = m.refill_prediction?.expiry_status;
                return es === "expired" || es === "expiring_soon";
              }).length;

              return `
                <section class="ps-card p-5 flex flex-col gap-4">
                  <button type="button" data-cond-toggle="${escapeHtml(cat.name)}"
                    class="w-full flex items-start justify-between gap-3 text-left cursor-pointer group">
                    <div class="flex items-start gap-2.5">
                      <span class="mt-0.5 text-slate-400 transition-transform ${isCollapsed ? "" : "rotate-90"}">
                        ${iconSvg("chevronRight", "w-4 h-4")}
                      </span>
                      <div>
                        <h3 class="font-display text-base font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400">${escapeHtml(cat.name)}</h3>
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(cat.subtitle)}</p>
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 justify-end shrink-0">
                      <span class="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                        ${items.length} med${items.length === 1 ? "" : "s"}
                      </span>
                      ${
                        lowCount > 0
                          ? `<span class="rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">${lowCount} low</span>`
                          : ""
                      }
                      ${
                        expCount > 0
                          ? `<span class="rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">${expCount} exp</span>`
                          : ""
                      }
                    </div>
                  </button>

                  ${
                    isCollapsed
                      ? ""
                      : items.length === 0
                      ? `
                        <div class="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500">
                          No medicines in ${escapeHtml(cat.name)}${q ? " matching your search" : " yet"}.
                        </div>
                      `
                      : `
                        <div class="divide-y divide-slate-100 dark:divide-slate-800">
                          ${items
                            .map((med) => {
                              const pred = med.refill_prediction || {};
                              const isLow = pred.urgency === "critical" || pred.urgency === "warning";
                              const expiryBadge =
                                pred.expiry_status === "expired"
                                  ? `<span class="rounded-md bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 px-1.5 py-0.5 text-[10px] font-semibold">Rx Expired</span>`
                                  : pred.expiry_status === "expiring_soon"
                                  ? `<span class="rounded-md bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 px-1.5 py-0.5 text-[10px] font-semibold">Exp ${pred.expiry_days_left}d</span>`
                                  : "";
                              const slotTimes = (med.schedule_slots || [])
                                .map((s) =>
                                  s === "morning"
                                    ? formatTime12h(med.morning_time)
                                    : s === "afternoon"
                                    ? formatTime12h(med.afternoon_time)
                                    : formatTime12h(med.night_time)
                                )
                                .join(", ");
                              return `
                                <div class="py-3 flex flex-wrap items-center justify-between gap-3">
                                  <div class="min-w-0 flex-1">
                                    <div class="flex flex-wrap items-center gap-1.5">
                                      <span class="font-semibold text-sm text-slate-900 dark:text-white">${escapeHtml(med.name)}</span>
                                      <span class="text-xs text-slate-500">${escapeHtml(med.dosage)}</span>
                                      ${
                                        med.is_active === false
                                          ? `<span class="rounded-md bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 text-[10px] font-semibold">Discontinued</span>`
                                          : ""
                                      }
                                      ${expiryBadge}
                                    </div>
                                    <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                      ${med.remaining_stock} ${escapeHtml(med.unit)} left ·
                                      <span class="${isLow ? "text-rose-600 dark:text-rose-400 font-semibold" : "text-teal-700 dark:text-teal-400 font-medium"}">
                                        ${pred.days_remaining ?? 0}d runway
                                      </span>
                                      ${slotTimes ? ` · ${escapeHtml(slotTimes)}` : ""}
                                    </div>
                                  </div>
                                  <div class="flex items-center gap-1.5 shrink-0">
                                    <button type="button" data-cond-schedule="true"
                                      class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                                      Schedule
                                    </button>
                                    <button type="button" data-cond-refill="${med.id}"
                                      class="px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-semibold hover:bg-teal-100 cursor-pointer">
                                      +30 Refill
                                    </button>
                                  </div>
                                </div>
                              `;
                            })
                            .join("")}
                        </div>
                      `
                  }
                </section>
              `;
            })
            .join("")}
        </div>
      </div>
    `;

    const sInput = /** @type {HTMLInputElement | null} */ (container.querySelector("#cond-search-input"));
    sInput?.addEventListener("input", () => {
      searchQ = sInput.value;
      const pos = sInput.selectionStart ?? searchQ.length;
      draw();
      const next = /** @type {HTMLInputElement | null} */ (container.querySelector("#cond-search-input"));
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    container.querySelector("#cond-go-medicines")?.addEventListener("click", () => {
      state.onNavigate("medicines");
    });

    container.querySelectorAll("[data-cond-schedule]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.onNavigate("schedule");
      });
    });

    container.querySelectorAll("[data-cond-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.getAttribute("data-cond-toggle") || "";
        if (!name) return;
        if (collapsed.has(name)) collapsed.delete(name);
        else collapsed.add(name);
        draw();
      });
    });

    container.querySelectorAll("[data-cond-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedCategory = btn.getAttribute("data-cond-filter") || "All";
        draw();
      });
    });

    container.querySelectorAll("[data-cond-refill]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-cond-refill"));
        if (!id) return;
        try {
          await api.refillMedication(id, 30);
          state.showToast("Refill (+30 units) logged", "success");
          await state.onRefresh();
        } catch (err) {
          state.showToast(err?.message || "Failed to log refill", "error");
        }
      });
    });
  }

  draw();
}
