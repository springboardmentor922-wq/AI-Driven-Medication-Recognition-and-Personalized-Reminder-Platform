import React, { useState } from "react";
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, Stethoscope, User } from "lucide-react";
import { api, setAuthToken } from "../api/client";

const STARTER_ACCOUNTS = [
  {
    role: "Patient",
    name: "Ava Miller",
    email: "patient@pillsync.health",
    password: "Patient123!",
    summary: "Daily pillbox schedule, camera/OCR prescription scanner, and refill countdowns.",
    icon: User,
  },
  {
    role: "Doctor",
    name: "Dr. Marcus Chen",
    email: "doctor@pillsync.health",
    password: "Doctor123!",
    summary: "Patient adherence monitoring, missed-dose alerts, and reminder dispatches.",
    icon: Stethoscope,
  },
  {
    role: "Admin",
    name: "Sarah Jenkins",
    email: "admin@pillsync.health",
    password: "Admin123!",
    summary: "Caregiver-patient assignments, user directory, and platform oversight.",
    icon: ShieldCheck,
  },
];

export default function AuthView({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("patient");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res =
        mode === "login"
          ? await api.login({ email, password })
          : await api.register({ name, email, password, role });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err?.response?.data?.error || "Authentication failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickLogin(account) {
    setError("");
    setLoading(true);
    try {
      const res = await api.login({ email: account.email, password: account.password });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err?.response?.data?.error || "Unable to sign in to starter account.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Left Editorial Clinical Panel */}
      <div className="lg:w-7/12 p-8 sm:p-12 lg:p-16 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div>
          <div className="flex items-center justify-between">
            <span className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              PillSync
            </span>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              Flask · SQLAlchemy · Tesseract OCR
            </span>
          </div>

          <div className="mt-12 max-w-xl">
            <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mb-3">
              Intelligent Medication & Adherence Platform
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              Every dose tracked, every refill predicted before it runs out.
            </h1>
            <p className="mt-5 text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg">
              Coordinate morning, afternoon, and night schedules across patients and caregivers. Scan
              prescription labels with your camera and monitor adherence analytics in real time.
            </p>
          </div>
        </div>

        {/* One-Click Starter Role Access (1 Patient, 1 Doctor, 1 Admin) */}
        <div className="mt-12">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Starter Role Access
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              One-click JWT sign-in
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {STARTER_ACCOUNTS.map((acct) => {
              const Icon = acct.icon;
              return (
                <button
                  key={acct.role}
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickLogin(acct)}
                  className="group text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-teal-600 dark:hover:border-teal-500 hover:bg-white dark:hover:bg-slate-900 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
                      <Icon className="w-3.5 h-3.5" />
                      {acct.role}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-700 dark:group-hover:text-teal-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                    {acct.name}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {acct.summary}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="lg:w-5/12 p-8 sm:p-12 lg:p-16 flex items-center justify-center">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg mb-8">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === "login"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === "register"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {mode === "login" ? "Welcome to PillSync" : "Set up your care account"}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {mode === "login"
              ? "Sign in with your account credentials or pick a starter role on the left."
              : "Register as a Patient, Doctor / Caregiver, or Admin to begin."}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === "register" && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Account Role
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: "patient", label: "Patient", icon: User },
                    { key: "caregiver", label: "Doctor", icon: Stethoscope },
                    { key: "admin", label: "Admin", icon: ShieldCheck },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setRole(item.key)}
                        className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-xs font-medium transition-colors ${
                          role === item.key
                            ? "border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300"
                            : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              {loading
                ? "Authenticating..."
                : mode === "login"
                ? "Sign In to Workspace"
                : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
