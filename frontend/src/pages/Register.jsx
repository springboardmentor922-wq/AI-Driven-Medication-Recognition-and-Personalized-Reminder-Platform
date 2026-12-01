import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Pill, User, Mail, Lock, Loader2, CheckCircle2, HeartPulse, Stethoscope } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

const HOME = { admin: "/admin", patient: "/patient", caregiver: "/caregiver" };

export default function Register() {
  const { user } = useAuth();
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "patient",
    accept_terms: false,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (user) return <Navigate to={HOME[user.role] || "/login"} replace />;

  function set(field, value) {
    setForm({ ...form, [field]: value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!form.accept_terms) {
      setError("Please accept the terms to continue.");
      return;
    }
    setBusy(true);
    try {
      await api("/register/", {
        method: "POST",
        body: { ...form, email: form.email.trim(), full_name: form.full_name.trim() },
        auth: false,
      });
      setDone(true);
    } catch (err) {
      if (err.status === 400) {
        setError("This email may already be registered, or some details are invalid.");
      } else {
        setError("Cannot reach the server. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center space-y-4">
          <CheckCircle2 className="h-14 w-14 text-green-500 mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900">Account created</h1>
          <p className="text-slate-500 text-sm">
            Your PillSync account is ready. You can now log in.
          </p>
          <Link
            to="/login"
            className="block w-full rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5"
          >
            Go to login
          </Link>
        </div>
      </div>
    );
  }

  const roles = [
    { value: "patient", label: "Patient", hint: "I take medicines", Icon: HeartPulse },
    { value: "caregiver", label: "Caregiver", hint: "I care for patients", Icon: Stethoscope },
  ];

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-center gap-6 bg-blue-950 text-white p-16">
        <div className="flex items-center gap-3">
          <Pill className="h-10 w-10 text-blue-400" />
          <span className="text-3xl font-bold">PillSync</span>
        </div>
        <h2 className="text-4xl font-semibold leading-tight">
          Join PillSync.<br />Stay on track.
        </h2>
        <p className="text-blue-200 max-w-md">
          Create a free account as a patient or caregiver in under a minute.
        </p>
      </div>

      <div className="flex items-center justify-center bg-slate-50 p-6">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8 space-y-5"
        >
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Create your account</h1>
            <p className="text-slate-500 text-sm mt-1">Choose how you will use PillSync.</p>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {roles.map(({ value, label, hint, Icon }) => (
              <button
                type="button"
                key={value}
                onClick={() => set("role", value)}
                className={`rounded-xl border p-3 text-left transition ${
                  form.role === value
                    ? "border-blue-600 bg-blue-50 ring-2 ring-blue-500"
                    : "border-slate-300 hover:border-slate-400"
                }`}
              >
                <Icon className="h-5 w-5 text-blue-600" />
                <div className="font-medium text-slate-900 mt-1">{label}</div>
                <div className="text-xs text-slate-500">{hint}</div>
              </button>
            ))}
          </div>

          <label className="block">
            <span className="text-sm font-medium text-slate-700">Full name</span>
            <div className="relative mt-1">
              <User className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
              <input
                required
                value={form.full_name}
                onChange={(e) => set("full_name", e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-lg border border-slate-300 pl-10 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </label>

          <label className="block">
            <span className="text-sm font-medium text-slate-700">Email</span>
            <div className="relative mt-1">
              <Mail className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-slate-300 pl-10 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </label>

          <label className="block">
            <span className="text-sm font-medium text-slate-700">Password</span>
            <div className="relative mt-1">
              <Lock className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
              <input
                type="password"
                required
                value={form.password}
                onChange={(e) => set("password", e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-lg border border-slate-300 pl-10 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </label>

          <label className="flex items-start gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={form.accept_terms}
              onChange={(e) => set("accept_terms", e.target.checked)}
              className="mt-1"
            />
            I accept the terms and privacy policy.
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-medium py-2.5"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? "Creating account..." : "Create account"}
          </button>

          <p className="text-center text-sm text-slate-500">
            Already have an account?{" "}
            <Link to="/login" className="text-blue-600 font-medium hover:underline">
              Log in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}