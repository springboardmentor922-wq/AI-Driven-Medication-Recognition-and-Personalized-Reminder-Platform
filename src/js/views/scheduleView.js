import { api } from "../api.js";
import {
  buildGoogleCalendarUrl,
  escapeHtml,
  formatTime12h,
  iconSvg,
  medicineFormIcon,
  statusBadgeHtml,
} from "../utils.js";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SLOT_PRESETS = {
  morning: ["07:00", "08:00", "09:00"],
  afternoon: ["12:30", "13:30", "15:00"],
  night: ["20:00", "21:00", "22:00"],
};

/**
 * Interactive Medication Schedule View:
 * - Pre-selects transferred medicine from OCR or Medicines
 * - Repeat modes: Daily, Alternate Days (INTERVAL=2), Selected Days
 * - Quick timing preset chips + Google Calendar auto-sync & per-dose link
 * @param {HTMLElement} container
 * @param {{
 *   medications: any[],
 *   todayDoses: any[],
 *   initialMedId?: number | null,
 *   onRefresh: () => Promise<void>,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderScheduleView(container, state) {
  const meds = state.medications || [];
  let selectedMedId =
    (state.initialMedId && meds.some((m) => m.id === state.initialMedId)
      ? state.initialMedId
      : meds[0]?.id) || null;

  function draw() {
    const selectedMed = meds.find((m) => m.id === selectedMedId) || meds[0] || null;
    const doses = state.todayDoses || [];
    const grouped = {
      morning: doses.filter((d) => d.slot === "morning"),
      afternoon: doses.filter((d) => d.slot === "afternoon"),
      night: doses.filter((d) => d.slot === "night"),
    };

    const repeatStr = selectedMed?.repeat_days || "Daily";
    const repeatModeInit =
      repeatStr === "Alternate Days"
        ? "alternate"
        : repeatStr !== "Daily"
        ? "custom"
        : "daily";
    const customDaySet = new Set(
      repeatModeInit === "custom" ? repeatStr.split(",").map((s) => s.trim()) : WEEKDAYS
    );
    const activeSlots = new Set(selectedMed?.schedule_slots || ["morning"]);

    container.innerHTML = `
      <div class="space-y-6 ps-view-enter">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Medication Schedule</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Set daily, alternate-day, or custom weekday timings — auto-syncs to Google Calendar when linked.
            </p>
          </div>
          <button type="button" id="sched-sync-gcal"
            class="px-4 py-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 text-teal-800 dark:text-teal-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            ${iconSvg("calendar", "w-4 h-4")} Sync to Google Calendar
          </button>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <!-- Configure Dosage Schedule Form -->
          <section class="lg:col-span-6 ps-card p-5 space-y-4">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Configure Dosage Schedule</h3>

            ${
              meds.length === 0
                ? `<p class="text-sm text-slate-500 py-4">Add a medicine under "My Medicines" or scan a prescription first to configure its schedule.</p>`
                : `
                  <form id="sched-form" class="space-y-4">
                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Medicine</label>
                      <select id="sched-med-select" name="medication_id" class="ps-input">
                        ${meds
                          .map(
                            (m) =>
                              `<option value="${m.id}" ${
                                selectedMed && m.id === selectedMed.id ? "selected" : ""
                              }>${escapeHtml(m.name)} (${escapeHtml(m.dosage)}) ${m.is_active === false ? "[Inactive]" : ""}</option>`
                          )
                          .join("")}
                      </select>
                    </div>

                    ${
                      selectedMed
                        ? `
                      <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <span class="h-9 w-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                          ${medicineFormIcon(selectedMed.medicine_type, "w-4 h-4")}
                        </span>
                        <div>
                          <div class="font-semibold text-slate-900 dark:text-white">${escapeHtml(selectedMed.name)} · ${escapeHtml(selectedMed.dosage)}</div>
                          <div>${escapeHtml(selectedMed.condition_category)} · Stock: <span class="tabular-nums font-semibold">${selectedMed.remaining_stock} ${escapeHtml(selectedMed.unit)}</span></div>
                        </div>
                      </div>

                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Dosage Per Dose (${escapeHtml(selectedMed.unit)})</label>
                          <input name="qty_per_dose" type="number" min="0.25" step="0.25" value="${escapeHtml(selectedMed.qty_per_dose ?? 1)}" class="ps-input tabular-nums" />
                        </div>
                        <div>
                          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Frequency</label>
                          <select id="sched-freq" name="frequency_per_day" class="ps-input">
                            <option value="1" ${Number(selectedMed.frequency_per_day || 1) === 1 ? "selected" : ""}>Once daily (1x)</option>
                            <option value="2" ${Number(selectedMed.frequency_per_day || 1) === 2 ? "selected" : ""}>Twice daily (2x)</option>
                            <option value="3" ${Number(selectedMed.frequency_per_day || 1) >= 3 ? "selected" : ""}>Three times daily (3x)</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Reminder Timings</label>
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          ${[
                            { key: "morning", label: "Morning", icon: "sun", val: selectedMed.morning_time || "08:00" },
                            { key: "afternoon", label: "Afternoon", icon: "clock", val: selectedMed.afternoon_time || "13:30" },
                            { key: "night", label: "Night", icon: "moon", val: selectedMed.night_time || "21:00" },
                          ]
                            .map(
                              (s) => `
                            <div class="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 space-y-2">
                              <label class="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                                <input type="checkbox" name="slot_${s.key}" ${activeSlots.has(s.key) ? "checked" : ""} class="accent-teal-700" />
                                ${iconSvg(s.icon, "w-3.5 h-3.5 text-teal-700 dark:text-teal-400")} ${s.label}
                              </label>
                              <input type="time" id="time-${s.key}" name="${s.key}_time" value="${escapeHtml(s.val)}" class="ps-input !py-1.5 text-xs font-mono-tabular" />
                              <div class="flex flex-wrap gap-1">
                                ${SLOT_PRESETS[s.key]
                                  .map(
                                    (t) => `<button type="button" data-time-target="${s.key}" data-time-val="${t}"
                                      class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950 text-[10px] font-mono-tabular text-slate-600 dark:text-slate-300 cursor-pointer">${t}</button>`
                                  )
                                  .join("")}
                              </div>
                            </div>
                          `
                            )
                            .join("")}
                        </div>
                      </div>

                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Start Date</label>
                          <input name="start_date" type="date" value="${escapeHtml(selectedMed.start_date || new Date().toISOString().slice(0, 10))}" class="ps-input" />
                        </div>
                        <div>
                          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">End Date (Optional)</label>
                          <input name="end_date" type="date" value="${escapeHtml(selectedMed.end_date || "")}" class="ps-input" />
                        </div>
                      </div>

                      <div>
                        <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Repeat Cadence</label>
                        <div class="grid grid-cols-3 gap-2 mb-2.5 text-xs">
                          ${[
                            { id: "daily", label: "Daily" },
                            { id: "alternate", label: "Alternate Days" },
                            { id: "custom", label: "Selected Days" },
                          ]
                            .map(
                              (opt) => `
                            <label class="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-2 py-2 font-semibold cursor-pointer hover:border-teal-400">
                              <input type="radio" name="repeat_mode" value="${opt.id}" ${repeatModeInit === opt.id ? "checked" : ""} class="accent-teal-700" />
                              <span class="whitespace-nowrap">${opt.label}</span>
                            </label>
                          `
                            )
                            .join("")}
                        </div>
                        <div id="sched-weekdays" class="flex flex-wrap gap-1.5 ${repeatModeInit !== "custom" ? "opacity-45 pointer-events-none" : ""}">
                          ${WEEKDAYS.map(
                            (d) => `
                            <label class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs cursor-pointer">
                              <input type="checkbox" name="day_${d}" ${customDaySet.has(d) ? "checked" : ""} class="accent-teal-700" /> ${d}
                            </label>
                          `
                          ).join("")}
                        </div>
                      </div>

                      <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <input type="checkbox" name="is_active" ${selectedMed.is_active !== false ? "checked" : ""} class="accent-teal-700" />
                        Schedule Active (inactive schedules stop generating reminders)
                      </label>

                      <button type="submit" class="w-full py-2.5 px-4 rounded-xl ps-btn-primary text-xs font-semibold cursor-pointer">
                        Save Medication Schedule
                      </button>
                    `
                        : ""
                    }
                  </form>
                `
            }
          </section>

          <!-- Right: Interactive Weekly Cadence Preview + Today's Grouped Schedule -->
          <div class="lg:col-span-6 space-y-5">
            <section class="ps-card p-5 space-y-3">
              <div class="flex items-center justify-between">
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Weekly Cadence Preview</h3>
                <span class="text-xs font-semibold text-teal-700 dark:text-teal-400">${escapeHtml(selectedMed?.repeat_days || "Daily")}</span>
              </div>
              <div class="grid grid-cols-7 gap-1.5">
                ${WEEKDAYS.map((day, idx) => {
                  const isActiveDay =
                    repeatModeInit === "daily"
                      ? true
                      : repeatModeInit === "alternate"
                      ? idx % 2 === 0
                      : customDaySet.has(day);
                  return `
                    <div class="rounded-xl border p-2 text-center ${
                      isActiveDay
                        ? "border-teal-300 bg-teal-50/75 dark:border-teal-800 dark:bg-teal-950/40"
                        : "border-slate-200 dark:border-slate-800 opacity-45"
                    }">
                      <div class="text-[11px] font-bold ${isActiveDay ? "text-teal-800 dark:text-teal-200" : "text-slate-500"}">${day}</div>
                      <div class="mt-1.5 flex justify-center gap-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                        ${isActiveDay ? `${activeSlots.size || 1}x` : "—"}
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
            </section>

            <section class="ps-card p-5 space-y-4">
              <div class="flex items-center gap-2">
                <span class="text-teal-700 dark:text-teal-400">${iconSvg("clock", "w-5 h-5")}</span>
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Today's Medication Schedule</h3>
              </div>

              ${["morning", "afternoon", "night"]
                .map((slot) => {
                  const items = grouped[slot] || [];
                  return `
                    <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                      <div class="flex items-center justify-between mb-2.5">
                        <h4 class="font-display text-sm font-bold capitalize text-slate-900 dark:text-white">${slot}</h4>
                        <span class="text-xs text-slate-500">${items.length} scheduled</span>
                      </div>
                      ${
                        items.length === 0
                          ? `<p class="text-xs text-slate-400">No medicines scheduled for ${slot}.</p>`
                          : `
                            <div class="space-y-2">
                              ${items
                                .map((item) => {
                                  const med = meds.find((m) => m.id === item.medication_id);
                                  return `
                                <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                                  <div>
                                    <div class="text-sm font-semibold text-slate-900 dark:text-white">
                                      ${escapeHtml(item.medication_name)} <span class="text-slate-500 font-normal">${escapeHtml(item.dosage)}</span>
                                    </div>
                                    <div class="text-xs text-slate-500 font-mono-tabular">${escapeHtml(formatTime12h(item.scheduled_time))}</div>
                                  </div>
                                  <div class="flex items-center gap-2">
                                    <a href="${escapeHtml(
                                      buildGoogleCalendarUrl(
                                        `PillSync: Take ${item.medication_name} (${item.dosage})`,
                                        item.scheduled_time,
                                        item.instructions || `${slot} medication reminder from PillSync.`,
                                        med?.repeat_days || "Daily"
                                      )
                                    )}" target="_blank" rel="noopener noreferrer"
                                      title="Add to Google Calendar"
                                      class="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40">
                                      ${iconSvg("calendar", "w-3.5 h-3.5")}
                                    </a>
                                    ${statusBadgeHtml(item.status)}
                                  </div>
                                </div>
                              `;
                                })
                                .join("")}
                            </div>
                          `
                      }
                    </div>
                  `;
                })
                .join("")}
            </section>
          </div>
        </div>
      </div>
    `;

    container.querySelector("#sched-med-select")?.addEventListener("change", (e) => {
      selectedMedId = Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value);
      draw();
    });

    container.querySelectorAll("[data-time-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-time-target");
        const val = btn.getAttribute("data-time-val");
        const input = /** @type {HTMLInputElement | null} */ (container.querySelector(`#time-${key}`));
        if (input && val) input.value = val;
      });
    });

    container.querySelectorAll("input[name='repeat_mode']").forEach((radio) => {
      radio.addEventListener("change", (e) => {
        const val = /** @type {HTMLInputElement} */ (e.currentTarget).value;
        const box = container.querySelector("#sched-weekdays");
        if (box) {
          box.classList.toggle("opacity-45", val !== "custom");
          box.classList.toggle("pointer-events-none", val !== "custom");
        }
      });
    });

    container.querySelector("#sched-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!selectedMed) return;
      const form = /** @type {HTMLFormElement} */ (e.currentTarget);
      const fd = new FormData(form);
      const chosenSlots = [];
      if (/** @type {HTMLInputElement | null} */ (form.querySelector("[name='slot_morning']"))?.checked) {
        chosenSlots.push("morning");
      }
      if (/** @type {HTMLInputElement | null} */ (form.querySelector("[name='slot_afternoon']"))?.checked) {
        chosenSlots.push("afternoon");
      }
      if (/** @type {HTMLInputElement | null} */ (form.querySelector("[name='slot_night']"))?.checked) {
        chosenSlots.push("night");
      }
      if (chosenSlots.length === 0) chosenSlots.push("morning");

      const repeatMode = String(fd.get("repeat_mode") || "daily");
      let repeatDays = "Daily";
      if (repeatMode === "alternate") {
        repeatDays = "Alternate Days";
      } else if (repeatMode === "custom") {
        const picked = WEEKDAYS.filter(
          (d) => /** @type {HTMLInputElement | null} */ (form.querySelector(`[name='day_${d}']`))?.checked
        );
        repeatDays = picked.length ? picked.join(",") : "Daily";
      }

      const isActive =
        /** @type {HTMLInputElement | null} */ (form.querySelector("[name='is_active']"))?.checked ?? true;

      try {
        const res = await api.updateMedication(selectedMed.id, {
          qty_per_dose: Number(fd.get("qty_per_dose") || 1),
          frequency_per_day: Math.max(Number(fd.get("frequency_per_day") || 1), chosenSlots.length),
          schedule_slots: chosenSlots,
          morning_time: String(fd.get("morning_time") || "08:00"),
          afternoon_time: String(fd.get("afternoon_time") || "13:30"),
          night_time: String(fd.get("night_time") || "21:00"),
          start_date: String(fd.get("start_date") || "") || null,
          end_date: String(fd.get("end_date") || "") || null,
          repeat_days: repeatDays,
          is_active: isActive,
        });
        const sync = res?.calendar_sync;
        if (sync?.status === "ok") {
          state.showToast(
            `Schedule saved & synced ${sync.synced} event(s) to Google Calendar`,
            "success"
          );
        } else if (sync?.status === "error") {
          state.showToast(
            `Schedule saved (Google Calendar sync error: ${sync.error})`,
            "info"
          );
        } else {
          state.showToast(
            `Schedule updated for ${selectedMed.name} (${repeatDays})`,
            "success"
          );
        }
        await state.onRefresh();
      } catch (err) {
        state.showToast(err?.message || "Failed to update schedule", "error");
      }
    });

    container.querySelector("#sched-sync-gcal")?.addEventListener("click", async () => {
      try {
        const res = await api.syncGoogleCalendar(selectedMed?.patient_id || null);
        state.showToast(
          `Synced ${res?.synced || 0} reminder(s) to Google Calendar!`,
          "success"
        );
      } catch (err) {
        state.showToast(
          err?.message || "Run python backend/google_calendar.py once to link Google Calendar.",
          "error"
        );
      }
    });
  }

  draw();
}
