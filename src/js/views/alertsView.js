import { api } from "../api.js";
import { escapeHtml, formatDateTime, iconSvg } from "../utils.js";

/**
 * Alerts & Reminders View with STRICT RBAC separation:
 * - Patients: Read-only reminders & refill alerts inbox + Check Due Reminders + Mark as Read.
 * - Caregivers / Admins: Full Alert Feed + Send Caregiver Reminder Ping + Escalation & Alert Settings.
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
  const isCaregiverOrAdmin =
    state.user?.role === "caregiver" || state.user?.role === "admin";
  const notifs = state.notifications || [];
  const patients = state.patients || [];
  const cfg = state.settings || {};

  container.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">
            ${isCaregiverOrAdmin ? "Alerts, Reminders &amp; Caregiver Escalation" : "My Reminders &amp; Alerts"}
          </h2>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            ${
              isCaregiverOrAdmin
                ? "Review patient missed-dose or refill notifications, send reminders, and configure caregiver escalation rules."
                : "View your due medication reminders, refill notices, and messages from your caregiver."
            }
          </p>
        </div>
        <button type="button" id="alerts-check-due"
          class="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
          ${iconSvg("bell", "w-4 h-4")} Check Due Reminders
        </button>
      </div>

      <div class="grid grid-cols-1 ${isCaregiverOrAdmin ? "lg:grid-cols-12" : ""} gap-5">
        <!-- Notification Feed -->
        <section class="${isCaregiverOrAdmin ? "lg:col-span-7" : ""} ps-card p-5 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Notification Inbox</h3>
            <span class="text-xs text-slate-500">${notifs.filter((n) => !n.is_read).length} unread</span>
          </div>

          ${
            notifs.length === 0
              ? `<p class="text-sm text-slate-500 py-8 text-center">No notifications recorded yet.</p>`
              : `
                <div class="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  ${notifs
                    .map(
                      (n) => `
                    <div class="rounded-xl border ${
                      n.is_read
                        ? "border-slate-200 dark:border-slate-800 opacity-80"
                        : "border-teal-300 bg-teal-50/40 dark:border-teal-800 dark:bg-teal-950/20"
                    } p-3.5 flex flex-wrap items-start justify-between gap-3">
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2">
                          <span class="font-semibold text-sm text-slate-900 dark:text-white">${escapeHtml(n.title)}</span>
                          <span class="text-[11px] uppercase tracking-wide font-semibold text-slate-500">${escapeHtml(n.channel)}</span>
                        </div>
                        <p class="text-xs text-slate-600 dark:text-slate-300 mt-1">${escapeHtml(n.message)}</p>
                        <div class="text-[11px] text-slate-400 mt-1.5">
                          ${escapeHtml(n.patient_name)} · ${escapeHtml(formatDateTime(n.created_at))}
                        </div>
                      </div>
                      ${
                        !n.is_read
                          ? `<button type="button" data-mark-read="${n.id}"
                              class="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer">
                              Acknowledge
                            </button>`
                          : `<span class="text-[11px] font-medium text-slate-400">Read</span>`
                      }
                    </div>
                  `
                    )
                    .join("")}
                </div>
              `
          }
        </section>

        ${
          isCaregiverOrAdmin
            ? `
          <div class="lg:col-span-5 space-y-5">
            <!-- Dispatch Caregiver Reminder Ping -->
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
                <button type="submit" class="w-full py-2 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer">
                  Dispatch Reminder
                </button>
              </form>
            </section>

            <!-- Caregiver Alert & Escalation Settings -->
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

                <button type="submit" class="w-full py-2 px-4 rounded-xl bg-slate-900 dark:bg-teal-700 text-white text-xs font-semibold cursor-pointer">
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

  container.querySelector("#alerts-check-due")?.addEventListener("click", async () => {
    const res = await state.onCheckDueReminders();
    const count = res?.due_reminders?.length || 0;
    state.showToast(
      count > 0 ? `${count} due reminder(s) verified` : "No overdue doses right now",
      count > 0 ? "info" : "success"
    );
  });

  container.querySelectorAll("[data-mark-read]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.getAttribute("data-mark-read"));
      if (!id) return;
      await api.markNotificationRead(id);
      await state.onRefresh();
    });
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
