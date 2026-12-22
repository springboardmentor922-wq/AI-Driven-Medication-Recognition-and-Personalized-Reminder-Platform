import { api } from "../api.js";
import { escapeHtml, formatDateTime, iconSvg } from "../utils.js";

function alertTypeBadge(alertType) {
  const t = String(alertType || "reminder").toLowerCase();
  if (t === "emergency") {
    return `<span class="text-[11px] font-bold uppercase tracking-wide text-rose-700 dark:text-rose-400">Emergency</span>`;
  }
  if (t === "missed_dose") {
    return `<span class="text-[11px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">Missed Dose</span>`;
  }
  if (t === "expiry") {
    return `<span class="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">Rx Expiry</span>`;
  }
  if (t === "refill") {
    return `<span class="text-[11px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">Refill</span>`;
  }
  if (t === "caregiver_ping") {
    return `<span class="text-[11px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">Caregiver</span>`;
  }
  return `<span class="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Reminder</span>`;
}

/**
 * Alerts & Reminders View with STRICT 3-role RBAC separation:
 * - Patient: Personal reminders/refill/expiry inbox + Emergency Caregiver Alert trigger (to notify caregiver).
 * - Caregiver / Doctor: Assigned-patient alert feed + Send Reminder to Patient + Escalation Settings.
 * - Admin: Read-only Alert Oversight feed with filter/search (no Emergency Caregiver Alert, no patient ping).
 * @param {HTMLElement} container
 * @param {{
 *   user: any,
 *   patients: any[],
 *   activePatientId: number | null,
 *   notifications: any[],
 *   settings: any,
 *   onRefresh: () => Promise<void>,
 *   onCheckDueReminders: () => Promise<any>,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderAlertsView(container, state) {
  let typeFilter = "all";
  let searchQ = "";

  const role = String(state.user?.role || "patient").toLowerCase();
  const isPatient = role === "patient";
  const isCaregiver = role === "caregiver";
  const isAdmin = role === "admin";

  function draw() {
    const notifs = state.notifications || [];
    const patients = state.patients || [];
    const cfg = state.settings || {};

    const q = searchQ.trim().toLowerCase();
    const visibleNotifs = notifs.filter((n) => {
      if (typeFilter !== "all" && String(n.alert_type || "reminder").toLowerCase() !== typeFilter) {
        return false;
      }
      if (q) {
        const hay = `${n.title || ""} ${n.message || ""} ${n.patient_name || ""} ${n.channel || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const unreadCount = notifs.filter((n) => !n.is_read).length;
    const emergencyCount = notifs.filter((n) => String(n.alert_type || "").toLowerCase() === "emergency").length;
    const missedCount = notifs.filter((n) => String(n.alert_type || "").toLowerCase() === "missed_dose").length;

    const heading = isAdmin
      ? "Alert Oversight"
      : isCaregiver
      ? "Alerts & Caregiver Escalation"
      : "My Reminders & Alerts";

    const subtitle = isAdmin
      ? "Monitor system-wide medication, missed-dose, refill, expiry, and emergency alert records."
      : isCaregiver
      ? "Review alerts for assigned patients, dispatch reminders, and manage your escalation preferences."
      : "View your medication reminders, refill & expiry notices, and send an emergency alert to your caregiver if needed.";

    container.innerHTML = `
      <div class="space-y-6 ps-view-enter">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">${escapeHtml(heading)}</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">${escapeHtml(subtitle)}</p>
          </div>
          ${
            !isAdmin
              ? `
            <button type="button" id="alerts-check-due"
              class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              ${iconSvg("bell", "w-4 h-4")} Check Due &amp; Expiry Alerts
            </button>
          `
              : `
            <div class="flex items-center gap-4 text-xs tabular-nums">
              <span class="text-slate-500">Unread: <strong class="text-slate-900 dark:text-white">${unreadCount}</strong></span>
              <span class="text-slate-500">Missed: <strong class="${missedCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}">${missedCount}</strong></span>
              <span class="text-slate-500">Emergency: <strong class="${emergencyCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}">${emergencyCount}</strong></span>
            </div>
          `
          }
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <!-- Notification Feed -->
          <section class="${isAdmin ? "lg:col-span-12" : "lg:col-span-7"} ps-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2">
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">
                  ${isAdmin ? "System Alert Log" : "Notification Inbox"}
                </h3>
                <span class="text-xs text-slate-500 tabular-nums">· ${unreadCount} unread</span>
              </div>

              <div class="relative w-full sm:w-56">
                <span class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">${iconSvg("search", "w-3.5 h-3.5")}</span>
                <input id="alerts-search" type="search" value="${escapeHtml(searchQ)}"
                  placeholder="Search alerts..." class="ps-input !py-1.5 !pl-8 text-xs" />
              </div>
            </div>

            <div class="ps-tab-bar max-w-full overflow-x-auto">
              ${[
                { id: "all", label: "All" },
                { id: "emergency", label: "Emergency" },
                { id: "missed_dose", label: "Missed Dose" },
                { id: "refill", label: "Refill" },
                { id: "expiry", label: "Rx Expiry" },
                { id: "caregiver_ping", label: "Caregiver" },
              ]
                .map(
                  (t) =>
                    `<button type="button" data-alert-type="${t.id}" class="ps-tab ${
                      typeFilter === t.id ? "ps-tab-active" : ""
                    }">${t.label}</button>`
                )
                .join("")}
            </div>

            ${
              visibleNotifs.length === 0
                ? `<p class="text-sm text-slate-500 py-10 text-center">No notifications match this filter.</p>`
                : `
                  <div class="divide-y divide-slate-100 dark:divide-slate-800 max-h-[560px] overflow-y-auto pr-1">
                    ${visibleNotifs
                      .map((n) => {
                        const isEmergency = String(n.alert_type || "").toLowerCase() === "emergency";
                        return `
                      <div class="py-3.5 px-2 rounded-lg flex flex-wrap items-start justify-between gap-3 ${
                        isEmergency
                          ? "bg-rose-50/70 dark:bg-rose-950/30"
                          : !n.is_read
                          ? "bg-teal-50/40 dark:bg-teal-950/20"
                          : ""
                      }">
                        <div class="min-w-0 flex-1 space-y-1">
                          <div class="flex flex-wrap items-center gap-2 text-xs">
                            ${alertTypeBadge(n.alert_type)}
                            <span aria-hidden="true" class="text-slate-300">·</span>
                            <span class="font-semibold text-sm text-slate-900 dark:text-white">${escapeHtml(n.title)}</span>
                            <span class="text-[11px] uppercase tracking-wide text-slate-400">${escapeHtml(n.channel)}</span>
                          </div>
                          <p class="text-xs text-slate-600 dark:text-slate-300">${escapeHtml(n.message)}</p>
                          <div class="text-[11px] text-slate-400">
                            ${escapeHtml(n.patient_name)} · ${escapeHtml(formatDateTime(n.created_at))}
                          </div>
                        </div>
                        ${
                          !n.is_read
                            ? `<button type="button" data-mark-read="${n.id}"
                                class="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:border-teal-400 cursor-pointer shrink-0">
                                Acknowledge
                              </button>`
                            : `<span class="text-[11px] font-medium text-slate-400 shrink-0">Reviewed</span>`
                        }
                      </div>
                    `;
                      })
                      .join("")}
                  </div>
                `
            }
          </section>

          <!-- Patient ONLY: Emergency Caregiver Alert trigger -->
          ${
            isPatient
              ? `
            <div class="lg:col-span-5">
              <section class="ps-card border-rose-200 dark:border-rose-900 p-5 space-y-3">
                <div class="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                  ${iconSvg("alert", "w-5 h-5")}
                  <h3 class="font-display text-base font-bold">Emergency Caregiver Alert</h3>
                </div>
                <p class="text-xs text-slate-600 dark:text-slate-300">
                  Feeling unwell or need urgent medication help? Immediately notify your assigned caregiver.
                </p>
                <form id="emergency-alert-form" class="space-y-3">
                  <input type="hidden" name="patient_id" value="${escapeHtml(state.activePatientId ?? "")}" />
                  <div>
                    <label class="block text-xs font-semibold mb-1">Urgent Note (Optional)</label>
                    <textarea name="message" rows="3" placeholder="e.g. Missed evening heart medication and experiencing dizziness." class="ps-input"></textarea>
                  </div>
                  <button type="submit"
                    class="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
                    ${iconSvg("alert", "w-4 h-4")} Send Emergency Caregiver Alert
                  </button>
                </form>
              </section>
            </div>
          `
              : ""
          }

          <!-- Caregiver ONLY: Send Patient Reminder + Escalation Preferences -->
          ${
            isCaregiver
              ? `
            <div class="lg:col-span-5 space-y-5">
              <section class="ps-card p-5 space-y-3">
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Send Reminder to Patient</h3>
                <form id="cg-ping-form" class="space-y-3">
                  <div>
                    <label class="block text-xs font-semibold mb-1">Target Patient</label>
                    <select name="patient_id" class="ps-input">
                      ${patients
                        .map(
                          (p) =>
                            `<option value="${p.id}" ${
                              p.id === state.activePatientId ? "selected" : ""
                            }>${escapeHtml(p.full_name)}</option>`
                        )
                        .join("")}
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold mb-1">Channel</label>
                    <select name="channel" class="ps-input">
                      <option value="push">Push Notification</option>
                      <option value="sms">SMS Alert</option>
                      <option value="email">Email Reminder</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold mb-1">Message</label>
                    <textarea name="message" rows="2" required placeholder="Please remember to take your evening dose after dinner." class="ps-input"></textarea>
                  </div>
                  <button type="submit" class="w-full py-2.5 px-4 rounded-xl ps-btn-primary text-xs font-semibold cursor-pointer">
                    Dispatch Reminder
                  </button>
                </form>
              </section>

              <section class="ps-card p-5 space-y-3">
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Caregiver Alert Settings</h3>
                <form id="cg-settings-form" class="space-y-3">
                  <div class="space-y-2 text-xs font-semibold">
                    <label class="flex items-center gap-2">
                      <input type="checkbox" name="push_enabled" ${cfg.push_enabled !== false ? "checked" : ""} /> Push Notifications Enabled
                    </label>
                    <label class="flex items-center gap-2">
                      <input type="checkbox" name="email_enabled" ${cfg.email_enabled !== false ? "checked" : ""} /> Email Escalations Enabled
                    </label>
                    <label class="flex items-center gap-2">
                      <input type="checkbox" name="sms_enabled" ${cfg.sms_enabled ? "checked" : ""} /> SMS Alerts Enabled
                    </label>
                  </div>

                  <div class="grid grid-cols-2 gap-3">
                    <div>
                      <label class="block text-xs font-semibold mb-1">Refill Alert Lead (Days)</label>
                      <input name="low_stock_threshold_days" type="number" min="1" max="30" value="${escapeHtml(cfg.low_stock_threshold_days ?? 5)}" class="ps-input" />
                    </div>
                    <div>
                      <label class="block text-xs font-semibold mb-1">Escalation Delay (Min)</label>
                      <input name="caregiver_escalation_minutes" type="number" min="10" max="240" value="${escapeHtml(cfg.caregiver_escalation_minutes ?? 45)}" class="ps-input" />
                    </div>
                  </div>

                  <button type="submit" class="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                    Save Alert Settings
                  </button>
                </form>
              </section>
            </div>
          `
              : ""
          }
        </div>
      </div>
    `;

    const sInput = /** @type {HTMLInputElement | null} */ (container.querySelector("#alerts-search"));
    sInput?.addEventListener("input", () => {
      searchQ = sInput.value;
      const pos = sInput.selectionStart ?? searchQ.length;
      draw();
      const next = /** @type {HTMLInputElement | null} */ (container.querySelector("#alerts-search"));
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    container.querySelectorAll("[data-alert-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        typeFilter = btn.getAttribute("data-alert-type") || "all";
        draw();
      });
    });

    container.querySelector("#alerts-check-due")?.addEventListener("click", async () => {
      const res = await state.onCheckDueReminders();
      const dueCount = res?.due_reminders?.length || 0;
      const expCount = res?.expiry_alerts_generated || 0;
      const refCount = res?.refill_alerts_generated || 0;
      const totalNew = (res?.generated || 0) + expCount + refCount;
      state.showToast(
        totalNew > 0
          ? `Generated ${res?.generated || 0} dose, ${refCount} refill, and ${expCount} expiry alert(s)`
          : dueCount > 0
          ? `${dueCount} due reminder(s) verified`
          : "No new due, refill, or expiry alerts",
        totalNew > 0 ? "info" : "success"
      );
      if (totalNew > 0) {
        await state.onRefresh();
      }
    });

    container.querySelectorAll("[data-mark-read]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-mark-read"));
        if (!id) return;
        await api.markNotificationRead(id);
        await state.onRefresh();
      });
    });

    container.querySelector("#emergency-alert-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(/** @type {HTMLFormElement} */ (e.currentTarget));
      const pid = Number(fd.get("patient_id") || state.activePatientId);
      const msg = String(fd.get("message") || "").trim();
      try {
        await api.sendEmergencyAlert({
          patient_id: pid || undefined,
          message: msg || "Patient requested urgent caregiver assistance.",
        });
        state.showToast("Emergency caregiver alert dispatched!", "success");
        await state.onRefresh();
      } catch (err) {
        state.showToast(err?.message || "Failed to send emergency alert", "error");
      }
    });

    container.querySelector("#cg-ping-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(/** @type {HTMLFormElement} */ (e.currentTarget));
      try {
        await api.sendReminderPing({
          patient_id: Number(fd.get("patient_id")),
          channel: String(fd.get("channel") || "push"),
          message: String(fd.get("message") || "").trim(),
        });
        state.showToast("Reminder dispatched to patient", "success");
        await state.onRefresh();
      } catch (err) {
        state.showToast(err?.message || "Failed to send reminder", "error");
      }
    });

    container.querySelector("#cg-settings-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = /** @type {HTMLFormElement} */ (e.currentTarget);
      const fd = new FormData(form);
      try {
        await api.updateNotificationSettings({
          push_enabled: Boolean(/** @type {HTMLInputElement | null} */ (form.querySelector("[name='push_enabled']"))?.checked),
          email_enabled: Boolean(/** @type {HTMLInputElement | null} */ (form.querySelector("[name='email_enabled']"))?.checked),
          sms_enabled: Boolean(/** @type {HTMLInputElement | null} */ (form.querySelector("[name='sms_enabled']"))?.checked),
          low_stock_threshold_days: Number(fd.get("low_stock_threshold_days") || 5),
          caregiver_escalation_minutes: Number(fd.get("caregiver_escalation_minutes") || 45),
        });
        state.showToast("Caregiver alert settings updated", "success");
        await state.onRefresh();
      } catch (err) {
        state.showToast(err?.message || "Failed to update settings", "error");
      }
    });
  }

  draw();
}
