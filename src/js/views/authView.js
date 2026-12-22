import { api } from "../api.js";
import { escapeHtml, getRoleMeta, iconSvg } from "../utils.js";

/**
 * Auth View: Polished Sign In / Create Account split layout (deep slate-to-teal brand panel
 * on desktop + clean card form; NO Starter Role Access cards).
 * @param {HTMLElement} root
 * @param {{ darkMode: boolean, toggleTheme: () => void, onSuccess: (data: any) => void, showToast: (msg: string, type?: string) => void }} ctx
 */
export function renderAuthView(root, ctx) {
  let mode = "login"; // 'login' | 'register'
  let selectedRole = "patient";
  let showPassword = false;
  let busy = false;
  let errorMsg = "";
  let draft = { name: "", email: "", password: "", phone: "" };

  function draw() {
    const roleMeta = getRoleMeta(mode === "register" ? selectedRole : "patient");

    root.innerHTML = `
      <div class="min-h-screen bg-slate-100 dark:bg-[#090e1a] flex flex-col justify-between p-4 sm:p-8">
        <header class="max-w-5xl w-full mx-auto flex items-center justify-between gap-8 py-2">
          <div class="flex items-center gap-2.5 shrink-0">
            <div class="h-9 w-9 rounded-xl ps-btn-primary flex items-center justify-center">
              ${iconSvg("pill", "w-5 h-5")}
            </div>
            <span class="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">PillSync</span>
          </div>

          <button type="button" id="auth-theme-btn"
            class="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-teal-400 whitespace-nowrap cursor-pointer">
            ${ctx.darkMode ? iconSvg("sun", "w-4 h-4") : iconSvg("moon", "w-4 h-4")}
            <span>${ctx.darkMode ? "Light" : "Dark"}</span>
          </button>
        </header>

        <main class="max-w-4xl w-full mx-auto my-6">
          <div class="grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden shadow-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <!-- Cohesive Slate-to-Teal Brand Panel -->
            <section class="hidden lg:flex lg:col-span-5 ps-hero !rounded-none p-8 flex-col justify-between">
              <div class="space-y-4">
                <div class="text-xs font-semibold text-teal-200/90">Medication Management</div>
                <h2 class="font-display text-2xl font-bold leading-tight text-white">
                  Stay on schedule with calm, role-aware care.
                </h2>
                <p class="text-xs text-slate-300 leading-relaxed">
                  Built for Patients, Caregivers, and Administrators — with smart pillboxes, prescription scanning, Google Calendar sync, and adherence tracking.
                </p>
              </div>

              <div class="space-y-3 pt-8 border-t border-white/10 text-xs text-slate-200">
                <div class="flex items-center gap-2.5">
                  <span class="h-7 w-7 rounded-lg bg-white/10 text-teal-300 flex items-center justify-center shrink-0">${iconSvg("heart", "w-4 h-4")}</span>
                  <span>Patient · Pillbox, reminders &amp; refill watch</span>
                </div>
                <div class="flex items-center gap-2.5">
                  <span class="h-7 w-7 rounded-lg bg-white/10 text-teal-300 flex items-center justify-center shrink-0">${iconSvg("users", "w-4 h-4")}</span>
                  <span>Caregiver · Patient rounds &amp; missed-dose alerts</span>
                </div>
                <div class="flex items-center gap-2.5">
                  <span class="h-7 w-7 rounded-lg bg-white/10 text-teal-300 flex items-center justify-center shrink-0">${iconSvg("shield", "w-4 h-4")}</span>
                  <span>Admin · Directory, coverage &amp; audit logs</span>
                </div>
              </div>
            </section>

            <!-- Sign In / Register Form -->
            <section class="lg:col-span-7 p-6 sm:p-9">
              <div class="ps-tab-bar w-full grid grid-cols-2 mb-6">
                <button type="button" data-auth-tab="login"
                  class="ps-tab py-2 text-center ${mode === "login" ? "ps-tab-active" : ""}">
                  Sign In
                </button>
                <button type="button" data-auth-tab="register"
                  class="ps-tab py-2 text-center ${mode === "register" ? "ps-tab-active" : ""}">
                  Create Account
                </button>
              </div>

              <div class="mb-5">
                <h1 class="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  ${mode === "login" ? "Welcome back" : "Create your account"}
                </h1>
                <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  ${
                    mode === "login"
                      ? "Enter your email and password to open your workspace."
                      : roleMeta.tagline
                  }
                </p>
              </div>

              ${
                errorMsg
                  ? `<div class="mb-4 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">${escapeHtml(errorMsg)}</div>`
                  : ""
              }

              <form id="auth-form" class="space-y-4">
                ${
                  mode === "register"
                    ? `
                  <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Account Role</label>
                    <div class="ps-tab-bar w-full grid grid-cols-3">
                      ${["patient", "caregiver", "admin"]
                        .map((r) => {
                          const active = selectedRole === r;
                          return `
                            <button type="button" data-pick-role="${r}"
                              class="ps-tab text-center ${active ? "ps-tab-active" : ""}">
                              ${escapeHtml(getRoleMeta(r).shortLabel)}
                            </button>
                          `;
                        })
                        .join("")}
                    </div>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" for="auth-name">Full Name</label>
                      <input id="auth-name" name="name" type="text" required value="${escapeHtml(draft.name)}" placeholder="e.g. Anu" class="ps-input" />
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" for="auth-phone">Phone</label>
                      <input id="auth-phone" name="phone" type="tel" value="${escapeHtml(draft.phone)}" placeholder="+91 98765 43210" class="ps-input" />
                    </div>
                  </div>
                `
                    : ""
                }

                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" for="auth-email">Email Address</label>
                  <input id="auth-email" name="email" type="email" required value="${escapeHtml(draft.email)}" placeholder="you@example.com" class="ps-input" />
                </div>

                <div>
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" for="auth-password">Password</label>
                  <div class="relative">
                    <input id="auth-password" name="password" type="${showPassword ? "text" : "password"}" required minlength="6" value="${escapeHtml(draft.password)}" placeholder="Minimum 6 characters" class="ps-input pr-10" />
                    <button type="button" id="auth-toggle-pw" aria-label="${showPassword ? "Hide password" : "Show password"}"
                      class="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer">
                      ${iconSvg(showPassword ? "eyeOff" : "eye", "w-4 h-4")}
                    </button>
                  </div>
                </div>

                <button type="submit" ${busy ? "disabled" : ""}
                  class="w-full py-2.5 px-4 rounded-xl ps-btn-primary disabled:opacity-60 text-sm font-semibold cursor-pointer">
                  ${
                    busy
                      ? "Signing in..."
                      : mode === "login"
                      ? "Sign In"
                      : `Create ${roleMeta.shortLabel} Account`
                  }
                </button>
              </form>
            </section>
          </div>
        </main>

        <footer class="max-w-5xl w-full mx-auto text-center text-xs text-slate-500 dark:text-slate-400 py-2">
          PillSync · Medication Scheduling &amp; Adherence Platform
        </footer>
      </div>
    `;

    const captureDraft = () => {
      const form = root.querySelector("#auth-form");
      if (!form) return;
      const nameEl = /** @type {HTMLInputElement | null} */ (form.querySelector("[name='name']"));
      const emailEl = /** @type {HTMLInputElement | null} */ (form.querySelector("[name='email']"));
      const pwEl = /** @type {HTMLInputElement | null} */ (form.querySelector("[name='password']"));
      const phoneEl = /** @type {HTMLInputElement | null} */ (form.querySelector("[name='phone']"));
      if (nameEl) draft.name = nameEl.value;
      if (emailEl) draft.email = emailEl.value;
      if (pwEl) draft.password = pwEl.value;
      if (phoneEl) draft.phone = phoneEl.value;
    };

    root.querySelector("#auth-theme-btn")?.addEventListener("click", () => {
      captureDraft();
      ctx.toggleTheme();
      draw();
    });
    root.querySelectorAll("[data-auth-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        captureDraft();
        mode = btn.getAttribute("data-auth-tab") || "login";
        errorMsg = "";
        draw();
      });
    });
    root.querySelectorAll("[data-pick-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        captureDraft();
        selectedRole = btn.getAttribute("data-pick-role") || "patient";
        draw();
      });
    });
    root.querySelector("#auth-toggle-pw")?.addEventListener("click", () => {
      captureDraft();
      showPassword = !showPassword;
      draw();
    });

    root.querySelector("#auth-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      captureDraft();
      busy = true;
      errorMsg = "";
      draw();

      try {
        const res =
          mode === "login"
            ? await api.login(draft.email.trim(), draft.password)
            : await api.register({
                name: draft.name.trim(),
                email: draft.email.trim(),
                password: draft.password,
                role: selectedRole,
                phone: draft.phone.trim(),
              });
        ctx.showToast(
          mode === "login" ? `Signed in as ${res.user.name}` : "Account created",
          "success"
        );
        ctx.onSuccess(res);
      } catch (err) {
        errorMsg = err?.message || "Authentication failed";
        busy = false;
        draw();
      }
    });
  }

  draw();
}
