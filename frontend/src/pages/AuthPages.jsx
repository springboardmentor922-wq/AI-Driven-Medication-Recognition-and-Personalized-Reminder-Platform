import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Pill, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import api, { getErrorMessage } from "../services/api.js";
import { Brand, Button, Field, Notice } from "../components/UI.jsx";
import { roleHome } from "../components/ProtectedRoute.jsx";
import { unlockAlarmSound } from "../services/alarm.js";

const showcaseRoles = [
  { role: "patient", label: "Patient", Icon: Pill },
  { role: "caregiver", label: "Caregiver", Icon: Users },
  { role: "admin", label: "Admin", Icon: ShieldCheck },
];

function AuthFrame({ title, subtitle, children, footer }) {
  return <main className="auth-page"><Link to="/" className="auth-brand"><Brand /></Link><section className="auth-card"><div className="auth-heading"><span className="eyebrow">PILLSYNC ACCOUNT</span><h1>{title}</h1><p>{subtitle}</p></div>{children}<div className="auth-footer">{footer}</div></section><p className="auth-privacy">Your information is protected with secure account access.</p></main>;
}

export function LoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyRole, setBusyRole] = useState("");
  const { user, login, loginAsRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  if (user) return <Navigate to={roleHome(user.role || user.role_name)} replace />;

  async function submit(event) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      try {
        await unlockAlarmSound();
      } catch (audioError) {
        console.error("Could not enable medication alarm audio.", audioError);
      }
      const account = await login({ email: form.email.trim(), password: form.password });
      navigate(location.state?.from || roleHome(account.role || account.role_name), { replace: true });
    }
    catch (err) { setError(getErrorMessage(err, "Email or password is incorrect.")); }
    finally { setBusy(false); }
  }

  async function exploreRole(role) {
    setError(""); setBusy(true);
    setBusyRole(role);
    try {
      try {
        await unlockAlarmSound();
      } catch (audioError) {
        console.error("Could not enable medication alarm audio.", audioError);
      }
      const account = await loginAsRole(role);
      navigate(location.state?.from || roleHome(account.role || account.role_name), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, `We couldn’t open the ${role} workspace.`));
    } finally {
      setBusy(false);
      setBusyRole("");
    }
  }

  return <AuthFrame title="Welcome back" subtitle="Sign in to your secure PillSync account." footer={<>New to PillSync? <Link to="/register">Create an account</Link></>}>
    <form className="form-stack" onSubmit={submit}>
      <Notice>{error}</Notice>
      <Field label="Email address" type="email" autoComplete="email" required maxLength={320} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
      <Field label="Password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" />
      <p className="form-hint">Sign in with the email address and password you registered with.</p>
      <Button disabled={busy}>{busy ? "Signing in…" : "Sign in"}<span>→</span></Button>
    </form>
    <div className="auth-quick-access">
      <p className="form-hint">Choose a role to open its workspace. No typing required.</p>
      <div className="showcase-role-grid">
        {showcaseRoles.map(({ role, label, Icon }) => (
          <Button key={role} variant="secondary" type="button" disabled={busy} onClick={() => exploreRole(role)}>
            <Icon size={17} />
            {busyRole === role ? "Opening…" : label}
          </Button>
        ))}
      </div>
    </div>
  </AuthFrame>;
}

export function RegisterPage() {
  const [form, setForm] = useState({ full_name: "", email: "", password: "", confirm_password: "", role: "patient" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  if (user) return <Navigate to={roleHome(user.role || user.role_name)} replace />;

  async function submit(event) {
    event.preventDefault(); setError(""); setSuccess("");
    if (form.password.length < 10) { setError("Use at least 10 characters for your password."); return; }
    if (form.password !== form.confirm_password) { setError("Passwords do not match."); return; }
    setBusy(true);
    try {
      const { confirm_password, ...payload } = form;
      await api.post("/auth/register", payload);
      setSuccess("Your account is ready. Sign in to continue.");
      window.setTimeout(() => navigate("/login", { replace: true }), 900);
    } catch (err) { setError(getErrorMessage(err, "We couldn’t create your account.")); }
    finally { setBusy(false); }
  }

  return <AuthFrame title="Create your account" subtitle="Start with a secure personal profile." footer={<>Already registered? <Link to="/login">Sign in</Link></>}>
    <form className="form-stack" onSubmit={submit}><Notice>{error}</Notice><Notice kind="success">{success}</Notice><Field label="Full name" autoComplete="name" required maxLength={120} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Your name" /><Field label="Email address" type="email" autoComplete="email" required maxLength={320} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /><label className="field"><span>I’m joining as</span><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="patient">Patient</option><option value="caregiver">Caregiver</option></select></label><Field label="Password" type="password" autoComplete="new-password" required minLength={10} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 10 characters" /><Field label="Confirm password" type="password" autoComplete="new-password" required value={form.confirm_password} onChange={(e) => setForm({ ...form, confirm_password: e.target.value })} placeholder="Enter it again" /><p className="form-hint">Administrator accounts are provisioned by an authorized operator and cannot be self-registered.</p><Button disabled={busy}>{busy ? "Creating account…" : "Create account"}<span>→</span></Button></form>
  </AuthFrame>;
}