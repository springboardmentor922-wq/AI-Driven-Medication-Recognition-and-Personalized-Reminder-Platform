import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  HeartPulse,
  Lock,
  Mail,
  Pill,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

const ROLE_CARDS = [
  {
    role: "patient",
    path: "/login/patient",
    heading: "Patient Login",
    description:
      "Manage your medications, track daily doses, view medication history, and receive personalized reminders.",
    icon: HeartPulse,
    accentBg: "bg-emerald-50 border border-emerald-200/70",
    accentText: "text-emerald-700",
    accentRing: "hover:border-emerald-400",
    arrowCircleClass:
      "bg-emerald-100/90 text-emerald-700 shadow-[0_0_16px_rgba(16,185,129,0.4)] group-hover:bg-emerald-500 group-hover:text-white group-hover:shadow-[0_0_24px_rgba(16,185,129,0.75)]",
    buttonClass: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25",
    badgeText: "Patient Care Portal",
  },
  {
    role: "caregiver",
    path: "/login/caregiver",
    heading: "Caregiver Login",
    description:
      "Monitor patient medication adherence, manage schedules, track missed doses, and support patient care.",
    icon: Stethoscope,
    accentBg: "bg-emerald-50 border border-emerald-200/70",
    accentText: "text-teal-700",
    accentRing: "hover:border-emerald-400",
    arrowCircleClass:
      "bg-emerald-100/90 text-emerald-700 shadow-[0_0_16px_rgba(16,185,129,0.4)] group-hover:bg-emerald-500 group-hover:text-white group-hover:shadow-[0_0_24px_rgba(16,185,129,0.75)]",
    buttonClass: "bg-teal-600 hover:bg-teal-700 shadow-teal-600/25",
    badgeText: "Caregiver Monitoring Portal",
  },
  {
    role: "admin",
    path: "/login/admin",
    heading: "Admin Login",
    description:
      "Manage users, oversee platform activities, monitor system performance, and manage application operations.",
    icon: ShieldCheck,
    accentBg: "bg-emerald-50 border border-emerald-200/70",
    accentText: "text-emerald-900",
    accentRing: "hover:border-emerald-400",
    arrowCircleClass:
      "bg-emerald-100/90 text-emerald-700 shadow-[0_0_16px_rgba(16,185,129,0.4)] group-hover:bg-emerald-500 group-hover:text-white group-hover:shadow-[0_0_24px_rgba(16,185,129,0.75)]",
    buttonClass: "bg-emerald-900 hover:bg-emerald-800 shadow-emerald-950/25",
    badgeText: "Platform Administration",
  },
];

const BACKGROUND_STYLE = {
  backgroundImage: "url('/images/emerald-healthcare-bg.jpg')",
  backgroundSize: "cover",
  backgroundPosition: "center",
  backgroundRepeat: "no-repeat",
};

function getRoleFromPath(pathname) {
  if (pathname === "/login/patient") return "patient";
  if (pathname === "/login/caregiver") return "caregiver";
  if (pathname === "/login/admin") return "admin";
  return null;
}

