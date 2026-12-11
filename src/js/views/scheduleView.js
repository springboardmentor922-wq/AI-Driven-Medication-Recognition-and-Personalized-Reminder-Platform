import { api } from "../api.js";
import { escapeHtml, formatTime12h, iconSvg, statusBadgeHtml } from "../utils.js";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * Milestone 2 Step 2: Dosage Scheduling Module + Grouped Today's Medication Schedule.
 * @param {HTMLElement} container
 * @param {{
 *   medications: any[],
 *   todayDoses: any[],
 *   onRefresh: () => Promise<void>,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderScheduleView(container, state) {
  const meds = state.medications || [];
  let selectedMedId = meds[0]?.id || null;

  function draw() {
    const selectedMed = meds.find((m) => m.id === selectedMedId) || meds[0] || null;
    const doses = state.todayDoses || [];
    const grouped = {
      morning: doses.filter((d) => d.slot === "morning"),
      afternoon: doses.filter((d) => d.slot === "afternoon"),
      night: doses.filter((d) => d.slot === "night"),
    };

    const repeatStr = selectedMed?.repeat_days || "Daily";
    const isCustomDays = repeatStr !== "Daily";
    const customDaySet = new Set(
      isCustomDays ? repeatStr.split(",").map((s) => s.trim()) : WEEKDAYS
    );
    const activeSlots = new Set(selectedMed?.schedule_slots || ["morning"]);

    container.innerHTML = `
      <div class="space-y-6">
        <div>
          <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Medication Schedule</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Configure exact dose timings, frequency, active dates, and repeat days for your saved medicines.
          </p>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <!-- Configure Dosage Schedule Form -->
          <section class="lg:col-span-6 ps-card p-5">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">Configure Dosage Schedule</h3>

            ${
              meds.length === 0
                ? `<p class="text-sm text-slate-500 py-4">Add a medicine under "My Medicines" first to configure its schedule.</p>`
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
                      <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-600 dark:text-slate-300">
                        <span class="font-semibold text-slate-900 dark:text-white">${escapeHtml(selectedMed.name)}</span>
                        · ${escapeHtml(selectedMed.medicine_type || "Tablet")} · ${escapeHtml(selectedMed.condition_category)}
                        · Stock: ${selectedMed.remaining_stock} ${escapeHtml(selectedMed.unit)}
                      </div>

                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Dosage Per Dose (${escapeHtml(selectedMed.unit)})</label>
                          <input name="qty_per_dose" type="number" min="0.25" step="0.25" value="${escapeHtml(selectedMed.qty_per_dose ?? 1)}" class="ps-input" />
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
                          <div class="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                            <label class="flex items-center gap-1.5 text-xs font-semibold mb-1.5">
                              <input type="checkbox" name="slot_morning" ${activeSlots.has("morning") ? "checked" : ""} /> Morning
                            </label>
                            <input type="time" name="morning_time" value="${escapeHtml(selectedMed.morning_time || "08:00")}" class="ps-input !py-1.5 text-xs" />
                          </div>
                          <div class="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                            <label class="flex items-center gap-1.5 text-xs font-semibold mb-1.5">
                              <input type="checkbox" name="slot_afternoon" ${activeSlots.has("afternoon") ? "checked" : ""} /> Afternoon
                            </label>
                            <input type="time" name="afternoon_time" value="${escapeHtml(selectedMed.afternoon_time || "13:30")}" class="ps-input !py-1.5 text-xs" />
                          </div>
                          <div class="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                            <label class="flex items-center gap-1.5 text-xs font-semibold mb-1.5">
                              <input type="checkbox" name="slot_night" ${activeSlots.has("night") ? "checked" : ""} /> Night
                            </label>
                            <input type="time" name="night_time" value="${escapeHtml(selectedMed.night_time || "21:00")}" class="ps-input !py-1.5 text-xs" />
                          </div>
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
                        <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Repeat</label>
                        <div class="flex flex-wrap gap-3 mb-2 text-xs">
                          <label class="inline-flex items-center gap-1.5 font-medium">
                            <input type="radio" name="repeat_mode" value="daily" ${!isCustomDays ? "checked" : ""} /> Daily
                          </label>
                          <label class="inline-flex items-center gap-1.5 font-medium">
                            <input type="radio" name="repeat_mode" value="custom" ${isCustomDays ? "checked" : ""} /> Selected Days
                          </label>
                        </div>
                        <div id="sched-weekdays" class="flex flex-wrap gap-1.5 ${!isCustomDays ? "opacity-50" : ""}">
                          ${WEEKDAYS.map(
                            (d) => `
                            <label class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs cursor-pointer">
                              <input type="checkbox" name="day_${d}" ${customDaySet.has(d) ? "checked" : ""} /> ${d}
                            </label>
                          `
                          ).join("")}
                        </div>
                      </div>

                      <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <input type="checkbox" name="is_active" ${selectedMed.is_active !== false ? "checked" : ""} />
                        Schedule Active (inactive schedules stop generating reminders)
                      </label>

                      <button type="submit" class="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer">
                        Save Medication Schedule
                      </button>
                    `
                        : ""
                    }
                  </form>
                `
            }
          </section>

          <!-- Today's Grouped Schedule View (Morning / Afternoon / Night) -->
          <section class="lg:col-span-6 ps-card p-5 space-y-4">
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
                              .map(
                                (item) => `
                              <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                                <div>
                                  <div class="text-sm font-semibold text-slate-900 dark:text-white">
                                    ${escapeHtml(item.medication_name)} <span class="text-slate-500 font-normal">${escapeHtml(item.dosage)}</span>
                                  </div>
                                  <div class="text-xs text-slate-500 font-mono-tabular">${escapeHtml(formatTime12h(item.scheduled_time))}</div>
                                </div>
                                ${statusBadgeHtml(item.status)}
                              </div>
                            `
                              )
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
    `;

    container.querySelector("#sched-med-select")?.addEventListener("change", (e) => {
      selectedMedId = Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value);
      draw();
    });

    container.querySelectorAll("input[name='repeat_mode']").forEach((radio) => {
      radio.addEventListener("change", (e) => {
        const val = /** @type {HTMLInputElement} */ (e.currentTarget).value;
        const box = container.querySelector("#sched-weekdays");
        if (box) box.classList.toggle("opacity-50", val === "daily");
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
      if (repeatMode === "custom") {
        const picked = WEEKDAYS.filter(
          (d) => /** @type {HTMLInputElement | null} */ (form.querySelector(`[name='day_${d}']`))?.checked
        );
        repeatDays = picked.length ? picked.join(",") : "Daily";
      }

      const isActive =
        /** @type {HTMLInputElement | null} */ (form.querySelector("[name='is_active']"))?.checked ?? true;

      try {
        await api.updateMedication(selectedMed.id, {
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
        state.showToast(`Schedule updated for ${selectedMed.name}`, "success");
        await state.onRefresh();
      } catch (err) {
        state.showToast(err?.message || "Failed to update schedule", "error");
      }
    });
  }

  draw();
}
