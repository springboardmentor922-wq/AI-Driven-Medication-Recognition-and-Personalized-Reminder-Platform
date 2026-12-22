import {
  buildGoogleCalendarUrl,
  escapeHtml,
  findNextPendingDose,
  formatLiveClock,
  formatTime12h,
  formatTodayLabel,
  getDoseCountdownLabel,
  getGreetingByHour,
  iconSvg,
  lookupMedicineInfo,
  medicineFormIcon,
  renderDonutSvg,
  renderHeroRingSvg,
  renderProgressBarHtml,
  statusBadgeHtml,
} from "../utils.js";

/**
 * Patient Dashboard — modern slate-to-teal hero with live clock & animated progress ring,
 * interactive Morning/Afternoon/Night slot cards with batch "Mark All Taken",
 * 7-day adherence rhythm strip, expandable schedule rows, and slide-over Medicine Quick Inspector.
 * @param {HTMLElement} container
 * @param {{
 *   user: any,
 *   medications: any[],
 *   todayDoses: any[],
 *   analytics: any,
 *   onDoseAction: (doseId: number, action: string) => Promise<void>,
 *   onNavigate: (tab: string) => void,
 *   onRefillMed: (medId: number) => Promise<void>,
 * }} state
 * @returns {() => void}
 */
export function renderPatientDashboard(container, state) {
  let slotFilter = "all"; // 'all' | 'pending' | 'taken' | 'missed' | 'morning' | 'afternoon' | 'night'
  let expandedDoseId = null;
  let inspectedMedId = null;
  let selectedDayIdx = -1;
  let batchBusy = false;

  /** @type {number | null} */
  let timerId = null;

  function updateLiveReadouts() {
    const clockEl = container.querySelector("#pt-live-clock");
    if (clockEl) clockEl.textContent = formatLiveClock();
    const nextDose = findNextPendingDose(state.todayDoses);
    const cdEl = container.querySelector("#pt-next-countdown");
    if (cdEl && nextDose) {
      cdEl.textContent = `Next dose · ${getDoseCountdownLabel(nextDose.scheduled_time)}`;
    }
  }

  async function markSlotAllTaken(slotKey) {
    const pendingInSlot = (state.todayDoses || []).filter(
      (d) => d.slot === slotKey && (d.status === "pending" || d.status === "snoozed")
    );
    if (!pendingInSlot.length || batchBusy) return;
    batchBusy = true;
    draw();
    try {
      for (const d of pendingInSlot) {
        await state.onDoseAction(d.id, "taken");
      }
    } finally {
      batchBusy = false;
    }
  }

  function draw() {
    const { user, medications, todayDoses, analytics } = state;
    const activeMeds = medications.filter((m) => m.is_active !== false);
    const totalToday = todayDoses.length;
    const takenToday = todayDoses.filter((d) => d.status === "taken").length;
    const missedToday = todayDoses.filter((d) => d.status === "missed").length;
    const pendingToday = todayDoses.filter(
      (d) => d.status === "pending" || d.status === "snoozed"
    ).length;
    const dailyPct = totalToday > 0 ? Math.round((takenToday / totalToday) * 100) : 0;

    const adhRate = analytics?.adherence_rate ?? 0;
    const streakDays = analytics?.streak_days ?? 0;
    const trend7 = (analytics?.daily_trend || []).slice(-7);
    const nextDose = findNextPendingDose(todayDoses);
    const allDone = totalToday > 0 && pendingToday === 0 && missedToday === 0;

    const slotMeta = [
      { key: "morning", label: "Morning", icon: "sun", window: "5 AM – 12 PM" },
      { key: "afternoon", label: "Afternoon", icon: "clock", window: "12 PM – 6 PM" },
      { key: "night", label: "Night", icon: "moon", window: "6 PM – 11 PM" },
    ].map((s) => {
      const items = todayDoses.filter((d) => d.slot === s.key);
      const taken = items.filter((d) => d.status === "taken").length;
      const pending = items.filter((d) => d.status === "pending" || d.status === "snoozed").length;
      const pct = items.length > 0 ? Math.round((taken / items.length) * 100) : 0;
      return { ...s, items, taken, pending, pct };
    });

    const visibleDoses = todayDoses.filter((d) => {
      if (slotFilter === "pending") return d.status === "pending" || d.status === "snoozed";
      if (slotFilter === "taken") return d.status === "taken";
      if (slotFilter === "missed") return d.status === "missed";
      if (["morning", "afternoon", "night"].includes(slotFilter)) return d.slot === slotFilter;
      return true;
    });

    const medById = new Map(medications.map((m) => [m.id, m]));
    const inspectedMed = inspectedMedId ? medById.get(inspectedMedId) : null;
    const lowOrWatchMeds = [...activeMeds]
      .sort(
        (a, b) =>
          (a.refill_prediction?.days_remaining ?? 99) -
          (b.refill_prediction?.days_remaining ?? 99)
      )
      .slice(0, 4);
    const selectedDay = selectedDayIdx >= 0 && selectedDayIdx < trend7.length ? trend7[selectedDayIdx] : null;

    container.innerHTML = `
      <div class="space-y-6 ps-view-enter">
        <!-- Elevated Slate-to-Teal Hero Card -->
        <section class="ps-hero p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div class="space-y-3 min-w-0 max-w-2xl">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-teal-200/90">
              <span>${escapeHtml(formatTodayLabel())}</span>
              <span aria-hidden="true">·</span>
              <span id="pt-live-clock" class="font-mono-tabular">${escapeHtml(formatLiveClock())}</span>
              <span aria-hidden="true">·</span>
              <span class="tabular-nums">${streakDays} day streak</span>
            </div>

            <div>
              <h1 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                ${escapeHtml(getGreetingByHour())}, ${escapeHtml(user?.name || "Patient")}
              </h1>
              <p id="pt-next-countdown" class="mt-1.5 text-sm text-slate-300">
                ${
                  nextDose
                    ? `Next dose · ${escapeHtml(getDoseCountdownLabel(nextDose.scheduled_time))} — ${escapeHtml(nextDose.medication_name)} ${escapeHtml(nextDose.dosage)} at ${escapeHtml(formatTime12h(nextDose.scheduled_time))}`
                    : allDone
                    ? "All scheduled doses for today are complete. Great consistency!"
                    : "Review your daily medicines, pillbox schedule, and reminders."
                }
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2.5 pt-1">
              ${
                nextDose
                  ? `
                <button type="button" data-dose-id="${nextDose.id}" data-dose-action="taken"
                  class="px-4 py-2.5 rounded-xl ps-hero-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  ${iconSvg("check", "w-4 h-4")} Take ${escapeHtml(nextDose.medication_name)} Now
                </button>
              `
                  : `
                <button type="button" data-nav="pillbox"
                  class="px-4 py-2.5 rounded-xl ps-hero-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  ${iconSvg("clock", "w-4 h-4")} Open Daily Pillbox
                </button>
              `
              }
              <button type="button" data-nav="ocr"
                class="px-3.5 py-2.5 rounded-xl ps-hero-btn-ghost text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                ${iconSvg("upload", "w-4 h-4")} Scan Prescription
              </button>
              <button type="button" data-nav="alerts"
                class="px-3.5 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                ${iconSvg("alert", "w-4 h-4")} Emergency Alert
              </button>
            </div>
          </div>

          <div class="flex items-center gap-5 shrink-0">
            ${renderHeroRingSvg(dailyPct, `${takenToday}/${totalToday} done`, 116)}
            <div class="grid grid-cols-1 gap-2 text-xs min-w-[116px]">
              <button type="button" data-filter-slot="pending" class="text-left hover:opacity-80 cursor-pointer">
                <div class="text-slate-400">Pending</div>
                <div class="font-display text-lg font-bold text-white tabular-nums">${pendingToday}</div>
              </button>
              <button type="button" data-filter-slot="missed" class="text-left hover:opacity-80 cursor-pointer">
                <div class="text-slate-400">Missed</div>
                <div class="font-display text-lg font-bold ${missedToday > 0 ? "text-rose-300" : "text-white"} tabular-nums">${missedToday}</div>
              </button>
            </div>
          </div>
        </section>

        <!-- Interactive Time-of-Day Slot Cards -->
        <section class="grid grid-cols-1 md:grid-cols-3 gap-4">
          ${slotMeta
            .map((s) => {
              const active = slotFilter === s.key;
              const slotDone = s.items.length > 0 && s.pending === 0;
              return `
                <article class="ps-card ps-card-interactive p-4 flex flex-col justify-between gap-3.5 ${
                  active ? "ring-2 ring-teal-600 dark:ring-teal-400 border-transparent" : ""
                }">
                  <button type="button" data-pt-slot="${s.key}" class="w-full text-left flex items-start justify-between gap-3 cursor-pointer">
                    <div class="flex items-center gap-3 min-w-0">
                      <span class="h-10 w-10 rounded-xl ${
                        slotDone
                          ? "bg-teal-600 text-white"
                          : "bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300"
                      } flex items-center justify-center shrink-0">
                        ${iconSvg(slotDone ? "check" : s.icon, "w-5 h-5")}
                      </span>
                      <div class="min-w-0">
                        <div class="font-display text-sm font-bold text-slate-900 dark:text-white">${s.label}</div>
                        <div class="text-[11px] text-slate-500 dark:text-slate-400">${s.window}</div>
                      </div>
                    </div>
                    <div class="text-right shrink-0">
                      <div class="font-display text-base font-bold text-slate-900 dark:text-white tabular-nums">${s.taken}/${s.items.length}</div>
                      <div class="text-[11px] ${slotDone ? "text-teal-700 dark:text-teal-400 font-semibold" : "text-slate-500"}">
                        ${s.items.length === 0 ? "Empty" : slotDone ? "Done" : `${s.pending} left`}
                      </div>
                    </div>
                  </button>

                  ${renderProgressBarHtml(s.pct)}

                  <div class="flex items-center justify-between gap-2 text-xs">
                    <button type="button" data-pt-slot="${s.key}" class="font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer">
                      ${active ? "Showing slot" : "View doses"}
                    </button>
                    ${
                      s.pending > 0
                        ? `<button type="button" data-batch-slot="${s.key}" ${batchBusy ? "disabled" : ""}
                            class="px-2.5 py-1 rounded-lg ps-btn-primary text-[11px] font-semibold cursor-pointer disabled:opacity-60">
                            Mark all taken
                          </button>`
                        : s.items.length > 0
                        ? `<span class="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Complete</span>`
                        : `<button type="button" data-nav="schedule" class="text-[11px] font-semibold ps-accent-text hover:underline cursor-pointer">Add slot</button>`
                    }
                  </div>
                </article>
              `;
            })
            .join("")}
        </section>

        <!-- Main Workspace: Expandable Daily Schedule + 7-Day Rhythm & Adherence -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section class="lg:col-span-7 ps-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Today's Dose Checklist</h3>
                <p class="text-xs text-slate-500">Click any medicine row to inspect instructions, stock, or calendar sync.</p>
              </div>
              <button type="button" data-nav="schedule" class="text-xs font-semibold ps-accent-text hover:underline cursor-pointer whitespace-nowrap">
                Edit Schedule
              </button>
            </div>

            <div class="ps-tab-bar max-w-full overflow-x-auto">
              ${[
                { id: "all", label: `All (${totalToday})` },
                { id: "pending", label: `Pending (${pendingToday})` },
                { id: "taken", label: `Taken (${takenToday})` },
                { id: "missed", label: `Missed (${missedToday})` },
                { id: "morning", label: "Morning" },
                { id: "afternoon", label: "Afternoon" },
                { id: "night", label: "Night" },
              ]
                .map(
                  (t) =>
                    `<button type="button" data-pt-slot="${t.id}" class="ps-tab whitespace-nowrap ${
                      slotFilter === t.id ? "ps-tab-active" : ""
                    }">${escapeHtml(t.label)}</button>`
                )
                .join("")}
            </div>

            ${
              allDone && slotFilter === "all"
                ? `
              <div class="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-2 text-teal-800 dark:text-teal-200 font-semibold">
                  ${iconSvg("checkCircle", "w-4 h-4 text-teal-600 dark:text-teal-400")}
                  All ${totalToday} doses completed today. Your ${streakDays}-day streak is intact!
                </div>
                <button type="button" data-nav="history" class="font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer">View History</button>
              </div>
            `
                : ""
            }

            ${
              visibleDoses.length === 0
                ? `
                  <div class="py-12 text-center">
                    <p class="text-sm text-slate-500 dark:text-slate-400 mb-3">
                      ${todayDoses.length === 0 ? "No scheduled doses for today yet." : "No doses match this filter."}
                    </p>
                    <button type="button" data-pt-slot="all" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      Show All Doses
                    </button>
                  </div>
                `
                : `
                  <div class="divide-y divide-slate-100 dark:divide-slate-800">
                    ${visibleDoses
                      .map((dose) => {
                        const expanded = expandedDoseId === dose.id;
                        const med = medById.get(dose.medication_id);
                        const gcalUrl = buildGoogleCalendarUrl(
                          `PillSync: Take ${dose.medication_name} (${dose.dosage})`,
                          dose.scheduled_time,
                          dose.instructions || med?.instructions || ""
                        );
                        return `
                        <div class="py-3 transition">
                          <div class="flex flex-wrap items-center justify-between gap-3">
                            <button type="button" data-expand-dose="${dose.id}"
                              class="flex-1 min-w-[180px] text-left flex items-center gap-3 cursor-pointer group">
                              <span class="h-9 w-9 rounded-xl shrink-0 flex items-center justify-center transition ${
                                dose.status === "taken"
                                  ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400"
                                  : dose.status === "missed"
                                  ? "bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-400"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-teal-50 group-hover:text-teal-700 dark:group-hover:bg-teal-950 dark:group-hover:text-teal-300"
                              }">
                                ${
                                  dose.status === "taken"
                                    ? iconSvg("check", "w-4 h-4")
                                    : dose.status === "missed"
                                    ? iconSvg("xCircle", "w-4 h-4")
                                    : medicineFormIcon(med?.medicine_type || "Tablet", "w-4 h-4")
                                }
                              </span>
                              <div class="min-w-0">
                                <div class="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 truncate ${
                                  dose.status === "taken" ? "line-through opacity-75" : ""
                                }">
                                  ${escapeHtml(dose.medication_name)} <span class="font-normal text-slate-500">${escapeHtml(dose.dosage)}</span>
                                </div>
                                <div class="text-xs text-slate-500 tabular-nums">
                                  ${escapeHtml(formatTime12h(dose.scheduled_time))} · <span class="capitalize">${escapeHtml(dose.slot)}</span> · ${escapeHtml(dose.condition_category || "General")}
                                </div>
                              </div>
                            </button>

                            <div class="flex items-center gap-2 shrink-0">
                              ${statusBadgeHtml(dose.status)}
                              ${
                                dose.status === "pending" || dose.status === "snoozed"
                                  ? `
                                <button type="button" data-dose-id="${dose.id}" data-dose-action="taken"
                                  class="px-3 py-1.5 rounded-lg ps-btn-primary text-xs font-semibold cursor-pointer">
                                  Taken
                                </button>
                                <button type="button" data-dose-id="${dose.id}" data-dose-action="snoozed"
                                  class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer">
                                  Snooze
                                </button>
                              `
                                  : `
                                <button type="button" data-dose-id="${dose.id}" data-dose-action="pending"
                                  class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer">
                                  Undo
                                </button>
                              `
                              }
                            </div>
                          </div>

                          ${
                            expanded
                              ? `
                            <div class="mt-3 ml-12 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-2.5 ps-view-enter">
                              <p>${escapeHtml(dose.instructions || med?.instructions || "Take as prescribed by your doctor.")}</p>
                              <div class="flex flex-wrap items-center gap-4">
                                ${
                                  med
                                    ? `<button type="button" data-inspect-med="${med.id}" class="tabular-nums font-semibold text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer">Stock: ${med.remaining_stock} ${escapeHtml(med.unit)} (Details)</button>`
                                    : ""
                                }
                                <a href="${escapeHtml(gcalUrl)}" target="_blank" rel="noopener noreferrer"
                                  class="font-semibold ps-accent-text hover:underline inline-flex items-center gap-1">
                                  ${iconSvg("calendar", "w-3.5 h-3.5")} Google Calendar
                                </a>
                                ${
                                  dose.status === "pending" || dose.status === "snoozed"
                                    ? `<button type="button" data-dose-id="${dose.id}" data-dose-action="missed" class="font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer">Mark Missed</button>`
                                    : ""
                                }
                                ${
                                  med
                                    ? `<button type="button" data-refill-id="${med.id}" class="font-semibold text-slate-700 dark:text-slate-200 hover:underline cursor-pointer">+30 Refill</button>`
                                    : ""
                                }
                              </div>
                            </div>
                          `
                              : ""
                          }
                        </div>
                      `;
                      })
                      .join("")}
                  </div>
                `
            }
          </section>

          <div class="lg:col-span-5 space-y-5">
            <!-- Adherence Ring Card -->
            <section class="ps-card p-5 space-y-4">
              <div class="flex items-center justify-between">
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">14-Day Adherence</h3>
                <button type="button" data-nav="analytics" class="text-xs font-semibold ps-accent-text hover:underline cursor-pointer">
                  Full Report
                </button>
              </div>
              <div class="flex flex-col sm:flex-row items-center gap-5">
                ${renderDonutSvg(adhRate, 136, null, "14d avg")}
                <div class="flex-1 w-full divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  <button type="button" data-nav="history" class="w-full py-2 flex items-center justify-between hover:opacity-80 cursor-pointer">
                    <span class="text-slate-500">Taken</span>
                    <span class="font-display text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">${analytics?.taken_count ?? takenToday}</span>
                  </button>
                  <button type="button" data-nav="history" class="w-full py-2 flex items-center justify-between hover:opacity-80 cursor-pointer">
                    <span class="text-slate-500">Missed</span>
                    <span class="font-display text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums">${analytics?.missed_count ?? missedToday}</span>
                  </button>
                  <button type="button" data-nav="analytics" class="w-full py-2 flex items-center justify-between hover:opacity-80 cursor-pointer">
                    <span class="text-slate-500">Current streak</span>
                    <span class="font-display text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">${streakDays} days</span>
                  </button>
                </div>
              </div>

              ${
                trend7.length > 0
                  ? `
                <div class="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold text-slate-700 dark:text-slate-200">Last 7 Days</span>
                    <span class="text-slate-400">Tap a day</span>
                  </div>
                  <div class="grid grid-cols-7 gap-1.5">
                    ${trend7
                      .map((d, idx) => {
                        const pct = Math.round(d.adherence_pct || 0);
                        const selected = selectedDayIdx === idx;
                        const tone =
                          pct >= 80
                            ? "bg-teal-600 text-white"
                            : pct >= 50
                            ? "bg-slate-400 dark:bg-slate-600 text-white"
                            : pct > 0
                            ? "bg-rose-500 text-white"
                            : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400";
                        return `
                          <button type="button" data-rhythm-idx="${idx}"
                            class="rounded-xl py-2 px-1 text-center transition cursor-pointer ${tone} ${
                              selected ? "ring-2 ring-offset-2 ring-teal-600 dark:ring-offset-slate-900" : "hover:opacity-90"
                            }">
                            <div class="text-[10px] opacity-90">${escapeHtml(String(d.label || "").slice(-2))}</div>
                            <div class="text-[11px] font-bold tabular-nums">${pct}%</div>
                          </button>
                        `;
                      })
                      .join("")}
                  </div>
                  ${
                    selectedDay
                      ? `<div class="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 flex items-center justify-between text-xs ps-view-enter">
                          <span><strong>${escapeHtml(selectedDay.label)}:</strong> ${selectedDay.taken} taken · ${selectedDay.missed} missed</span>
                          <button type="button" data-nav="history" class="font-semibold ps-accent-text hover:underline cursor-pointer">History</button>
                        </div>`
                      : ""
                  }
                </div>
              `
                  : ""
              }
            </section>

            <!-- Stock & Refill Watch (click opens slide-over drawer) -->
            <section class="ps-card p-5 space-y-3">
              <div class="flex items-center justify-between">
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Refill &amp; Expiry Watch</h3>
                <button type="button" data-nav="medicines" class="text-xs font-semibold ps-accent-text hover:underline cursor-pointer">All Meds</button>
              </div>
              ${
                lowOrWatchMeds.length === 0
                  ? `<p class="text-xs text-slate-500 py-4">Add medicines to track supply countdowns.</p>`
                  : `
                    <div class="space-y-3">
                      ${lowOrWatchMeds
                        .map((med) => {
                          const pred = med.refill_prediction || {};
                          const days = pred.days_remaining ?? 0;
                          const isLow = pred.urgency === "critical" || pred.urgency === "warning";
                          const init = Math.max(Number(med.initial_quantity || 30), Number(med.remaining_stock || 0), 1);
                          const pct = Math.min(100, Math.round((Number(med.remaining_stock || 0) / init) * 100));
                          return `
                            <button type="button" data-inspect-med="${med.id}"
                              class="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-teal-400 transition cursor-pointer space-y-2">
                              <div class="flex items-center justify-between gap-2">
                                <span class="text-xs font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(med.name)} <span class="font-normal text-slate-500">${escapeHtml(med.dosage)}</span></span>
                                <span class="text-xs font-bold tabular-nums shrink-0 ${isLow ? "text-rose-600 dark:text-rose-400" : "text-teal-700 dark:text-teal-400"}">${days}d left</span>
                              </div>
                              ${renderProgressBarHtml(pct, isLow ? "#DC2626" : "#0F766E")}
                            </button>
                          `;
                        })
                        .join("")}
                    </div>
                  `
              }
            </section>
          </div>
        </div>
      </div>

      <!-- Slide-Over Medicine Quick Inspector Drawer -->
      ${
        inspectedMed
          ? `
        <div id="pt-med-drawer-backdrop" class="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex justify-end ps-backdrop-fade">
          <aside class="ps-drawer-panel w-full max-w-sm bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between overflow-y-auto">
            <div class="space-y-5">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="text-xs font-medium text-teal-700 dark:text-teal-400">${escapeHtml(inspectedMed.condition_category || "Medication")}</div>
                  <h3 class="font-display text-xl font-bold text-slate-900 dark:text-white mt-0.5">${escapeHtml(inspectedMed.name)}</h3>
                  <p class="text-xs text-slate-500">${escapeHtml(inspectedMed.medicine_type || "Tablet")} · ${escapeHtml(inspectedMed.dosage)}</p>
                </div>
                <button type="button" id="pt-drawer-close" class="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">Close</button>
              </div>

              <div class="grid grid-cols-2 gap-3 text-xs">
                <div class="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
                  <div class="text-slate-500">Stock Left</div>
                  <div class="font-display text-lg font-bold tabular-nums mt-0.5">${inspectedMed.remaining_stock} ${escapeHtml(inspectedMed.unit)}</div>
                </div>
                <div class="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
                  <div class="text-slate-500">Estimated Runway</div>
                  <div class="font-display text-lg font-bold tabular-nums mt-0.5">${inspectedMed.refill_prediction?.days_remaining ?? 0} days</div>
                </div>
              </div>

              <div class="space-y-2 text-xs">
                <div class="font-semibold text-slate-900 dark:text-white">Instructions</div>
                <p class="text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(inspectedMed.instructions || "Take as directed by your physician.")}</p>
              </div>

              <div class="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div class="py-2.5 flex justify-between">
                  <span class="text-slate-500">Schedule</span>
                  <span class="font-semibold capitalize">${escapeHtml((inspectedMed.schedule_slots || []).join(", ") || "Daily")}</span>
                </div>
                <div class="py-2.5 flex justify-between">
                  <span class="text-slate-500">Depletion Estimate</span>
                  <span class="font-mono-tabular font-semibold">${escapeHtml(inspectedMed.refill_prediction?.estimated_depletion_date || "—")}</span>
                </div>
                <div class="py-2.5 flex justify-between">
                  <span class="text-slate-500">Prescription Expiry</span>
                  <span class="font-mono-tabular font-semibold">${escapeHtml(inspectedMed.prescription_expiry || "Not set")}</span>
                </div>
              </div>

              ${(() => {
                const info = lookupMedicineInfo(inspectedMed.name);
                return `
                  <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-2 text-xs">
                    <div class="font-semibold text-slate-900 dark:text-white">Clinical Reference</div>
                    <p class="text-slate-600 dark:text-slate-300 leading-relaxed"><strong>Uses:</strong> ${escapeHtml(info.uses)}</p>
                    <p class="text-slate-600 dark:text-slate-300 leading-relaxed"><strong>Active ingredient:</strong> ${escapeHtml(info.ingredients)}</p>
                    <div class="flex flex-wrap gap-3 pt-1">
                      ${info.links
                        .slice(0, 2)
                        .map(
                          (l) => `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer"
                            class="font-semibold ps-accent-text hover:underline inline-flex items-center gap-1">${escapeHtml(l.label)} ${iconSvg("external", "w-3 h-3")}</a>`
                        )
                        .join("")}
                    </div>
                  </div>
                `;
              })()}
            </div>

            <div class="flex flex-col gap-2 pt-5 border-t border-slate-100 dark:border-slate-800">
              <button type="button" data-refill-id="${inspectedMed.id}"
                class="w-full py-2.5 rounded-xl ps-btn-primary text-xs font-bold cursor-pointer">
                Log +30 Refill
              </button>
              <button type="button" data-nav="schedule"
                class="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                Edit Schedule &amp; Calendar
              </button>
            </div>
          </aside>
        </div>
      `
          : ""
      }
    `;

    container.querySelectorAll("[data-pt-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        slotFilter = btn.getAttribute("data-pt-slot") || "all";
        draw();
      });
    });
    container.querySelectorAll("[data-filter-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        slotFilter = btn.getAttribute("data-filter-slot") || "all";
        draw();
      });
    });
    container.querySelectorAll("[data-batch-slot]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.getAttribute("data-batch-slot");
        if (key) await markSlotAllTaken(key);
      });
    });
    container.querySelectorAll("[data-expand-dose]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-expand-dose"));
        expandedDoseId = expandedDoseId === id ? null : id;
        draw();
      });
    });
    container.querySelectorAll("[data-rhythm-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-rhythm-idx"));
        selectedDayIdx = selectedDayIdx === idx ? -1 : idx;
        draw();
      });
    });
    container.querySelectorAll("[data-inspect-med]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-inspect-med"));
        inspectedMedId = id || null;
        draw();
      });
    });
    container.querySelector("#pt-drawer-close")?.addEventListener("click", () => {
      inspectedMedId = null;
      draw();
    });
    container.querySelector("#pt-med-drawer-backdrop")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) {
        inspectedMedId = null;
        draw();
      }
    });
    container.querySelectorAll("[data-dose-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-dose-id"));
        const action = btn.getAttribute("data-dose-action");
        if (id && action) await state.onDoseAction(id, action);
      });
    });
    container.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-nav");
        if (tab) state.onNavigate(tab);
      });
    });
    container.querySelectorAll("[data-refill-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-refill-id"));
        if (id) {
          inspectedMedId = null;
          await state.onRefillMed(id);
        }
      });
    });
  }

  draw();
  timerId = window.setInterval(updateLiveReadouts, 30000);
  return () => {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };
}