export default function LoginPage() {
  const { login, register, startGoogleLogin, completeGoogleCallback } = useAuth();
  const { showToast } = useNotifications();

  const [selectedRole, setSelectedRole] = useState(() =>
    typeof window !== "undefined" ? getRoleFromPath(window.location.pathname) : null
  );
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [callbackProcessing, setCallbackProcessing] = useState(() =>
    typeof window !== "undefined" && window.location.pathname === "/auth/google/callback"
  );
  const callbackHandledRef = useRef(false);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.location.pathname !== "/auth/google/callback" ||
      callbackHandledRef.current
    ) {
      return;
    }
    callbackHandledRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const oauthErr = params.get("error");

    if (oauthErr) {
      setCallbackProcessing(false);
      setErrorMessage("Google sign-in was cancelled or denied.");
      window.history.replaceState({}, "", "/");
      return;
    }

    if (!code || !state) {
      setCallbackProcessing(false);
      setErrorMessage("Missing Google authorization parameters.");
      window.history.replaceState({}, "", "/");
      return;
    }

    completeGoogleCallback(code, state)
      .then(() => {
        showToast("Signed in with Google!");
      })
      .catch((err) => {
        const msg = err.response?.data?.detail || err.message || "Google sign-in failed";
        setErrorMessage(msg);
        showToast(msg, "error");
        setCallbackProcessing(false);
        window.history.replaceState({}, "", "/");
      });
  }, [completeGoogleCallback, showToast]);

  useEffect(() => {
    const onPopState = () => {
      setSelectedRole(getRoleFromPath(window.location.pathname));
      setIsRegisterMode(false);
      setErrorMessage("");
      setPassword("");
      setShowPassword(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigateToRole = (role) => {
    const target = ROLE_CARDS.find((c) => c.role === role);
    if (!target) return;
    if (typeof window !== "undefined" && window.history?.pushState) {
      window.history.pushState({ role }, "", target.path);
    }
    setSelectedRole(role);
    setIsRegisterMode(false);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setErrorMessage("");
  };

  const navigateBackToSelection = () => {
    if (typeof window !== "undefined" && window.history?.pushState) {
      window.history.pushState({}, "", "/");
    }
    setSelectedRole(null);
    setIsRegisterMode(false);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setErrorMessage("");
  };

  const activeConfig = ROLE_CARDS.find((c) => c.role === selectedRole) || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeConfig) return;
    setErrorMessage("");
    setSubmitting(true);
    try {
      if (!isRegisterMode) {
        await login(email, password, activeConfig.role);
        showToast(`Welcome back to PillSync!`);
      } else {
        await register({
          email,
          password,
          full_name: fullName,
          phone,
          role: activeConfig.role,
        });
        showToast("Account created successfully!");
      }
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || "Authentication failed";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!activeConfig) return;
    setErrorMessage("");
    setGoogleLoading(true);
    try {
      await startGoogleLogin(activeConfig.role);
    } catch (err) {
      const msg =
        err.response?.data?.detail ||
        err.message ||
        "Google OAuth 2.0 is not configured on the server.";
      setErrorMessage(msg);
      showToast(msg, "error");
      setGoogleLoading(false);
    }
  };

  if (callbackProcessing) {
    return (
      <div
        style={BACKGROUND_STYLE}
        className="min-h-screen relative flex items-center justify-center p-4"
      >
        <div className="absolute inset-0 bg-emerald-950/60 backdrop-blur-[1px]" aria-hidden="true" />
        <div className="relative z-10 bg-white/95 backdrop-blur-md rounded-3xl border border-emerald-200/80 shadow-2xl p-8 max-w-sm w-full text-center space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Pill className="h-6 w-6 animate-pulse" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Completing Google Sign-In</h2>
          <p className="text-xs text-slate-500">
            Verifying your Google identity token and checking your PillSync role...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      style={BACKGROUND_STYLE}
      className="min-h-screen relative flex flex-col justify-between p-4 sm:p-8"
    >
      <div className="absolute inset-0 bg-emerald-950/60 backdrop-blur-[1px]" aria-hidden="true" />

      {/* Top Healthcare Brand Bar */}
      <header className="relative z-10 max-w-6xl w-full mx-auto flex items-center justify-between py-2">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-emerald-500/20 border border-emerald-300/35 backdrop-blur-md text-emerald-200 flex items-center justify-center shadow-lg shadow-emerald-950/30">
            <Pill className="h-6 w-6" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-white drop-shadow-sm">
              PillSync
            </span>
            <p className="text-xs text-emerald-100/85">
              Intelligent Medicine Reminder &amp; Medication Tracking Platform
            </p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center py-8">
        {!activeConfig ? (
          <section
            key="role-selection"
            className="w-full max-w-6xl mx-auto transition-all duration-300 ease-out"
          >
            <div className="text-center max-w-2xl mx-auto mb-10">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white drop-shadow">
                Welcome to PillSync
              </h1>
              <p className="text-sm sm:text-base text-emerald-100/90 mt-2.5 drop-shadow-sm">
                Choose how you&apos;d like to sign in
              </p>
              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 max-w-lg mx-auto rounded-xl border border-rose-300/70 bg-rose-50/95 backdrop-blur-md px-4 py-2.5 text-xs font-medium text-rose-800 shadow-lg"
                >
                  {errorMessage}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {ROLE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.role}
                    role="button"
                    tabIndex={0}
                    aria-label={card.heading}
                    onClick={() => navigateToRole(card.role)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigateToRole(card.role);
                      }
                    }}
                    className={`group cursor-pointer rounded-2xl bg-white/90 backdrop-blur-md border border-emerald-200/80 ${card.accentRing} p-7 shadow-xl shadow-emerald-950/25 hover:bg-white hover:shadow-2xl hover:shadow-emerald-900/35 hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between`}
                  >
                    <div>
                      <div
                        className={`h-14 w-14 rounded-2xl ${card.accentBg} ${card.accentText} flex items-center justify-center mb-5 transition-transform duration-200 group-hover:scale-105`}
                      >
                        <Icon className="h-7 w-7" />
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 mb-2.5">{card.heading}</h2>
                      <p className="text-sm text-slate-600 leading-relaxed mb-6">
                        {card.description}
                      </p>
                    </div>

                    <div className="flex justify-end pt-2">
                      <span
                        aria-hidden="true"
                        className={`h-10 w-10 rounded-full ${card.arrowCircleClass} flex items-center justify-center transition-all duration-200`}
                      >
                        <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section
            key={`role-login-${activeConfig.role}`}
            className="w-full max-w-md mx-auto transition-all duration-300 ease-out"
          >
            <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-emerald-200/80 shadow-2xl shadow-emerald-950/30 p-7 sm:p-9">
              <button
                type="button"
                onClick={navigateBackToSelection}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 mb-6 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" /> Back to Role Selection
              </button>

              <div className="flex items-center gap-3.5 mb-6">
                <div
                  className={`h-12 w-12 rounded-2xl ${activeConfig.accentBg} ${activeConfig.accentText} flex items-center justify-center shrink-0`}
                >
                  <activeConfig.icon className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {activeConfig.badgeText}
                  </div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    {isRegisterMode ? `Register (${activeConfig.role})` : activeConfig.heading}
                  </h1>
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {isRegisterMode && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Phone Number (Optional)
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91-98..."
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete={isRegisterMode ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-11 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || googleLoading}
                  className={`w-full rounded-xl ${activeConfig.buttonClass} text-white font-semibold py-2.5 text-sm shadow-md transition-colors disabled:opacity-60`}
                >
                  {submitting
                    ? "Signing in..."
                    : isRegisterMode
                    ? "Create Account"
                    : "Login"}
                </button>
              </form>

              {!isRegisterMode && (
                <>
                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-xs font-medium text-slate-400">OR</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={submitting || googleLoading}
                    className="w-full rounded-xl bg-white border border-slate-300 hover:bg-slate-50 hover:border-slate-400 text-slate-700 font-semibold py-2.5 px-4 text-sm shadow-sm transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
                  >
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    <span>{googleLoading ? "Redirecting to Google..." : "Continue with Google"}</span>
                  </button>
                </>
              )}

              {activeConfig.role !== "admin" && (
                <div className="mt-5 pt-4 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRegisterMode((prev) => !prev);
                      setErrorMessage("");
                    }}
                    className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                  >
                    {isRegisterMode
                      ? `Already have an account? Back to ${activeConfig.heading}`
                      : `New ${activeConfig.role}? Create an account`}
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="relative z-10 max-w-6xl w-full mx-auto text-center text-xs text-emerald-100/80 py-2">
        PillSync Healthcare Platform • Secure Role-Based Access
      </footer>
    </div>
  );
}
