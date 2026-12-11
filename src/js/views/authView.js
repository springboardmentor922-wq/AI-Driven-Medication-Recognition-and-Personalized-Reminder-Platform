import { api } from "../api.js";
import { escapeHtml, iconSvg } from "../utils.js";

/**
 * Auth View: Pure Sign In / Create Account (no Starter Role Access cards).
 * @param {HTMLElement} root
 * @param {{ darkMode: boolean, toggleTheme: () => void, onSuccess: (data: any) => void, showToast: (msg: string, type?: string) => void }} ctx
 */
export function renderAuthView(root, ctx) {
  let mode = "login"; // 'login' | 'register'
  let busy = false;
  let errorMsg = "";

  function draw() {
    root.innerHTML = `
      <div class="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between p-4 sm:p-8">
        <header class="max-w-5xl w-full mx-auto flex items-center justify-between py-2">
          <div class="flex items-center gap-2.5">
            <div class="h-10 w-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-sm">
              ${iconSvg("pill", "w-5 h-5")}
            </div>
            <div>
              <span class="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">PillSync</span>
              <p class="text-[11px] font-medium text-slate-500 dark:text-slate-400">Medication &amp; Adherence Platform</p>
            </div>
          </div>
          <button type="button" id="auth-theme-btn"
            class="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
            ${ctx.darkMode ? iconSvg("sun", "w-4 h-4") : iconSvg("moon", "w-4 h-4")}
            <span>${ctx.darkMode ? "Light" : "Dark"}</span>
          </button>
        </header>

        <main class="max-w-md w-full mx-auto my-8">
          <div class="ps-card p-6 sm:p-8 shadow-sm">
            <div class="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 mb-6">
              <button type="button" data-auth-tab="login"
                class="py-2 text-sm font-semibold rounded-lg transition cursor-pointer ${
                  mode === "login"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                }">
                Sign In
              </button>
              <button type="button" data-auth-tab="register"
                class="py-2 text-sm font-semibold rounded-lg transition cursor-pointer ${
                  mode === "register"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                }">
                Create Account
              </button>
            </div>

            <div class="mb-5">
              <h1 class="font-display text-2xl font-bold text-slate-900 dark:text-white">
                ${mode === "login" ? "Welcome to PillSync" : "Create your PillSync account"}
              </h1>
              <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
                ${
                  mode === "login"
                    ? "Sign in with your registered email and password."
                    : "Register as a patient, caregiver, or administrator."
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
                  <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" for="auth-name">Full Name</label>
                  <input id="auth-name" name="name" type="text" required placeholder="e.g. Arun Kumar" class="ps-input" />
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" for="auth-role">Account Role</label>
                    <select id="auth-role" name="role" class="ps-input">
                      <option value="patient">Patient</option>
                      <option value="caregiver">Caregiver / Doctor</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" for="auth-phone">Contact Number</label>
                    <input id="auth-phone" name="phone" type="tel" placeholder="+1 555 0140" class="ps-input" />
                  </div>
                </div>
              `
                  : ""
              }

              <div>
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" for="auth-email">Email Address</label>
                <input id="auth-email" name="email" type="email" required placeholder="you@example.com" class="ps-input" />
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" for="auth-password">Password</label>
                <input id="auth-password" name="password" type="password" required minlength="6" placeholder="Minimum 6 characters" class="ps-input" />
              </div>

              <button type="submit" ${busy ? "disabled" : ""}
                class="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer">
                ${
                  busy
                    ? "Authenticating..."
                    : mode === "login"
                    ? "Sign In to Workspace"
                    : "Create Account"
                }
              </button>
            </form>
          </div>
        </main>

        <footer class="max-w-5xl w-full mx-auto text-center text-xs text-slate-500 dark:text-slate-400 py-2">
          PillSync Medication Management, Scheduling &amp; Adherence Tracking
        </footer>
      </div>
    `;

    root.querySelector("#auth-theme-btn")?.addEventListener("click", () => {
      ctx.toggleTheme();
      draw();
    });

    root.querySelectorAll("[data-auth-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.getAttribute("data-auth-tab") || "login";
        errorMsg = "";
        draw();
      });
    });

    root.querySelector("#auth-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const form = /** @type {HTMLFormElement} */ (e.currentTarget);
      const fd = new FormData(form);
      const email = String(fd.get("email") || "").trim();
      const password = String(fd.get("password") || "");
      const name = String(fd.get("name") || "").trim();
      const role = String(fd.get("role") || "patient");
      const phone = String(fd.get("phone") || "").trim();

      busy = true;
      errorMsg = "";
      draw();

      try {
        const res =
          mode === "login"
            ? await api.login(email, password)
            : await api.register({ name, email, password, role, phone });
        ctx.showToast(
          mode === "login" ? `Signed in as ${res.user.name}` : "Account created successfully",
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
