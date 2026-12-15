import { useState, useEffect } from "react";
import "./App.css";
import AnalyticsPanel from "./AnalyticsPanel";

/* =====================================================================
   PillSync frontend. Talks to your FastAPI backend (VITE_API_URL, default
   http://localhost:8000). If the backend is not running, the UI falls back
   to demo mode so every button still works, but NO real email / SMS /
   Google Calendar / phone call is sent (those happen only on the server).

   Endpoints this file calls (build them step by step in the backend):
   POST /auth/register  /auth/login  /auth/forgot-password   GET /auth/google/login
   GET  /auth/google/calendar (starts Google Calendar OAuth)
   POST /medicines  /doses/{id}/taken  /reminders  /prescriptions (multipart)
   DELETE /prescriptions/{id}   PUT /me   POST /settings/notifications
   POST /caregiver/call/{patient_id}   GET /patient|caregiver|admin/dashboard
   ===================================================================== */
const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem(k),
};
async function api(path, method = "GET", body, form) {
  try {
    const token = store.get("token");
    const r = await fetch(API + path, {
      method,
      headers: { ...(body && !form ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: form || (body ? JSON.stringify(body) : undefined),
    });
    const data = await r.json().catch(() => ({}));
    return { online: true, ok: r.ok, data };
  } catch {
    return { online: false, ok: false, data: {} };
  }
}

/* ---------- helpers ---------- */
const emailOk = (v) => /^\S+@\S+\.\S+$/.test(v);
const phoneOk = (v) => /^\+?[\d\s]{10,15}$/.test(v);
const pad = (n) => String(n).padStart(2, "0");
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const rel = (d) => { const m = Math.min(1439, Math.max(0, nowMin() + d)); return `${pad((m / 60) | 0)}:${pad(m % 60)}`; };
const fmt = (t) => { const h = +t.slice(0, 2); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? "AM" : "PM"}`; };
const norm = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();
const statusOf = (time, grace) => (nowMin() < mins(time) ? "Upcoming" : nowMin() <= mins(time) + grace ? "Pending" : "Missed");
function useTick() { const [, s] = useState(0); useEffect(() => { const i = setInterval(() => s((x) => x + 1), 30000); return () => clearInterval(i); }, []); }

/* ---------- demo seed data (replaced by backend data when online) ---------- */
const SEED_MEDS = [
  { id: 1, name: "Metformin", dose: "500 mg", qty: 20, freq: "Once daily", times: [rel(-120)] },
  { id: 2, name: "Vitamin D3", dose: "1000 IU", qty: 5, freq: "Once daily", times: [rel(0)] },
  { id: 3, name: "Paracetamol", dose: "500 mg", qty: 15, freq: "Once daily", times: [rel(60)] },
];
const SEED_HISTORY = [
  { date: "Yesterday", med: "Metformin 500 mg", time: "08:00", status: "Taken" },
  { date: "Yesterday", med: "Vitamin D3 1000 IU", time: "20:00", status: "Taken" },
  { date: "2 days ago", med: "Metformin 500 mg", time: "08:00", status: "Taken" },
  { date: "2 days ago", med: "Vitamin D3 1000 IU", time: "20:00", status: "Taken" },
  { date: "3 days ago", med: "Vitamin D3 1000 IU", time: "20:00", status: "Missed" },
];
const SEED_PTS = [
  { id: 1, name: "Bhavitha Vadlamudi", phone: "+91 98765 43210", med: "Metformin 500 mg", time: "8:00 AM", status: "Taken", refill: false },
  { id: 2, name: "Ravi Kumar", phone: "+91 91234 56789", med: "Amlodipine 5 mg", time: "8:00 PM", status: "Missed", refill: false },
  { id: 3, name: "Anitha Sharma", phone: "+91 99887 66554", med: "Vitamin D3 1000 IU", time: "9:00 PM", status: "Pending", refill: true },
];
const SEED_USERS = [
  { id: 1, name: "Bhavitha Vadlamudi", role: "Patient", email: "bhavitha@mail.com", phone: "+91 98765 43210", caregiver: "Sneha", password: "123456" },
  { id: 2, name: "Ravi Kumar", role: "Patient", email: "ravi@mail.com", phone: "+91 91234 56789", caregiver: "Sneha", password: "123456" },
  { id: 3, name: "Anitha Sharma", role: "Patient", email: "anitha@mail.com", phone: "+91 99887 66554", caregiver: "", password: "123456" },
  { id: 4, name: "Sneha", role: "Caregiver", email: "sneha@mail.com", phone: "+91 90000 11111", caregiver: "", password: "123456" },
  { id: 5, name: "Priya Reddy", role: "Caregiver", email: "priya@mail.com", phone: "+91 90000 22222", caregiver: "", password: "123456" },
];
const ADMIN = { id: 0, name: "Admin", role: "Admin", email: "admin@pillsync.com", password: "Admin@123" };

/* ---------- shared UI ---------- */
const ICO = { Taken: "✔", Pending: "◔", Upcoming: "⏳", Missed: "✖" };
const Pill = ({ s }) => <span className={`pill ${s.toLowerCase()}`}>{ICO[s]} {s}</span>;
const Stat = ({ tone, icon, v, l, s }) => (
  <div className={`stat ${tone}`}><span className="ico">{icon}</span><div><b>{v}</b><span>{l}</span>{s && <small>{s}</small>}</div></div>
);
const Table = ({ head, rows }) => (
  <div className="tbl"><table><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>) : <tr><td colSpan={head.length} className="empty">Nothing here yet.</td></tr>}</tbody></table></div>
);
const Modal = ({ title, onClose, children }) => (
  <div className="overlay" onClick={onClose}><div className="modal card" onClick={(e) => e.stopPropagation()}>
    <div className="card-h"><h3>{title}</h3><button className="x" onClick={onClose} aria-label="Close">✕</button></div>{children}</div></div>
);
const Av = ({ n }) => <span className="av">{n[0]}</span>;
function Donut({ segs, label, sub }) {
  const r = 52, c = 2 * Math.PI * r, total = segs.reduce((a, s) => a + s.v, 0) || 1;
  let off = 0;
  return (
    <svg viewBox="0 0 130 130" className="donut" role="img" aria-label={`${label} ${sub || ""}`}>
      <circle cx="65" cy="65" r={r} className="d-bg" />
      {segs.map((s, i) => { const len = (c * s.v) / total; const el = <circle key={i} cx="65" cy="65" r={r} fill="none" stroke={s.c} strokeWidth="14" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-off} transform="rotate(-90 65 65)" />; off += len; return el; })}
      <text x="65" y={sub ? 66 : 72} textAnchor="middle" className="d-t">{label}</text>
      {sub && <text x="65" y="84" textAnchor="middle" className="d-s">{sub}</text>}
    </svg>
  );
}
function Drop({ onFile }) {
  const [over, setOver] = useState(false);
  return (
    <div className={`drop${over ? " over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files[0]); }}>
      <span className="big">🖼️</span><p>Drag &amp; drop your file here<br />or</p>
      <label className="btn primary sm">⬆ Choose File<input type="file" accept=".jpg,.jpeg,.png,.pdf" hidden onChange={(e) => { onFile(e.target.files[0]); e.target.value = ""; }} /></label>
      <small>Supports: JPG, JPEG, PNG, PDF</small>
    </div>
  );
}
function Shell({ nav, page, setPage, user, onLogout, icon, title, sub, bell, children }) {
  const [open, setOpen] = useState(false), [menu, setMenu] = useState(false);
  return (
    <div className="shell">
      <aside className={`side${open ? " open" : ""}`}>
        <div className="brand"><span className="capsule">💊</span><h2>PillSync</h2><p>Secure Care,<br />Smarter Reminders <i>♥</i></p></div>
        <nav>{nav.map(([k, i]) => <button key={k} className={page === k ? "on" : ""} onClick={() => { setPage(k); setOpen(false); }}><span>{i}</span>{k}</button>)}</nav>
        <div className="side-art" aria-hidden="true">🛡️💊</div>
        <button className="logout" onClick={onLogout}>🚪 Logout</button>
      </aside>
      <main>
        <header className="top">
          <button className="burger" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
          <span className="hico">{icon}</span>
          <div className="grow"><h1>{title}</h1><p>{sub}</p></div>
          <button className="bell" onClick={() => setPage(bell.page)} aria-label="Notifications">🔔<i>{bell.n}</i></button>
          <div className="umenu"><button className="user" onClick={() => setMenu(!menu)}><span className="av big">{user.name[0]}</span>{user.name.split(" ")[0]} ▾</button>
            {menu && <div className="drop-menu">{user.role !== "Admin" && <button onClick={() => { setPage("My Profile"); setMenu(false); }}>👤 My Profile</button>}<button onClick={() => { setPage("Settings"); setMenu(false); }}>⚙️ Settings</button><button onClick={onLogout}>🚪 Logout</button></div>}</div>
        </header>
        {children}
      </main>
    </div>
  );
}

/* ---------- AUTH ---------- */
const ROLES = [["Patient", "👤", "Manage your medicines and reminders"], ["Caregiver", "🫂", "Monitor assigned patients and alerts"], ["Admin", "⚙️", "Manage users and system"]];
function Auth({ users, setUsers, onLogin, toast }) {
  const [role, setRole] = useState("Patient"), [mode, setMode] = useState("login");
  const [f, setF] = useState({ name: "", email: store.get("remember", ""), phone: "", password: "" });
  const [remember, setRemember] = useState(!!store.get("remember")), [show, setShow] = useState(false);
  const [err, setErr] = useState({}), [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = (m) => { setMode(m); setErr({}); };
  const pickMode = (m) => (m === "register" && role === "Admin" ? toast("error", "Admin accounts are created securely by the system owner.") : go(m));

  const login = async (e) => {
    e.preventDefault();
    const er = {};
    if (!emailOk(f.email)) er.email = "Enter a valid email address.";
    if (f.password.length < 6) er.password = "Password must be at least 6 characters.";
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const r = await api("/auth/login", "POST", { email: f.email, password: f.password, role: role.toLowerCase() });
    setBusy(false);
    let u;
    if (r.online) {
      if (!r.ok) return toast("error", r.data.detail || "Login failed. Check your email and password.");
      store.set("token", r.data.access_token);
      const me = await api("/me");
      if (!me.ok) return toast("error", "Could not load your profile.");
      u = { id: me.data.id, name: me.data.full_name, email: me.data.email, phone: me.data.phone || "", role: norm(me.data.role) };
    } else {
      u = role === "Admin" ? (f.email === ADMIN.email && f.password === ADMIN.password ? ADMIN : null) : users.find((x) => x.email === f.email && x.password === f.password);
      if (!u) return toast("error", "Backend is offline (demo mode) and no matching demo account was found. Register first.");
    }
    if (u.role !== role) return toast("error", `This account is not a ${role} account. Choose the correct role.`);
    remember ? store.set("remember", f.email) : store.del("remember");
    onLogin(u, !r.online);
  };
  const register = async (e) => {
    e.preventDefault();
    const er = {};
    if (f.name.trim().length < 2) er.name = "Enter your full name.";
    if (!emailOk(f.email)) er.email = "Enter a valid email address.";
    if (!phoneOk(f.phone)) er.phone = "Enter a valid mobile number with country code.";
    if (f.password.length < 6) er.password = "Use at least 6 characters.";
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const r = await api("/auth/register", "POST", { full_name: f.name, email: f.email, phone: f.phone, password: f.password, role: role.toLowerCase() });
    setBusy(false);
    if (r.online && !r.ok) return toast("error", r.data.detail || "Registration failed.");
    if (!r.online) {
      if (users.some((u) => u.email === f.email)) return setErr({ email: "This email is already registered." });
      setUsers([...users, { id: Date.now(), ...f, role, caregiver: "" }]);
    }
    toast("success", "Registration successful. Please log in.");
    setF({ ...f, name: "", phone: "", password: "" });
    go("login");
  };
  const forgot = async (e) => {
    e.preventDefault();
    if (!emailOk(f.email)) return setErr({ email: "Enter your registered email address." });
    setBusy(true);
    const r = await api("/auth/forgot-password", "POST", { email: f.email });
    setBusy(false);
    if (!r.online) return toast("error", "Backend is offline, so no email was sent. Start the server and try again.");
    if (!r.ok) return toast("error", r.data.detail || "Could not send the reset link.");
    toast("success", `Reset link sent to ${f.email}. Check your inbox.`);
    go("login");
  };
  const F = ({ icon, k, ...p }) => <label className="field"><span>{icon}</span><input value={f[k]} onChange={set(k)} {...p} />{err[k] && <em>{err[k]}</em>}</label>;

  return (
    <div className="auth">
      <aside className="hero">
        <div className="hero-logo"><span className="capsule">💊</span><div><h1>PillSync</h1><p>Secure Care, Smarter Reminders ♥</p></div></div>
        <h2 className="script">Your Health,<br />Our Priority ♥</h2>
        <div className="hero-art" aria-hidden="true"><span>👩‍⚕️</span><span>👵</span><img src="/hero.png" alt="" onError={(e) => (e.target.style.display = "none")} /></div>
        <div className="feats"><div>🔔<b>Timely Reminders</b></div><div>🛡️<b>Better Care</b></div><div>💜<b>Healthier Tomorrow</b></div></div>
      </aside>
      <section className="card auth-card">
        <a className="home" href="/">🏠 Home</a>
        <h1>Welcome to PillSync</h1><p className="sub">Choose your role to continue</p>
        <div className="roles">{ROLES.map(([r, i, d]) => (
          <button key={r} type="button" className={`role${role === r ? " on" : ""}`} aria-pressed={role === r} onClick={() => { setRole(r); if (r === "Admin") go("login"); }}>
            {role === r && <em className="tick">✓</em>}<span className="ri">{i}</span><b>{r}</b><small>{d}</small></button>))}</div>
        <div className="panel">
          {mode !== "forgot" && <div className="tabs"><button type="button" className={mode === "login" ? "on" : ""} onClick={() => pickMode("login")}>➜ Login</button><button type="button" className={mode === "register" ? "on" : ""} onClick={() => pickMode("register")}>➕ Register</button></div>}
          {mode === "login" && (
            <form onSubmit={login} noValidate>
              {F({ icon: "✉️", k: "email", type: "email", placeholder: "Email Address", autoComplete: "email" })}
              <label className="field"><span>🔒</span><input type={show ? "text" : "password"} placeholder="Password" value={f.password} onChange={set("password")} autoComplete="current-password" />
                <button type="button" className="eye" onClick={() => setShow(!show)} aria-label="Show or hide password">{show ? "🙈" : "👁️"}</button>{err.password && <em>{err.password}</em>}</label>
              <div className="row"><label className="chk"><input type="checkbox" checked={remember} onChange={() => setRemember(!remember)} /> Remember Me</label><button type="button" className="link" onClick={() => go("forgot")}>Forgot Password?</button></div>
              <button className="btn primary full" disabled={busy}>{busy ? "Signing in…" : "➜ Login"}</button>
              <div className="or"><span>or</span></div>
              <button type="button" className="btn white full" onClick={() => (window.location.href = `${API}/auth/google/login?role=${role.toLowerCase()}`)}><b className="g">G</b> Continue with Google</button>
              <p className="foot">Don't have an account? <button type="button" className="link" onClick={() => pickMode("register")}>Register Now →</button></p>
            </form>)}
          {mode === "register" && (
            <form onSubmit={register} noValidate>
              <p className="sub left">Registering as <b>{role}</b></p>
              {F({ icon: "👤", k: "name", placeholder: "Full name" })}{F({ icon: "✉️", k: "email", type: "email", placeholder: "Email address" })}
              {F({ icon: "📞", k: "phone", placeholder: "Phone, e.g. +91 98765 43210" })}{F({ icon: "🔒", k: "password", type: "password", placeholder: "Password (min 6 characters)" })}
              <button className="btn primary full" disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
              <p className="foot">Already registered? <button type="button" className="link" onClick={() => go("login")}>Login →</button></p>
            </form>)}
          {mode === "forgot" && (
            <form onSubmit={forgot} noValidate>
              <button type="button" className="link" onClick={() => go("login")}>← Back to login</button>
              <h3 className="fh">Forgot Password?</h3><p className="sub left">Enter your registered email address and we will email you a reset link.</p>
              {F({ icon: "✉️", k: "email", type: "email", placeholder: "Enter your email address" })}
              <button className="btn primary full" disabled={busy}>{busy ? "Sending…" : "✈ Send Reset Link"}</button>
            </form>)}
        </div>
        {role === "Admin" && <p className="note">🛡️ Admin accounts are created securely by the system owner.</p>}
      </section>
    </div>
  );
}

/* ---------- PATIENT ---------- */
const takenSeed = [`1@${SEED_MEDS[0].times[0]}`];
function Patient({ user, onLogout, toast }) {
  useTick();
  const [page, setPage] = useState("Dashboard");
  const [meds, setMeds] = useState(SEED_MEDS), [taken, setTaken] = useState(takenSeed), [history] = useState(SEED_HISTORY);
  const [files, setFiles] = useState([]), [view, setView] = useState(null), [remModal, setRemModal] = useState(false);
  const [acts, setActs] = useState([{ t: "Marked Metformin as taken", w: "Today at 8:05 AM" }, { t: "Received reminder for Vitamin D3", w: "Yesterday at 8:00 PM" }]);
  const [prefs, setPrefs] = useState(() => store.get("prefs", { Email: true, SMS: true, "Google Calendar": true }));
  const [grace, setGrace] = useState(() => store.get("grace", 30));
  const [form, setForm] = useState({ name: "", dose: "", qty: "", freq: "Once daily", times: ["08:00", "14:00", "20:00"] });
  const [prof, setProf] = useState({ name: user.name, phone: user.phone || "" });
  const [rem, setRem] = useState({ id: "", time: "08:00" });

  useEffect(() => { api("/patient/dashboard").then((r) => { if (r.ok && r.data.meds) { setMeds(r.data.meds); setTaken(r.data.taken || []); if (r.data.prescriptions) setFiles(r.data.prescriptions); } }); }, []);
  const log = (t) => setActs((a) => [{ t, w: "Just now" }, ...a].slice(0, 6));
  const doses = meds.flatMap((m) => m.times.map((t) => ({ id: `${m.id}@${t}`, med: m, time: t }))).sort((a, b) => mins(a.time) - mins(b.time))
    .map((d) => ({ ...d, status: taken.includes(d.id) ? "Taken" : statusOf(d.time, grace) }));
  const cnt = (s) => doses.filter((d) => d.status === s).length;
  const tk = history.filter((h) => h.status === "Taken").length + cnt("Taken"), ms = history.filter((h) => h.status === "Missed").length + cnt("Missed"), pd = cnt("Pending") + cnt("Upcoming");
  const pct = tk + ms ? Math.round((tk / (tk + ms)) * 100) : 0;
  const next = doses.find((d) => d.status === "Pending" || d.status === "Upcoming");

  const mark = async (d) => {
    setTaken([...taken, d.id]); log(`Marked ${d.med.name} as taken`);
    setMeds(meds.map((m) => (m.id === d.med.id ? { ...m, qty: Math.max(0, m.qty - 1) } : m)));
    const r = await api(`/doses/${encodeURIComponent(d.id)}/taken`, "POST", { medicine_id: d.med.id, time: d.time });
    toast(r.online && !r.ok ? "error" : "success", r.online && !r.ok ? "Saved on screen, but the server could not record it." : `${d.med.name} marked as Taken.`);
  };
  const need = { "Once daily": 1, "Twice daily": 2, "Three times daily": 3 }[form.freq];
  const addMed = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.dose.trim() || Number(form.qty) < 1) return toast("error", "Enter medicine name, dosage and quantity.");
    const m = { id: Date.now(), name: form.name.trim(), dose: form.dose.trim(), qty: Number(form.qty), freq: form.freq, times: form.times.slice(0, need) };
    const r = await api("/medicines", "POST", m);
    if (r.online && !r.ok) return toast("error", r.data.detail || "Could not save the medicine.");
    setMeds([...meds, m]); log(`Added medicine ${m.name}`);
    setForm({ ...form, name: "", dose: "", qty: "" });
    toast("success", "Medicine added. Email, SMS and calendar reminders are scheduled.");
  };
  const upload = async (file) => {
    if (!file) return;
    if (!/\.(jpe?g|png|pdf)$/i.test(file.name)) return toast("error", "Upload a JPG, JPEG, PNG or PDF file.");
    if (file.size > 5 * 1024 * 1024) return toast("error", "File is larger than 5 MB.");
    const fd = new FormData(); fd.append("file", file);
    const r = await api("/prescriptions", "POST", null, fd);
    if (r.online && !r.ok) return toast("error", r.data.detail || "Upload failed.");
    const item = { id: r.data.id || Date.now(), name: file.name, pdf: /pdf$/i.test(file.name), url: URL.createObjectURL(file), date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) };
    setFiles([item, ...files]); log("Uploaded prescription file"); toast("success", "Prescription uploaded.");
  };
  const del = async (f) => { if (!window.confirm(`Delete ${f.name}?`)) return; await api(`/prescriptions/${f.id}`, "DELETE"); setFiles(files.filter((x) => x.id !== f.id)); toast("success", "Prescription deleted."); };
  const setReminder = async (e) => {
    e.preventDefault();
    const d = doses.find((x) => x.id === rem.id); if (!d) return toast("error", "Choose a medicine.");
    if (doses.some((x) => x.med.id === d.med.id && x.time === rem.time && x.id !== d.id)) return toast("error", "That time is already set for this medicine.");
    await api("/reminders", "POST", { medicine_id: d.med.id, old_time: d.time, time: rem.time });
    setMeds(meds.map((m) => (m.id === d.med.id ? { ...m, times: m.times.map((t) => (t === d.time ? rem.time : t)) } : m)));
    setRemModal(false); log(`Reminder for ${d.med.name} set to ${fmt(rem.time)}`); toast("success", `Reminder set for ${fmt(rem.time)}. You will get email, SMS and calendar alerts.`);
  };
  const saveProfile = async (e) => { e.preventDefault(); if (prof.name.trim().length < 2 || !phoneOk(prof.phone)) return toast("error", "Enter a valid name and phone number."); await api("/me", "PUT", prof); toast("success", "Profile saved."); };
  const togglePref = async (k) => { const p = { ...prefs, [k]: !prefs[k] }; setPrefs(p); store.set("prefs", p); await api("/settings/notifications", "POST", p); toast("success", `${k} reminders ${p[k] ? "turned on" : "turned off"}.`); };

  const sched = () => <Table head={["Medicine", "Dosage", "Time", "Status", "Action"]} rows={doses.map((d) => [<b>{d.med.name}</b>, d.med.dose, fmt(d.time), <Pill s={d.status} />,
    d.status === "Taken" ? <span className="done">✓ Done</span> : d.status === "Pending" ? <button className="btn primary sm" onClick={() => mark(d)}>Mark Taken</button> : "—"])} />;
  const FileRow = ({ f }) => (
    <div className="file"><span className="thumb">{f.pdf ? "📄" : <img src={f.url} alt="" />}</span><div className="grow"><b>{f.name}</b><small>📅 {f.date}</small>
      <div className="btns"><button className="btn sm ghost" onClick={() => setView(f)}>👁 View</button><a className="btn sm ghost" href={f.url} download={f.name}>⬇ Download</a><button className="btn sm danger" onClick={() => del(f)} aria-label="Delete">🗑</button></div></div></div>
  );

  const pages = {
    Dashboard: (<>
      <div className="stats"><Stat tone="lav" icon="💊" v={meds.length} l="Total Medicines" /><Stat tone="mint" icon="📅" v={doses.length} l="Today's Doses" /><Stat tone="blue" icon="✅" v={cnt("Taken")} l="Medicines Taken" /><Stat tone="peach" icon="❌" v={cnt("Missed")} l="Missed Doses" /></div>
      <div className="grid g1"><section className="card"><div className="card-h"><h3>📅 Today's Medication Schedule</h3><button className="chip" onClick={() => setPage("Medication Schedule")}>View Calendar →</button></div>{sched()}</section>
        <section className="card"><h3>☁️ Upload Prescription</h3><p className="sub left">Upload your doctor's prescription to manage your medicines easily.</p><Drop onFile={upload} /></section></div>
      <div className="grid g2">
        <section className="card"><h3>📆 Adherence Rate</h3><div className="adh"><Donut segs={[{ v: tk, c: "#2f9e44" }, { v: ms, c: "#f59f00" }, { v: pd, c: "#339af0" }]} label={`${pct}%`} />
          <ul className="legend"><li><i className="d g" />Taken <b>{tk}</b></li><li><i className="d o" />Missed <b>{ms}</b></li><li><i className="d b" />Pending <b>{pd}</b></li></ul></div><p className="cheer">🏆 {pct >= 80 ? "Great! Keep it up!" : "Try not to miss doses."}</p></section>
        <section className="card"><div className="card-h"><h3>📄 My Prescriptions</h3><button className="chip" onClick={() => setPage("Prescriptions")}>View All →</button></div>{files[0] ? <FileRow f={files[0]} /> : <p className="empty">No prescriptions yet. Upload one to see it here.</p>}</section>
        <section className="card"><h3>📦 Medicine Stock</h3>{meds.slice(0, 3).map((m) => (<div className="line" key={m.id}><span className="dot">💊</span><div className="grow"><b>{m.name} {m.dose}</b><small>In Stock: {m.qty} tablets</small></div><span className={`stock ${m.qty < 10 ? "low" : "good"}`}>{m.qty < 10 ? "⚠ Low Stock" : "Good"}</span></div>))}
          <button className="link right" onClick={() => setPage("My Medicines")}>Refill Soon →</button></section></div>
      <div className="grid g3"><section className="card"><div className="card-h"><h3>🕒 Recent Activities</h3></div>{acts.slice(0, 3).map((a, i) => <div className="act" key={i}><span>{/taken/i.test(a.t) ? "✅" : /pload/i.test(a.t) ? "⬆️" : "🔔"}</span><b>{a.t}</b><small>{a.w}</small></div>)}</section>
        <section className="card remind"><span className="bigbell">🔔</span><div className="grow"><h3>Upcoming Reminder</h3>{next ? <><p><b>{next.med.name} – {next.med.dose}</b></p><p className="sub left">📅 Today at {fmt(next.time)}</p></> : <p className="sub left">No more doses today.</p>}</div>
          <button className="btn primary" onClick={() => { setRem({ id: next?.id || doses[0]?.id || "", time: next?.time || "08:00" }); setRemModal(true); }}>🕒 Set Reminder</button></section></div></>),
    "My Medicines": (
      <div className="grid g4"><form className="card" onSubmit={addMed}><h3>Add medicine</h3>
        <input placeholder="Medicine name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /><input placeholder="Dosage (e.g. 500 mg)" value={form.dose} onChange={(e) => setForm({ ...form, dose: e.target.value })} />
        <input type="number" min="1" placeholder="Quantity (tablets)" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
        <select value={form.freq} onChange={(e) => setForm({ ...form, freq: e.target.value })}><option>Once daily</option><option>Twice daily</option><option>Three times daily</option></select>
        {form.times.slice(0, need).map((t, i) => <label className="lbl" key={i}>Reminder time {i + 1}<input type="time" value={t} onChange={(e) => setForm({ ...form, times: form.times.map((x, j) => (j === i ? e.target.value : x)) })} /></label>)}
        <button className="btn primary full">Add medicine</button></form>
        <section className="card"><h3>Your medicines</h3><Table head={["Name", "Dosage", "Stock", "Frequency", "Times", ""]} rows={meds.map((m) => [<b>{m.name}</b>, m.dose, m.qty, m.freq, m.times.map(fmt).join(", "),
          <span className="btns"><button className="link" onClick={() => { setMeds(meds.map((x) => (x.id === m.id ? { ...x, qty: x.qty + 30 } : x))); toast("success", `${m.name} refilled (+30 tablets).`); }}>Refill</button>
            <button className="link danger" onClick={() => { setMeds(meds.filter((x) => x.id !== m.id)); toast("success", `${m.name} removed.`); }}>Remove</button></span>])} /></section></div>),
    "Medication Schedule": <section className="card"><div className="card-h"><h3>Today's schedule</h3><button className="btn primary sm" onClick={() => { setRem({ id: doses[0]?.id || "", time: "08:00" }); setRemModal(true); }}>🕒 Set Reminder</button></div>{sched()}</section>,
    Prescriptions: (<div className="grid g4"><section className="card"><h3>Upload prescription</h3><Drop onFile={upload} /></section>
      <section className="card"><h3>Uploaded prescriptions</h3>{files.length ? files.map((f) => <FileRow key={f.id} f={f} />) : <p className="empty">No prescriptions yet.</p>}</section></div>),
    "Medication History": <section className="card"><h3>Medication history</h3><Table head={["Date", "Medicine", "Time", "Status"]} rows={[...doses.filter((d) => d.status !== "Upcoming").map((d) => ["Today", `${d.med.name} ${d.med.dose}`, fmt(d.time), <Pill s={d.status} />]), ...history.map((h) => [h.date, h.med, fmt(h.time), <Pill s={h.status} />])]} /></section>,
    "Adherence Reports": <section className="card center"><h3>Adherence report</h3><div className="adh c"><Donut segs={[{ v: tk, c: "#2f9e44" }, { v: ms, c: "#f59f00" }, { v: pd, c: "#339af0" }]} label={`${pct}%`} /><ul className="legend"><li><i className="d g" />Taken <b>{tk}</b></li><li><i className="d o" />Missed <b>{ms}</b></li><li><i className="d b" />Pending <b>{pd}</b></li></ul></div></section>,
    "My Profile": <form className="card narrow" onSubmit={saveProfile}><h3>My profile</h3><label className="lbl">Full name<input value={prof.name} onChange={(e) => setProf({ ...prof, name: e.target.value })} /></label><label className="lbl">Phone (SMS reminders go here)<input value={prof.phone} onChange={(e) => setProf({ ...prof, phone: e.target.value })} /></label><p className="sub left">✉️ {user.email} · Role: Patient</p><button className="btn primary full">Save changes</button></form>,
    Settings: (<section className="card narrow"><h3>Notification settings</h3>{Object.keys(prefs).map((k) => <label className="switch" key={k}><span>{k} reminders</span><input type="checkbox" checked={prefs[k]} onChange={() => togglePref(k)} /></label>)}
      <label className="lbl">Mark-as-taken window (minutes) before a dose counts as missed<input type="number" min="5" max="120" value={grace} onChange={(e) => { const v = Math.min(120, Math.max(5, +e.target.value || 30)); setGrace(v); store.set("grace", v); }} /></label>
      <button className="btn primary full" onClick={() => (window.location.href = `${API}/auth/google/calendar`)}>📅 Connect Google Calendar</button>
      <p className="sub left">SMS works on cellular signal without mobile internet. Email and Google Calendar need internet.</p></section>),
  };
  const nav = [["Dashboard", "🏠"], ["My Medicines", "💊"], ["Medication Schedule", "🗓️"], ["Prescriptions", "📄"], ["Medication History", "🕘"], ["Adherence Reports", "📊"], ["My Profile", "👤"], ["Settings", "⚙️"]];
  return (<><Shell nav={nav} page={page} setPage={setPage} user={user} onLogout={onLogout} icon="🌸" title={`Hello, ${user.name.split(" ")[0]}! 👋`} sub="Take care, one dose at a time!" bell={{ n: cnt("Pending") + cnt("Missed"), page: "Medication Schedule" }}>{page === "Adherence Reports" ? <AnalyticsPanel /> : pages[page]}</Shell>
    {view && <Modal title={view.name} onClose={() => setView(null)}>{view.pdf ? <iframe title="Prescription" src={view.url} className="pv" /> : <img src={view.url} alt="Prescription" className="pv" />}</Modal>}
    {remModal && <Modal title="Set Reminder" onClose={() => setRemModal(false)}><form onSubmit={setReminder}><select value={rem.id} onChange={(e) => setRem({ ...rem, id: e.target.value })}>{doses.map((d) => <option key={d.id} value={d.id}>{d.med.name} {d.med.dose} – {fmt(d.time)}</option>)}</select>
      <label className="lbl">New time<input type="time" value={rem.time} onChange={(e) => setRem({ ...rem, time: e.target.value })} /></label><button className="btn primary full">Save reminder</button></form></Modal>}</>);
}

/* ---------- CAREGIVER ---------- */
function Caregiver({ user, onLogout, toast }) {
  const [page, setPage] = useState("Dashboard");
  const [pts, setPts] = useState(SEED_PTS), [sel, setSel] = useState(null), [prefs, setPrefs] = useState({ "Missed dose alerts": true, "Refill alerts": true });
  useEffect(() => { api("/caregiver/dashboard").then((r) => { if (r.ok && r.data.patients) setPts(r.data.patients); }); }, []);
  const missed = pts.filter((p) => p.status === "Missed"), takenN = pts.filter((p) => p.status === "Taken").length, refills = pts.filter((p) => p.refill);
  const call = async (p) => {
    const r = await api(`/caregiver/call/${p.id}`, "POST");
    if (r.ok) return toast("success", `Calling your phone now. You will be connected to ${p.name}.`);
    toast("success", `Opening your phone dialer for ${p.name}…`);
    window.location.href = `tel:${p.phone.replace(/\s/g, "")}`;
  };
  const PRow = (p, act) => [<span className="who"><Av n={p.name} /><span><b>{p.name}</b><small>📞 {p.phone}</small></span></span>, p.med, p.time, <Pill s={p.status} />, act];
  const full = (act) => <Table head={["Patient Name", "Medicine", "Schedule", "Status", "Action"]} rows={pts.map((p) => PRow(p, act(p)))} />;
  const view = (p) => <button className="btn ghost sm outline" onClick={() => setSel(p)}>View</button>;
  const pages = {
    Dashboard: (<>
      <div className="stats"><Stat tone="lav" icon="👥" v={pts.length} l="Assigned Patients" s="Patients under your care" /><Stat tone="mint" icon="✅" v={takenN} l="Taken Today" s="On track!" /><Stat tone="pink" icon="❌" v={missed.length} l="Missed Doses" s="Needs attention" /><Stat tone="blue" icon="🧴" v={refills.length} l="Refill Alert" s="Medicine low" /></div>
      <div className="grid g5"><section className="card"><div className="card-h"><h3>👥 My Assigned Patients</h3><button className="chip" onClick={() => setPage("Assigned Patients")}>View All →</button></div>{full(view)}</section>
        <section className="card alert"><div className="card-h"><h3 className="red">🔔 Missed Dose Alert!</h3><span className="bang">!</span></div>
          {missed.length ? missed.slice(0, 1).map((p) => <div key={p.id} className="alert-in"><span className="av xl">{p.name[0]}</span><div><b className="red">{p.name}</b><p>did not take medicine at {p.time}.</p><p className="sub left">📞 {p.phone}</p></div></div>) : <p className="empty">No missed doses right now. 🎉</p>}
          {missed[0] && <button className="btn primary full" onClick={() => call(missed[0])}>📞 Call Patient</button>}</section></div>
      <div className="grid g6"><section className="card"><div className="card-h"><h3>📊 Patient Adherence Overview</h3><span className="chip static">Last 7 Days</span></div><div className="adh"><Donut segs={[{ v: 25, c: "#2f9e44" }, { v: 5, c: "#f59f00" }, { v: 2, c: "#339af0" }]} label="83%" sub="Adherence Rate" /><ul className="legend"><li><i className="d g" />Taken <b>25</b></li><li><i className="d r" />Missed <b>5</b></li><li><i className="d b" />Pending <b>2</b></li></ul></div></section>
        <section className="card"><div className="card-h"><h3>🕒 Upcoming Reminders</h3></div>{pts.slice(0, 3).map((p) => <div className="line" key={p.id}><span className="dot">💊</span><div className="grow"><b>{p.med}</b><small>{p.name} • {p.time}</small></div><span className="chip static">Upcoming</span></div>)}</section>
        <section className="card"><h3>⚡ Quick Actions</h3><div className="quick"><button onClick={() => setPage("Assigned Patients")}>👥<span>View Patients</span></button><button onClick={() => setPage("Refill Alerts")}>🔔<span>Check Alerts</span></button><button onClick={() => setPage("Adherence Reports")}>📊<span>View Reports</span></button><button onClick={() => (missed[0] || pts[0]) && call(missed[0] || pts[0])}>📞<span>Contact Patient</span></button></div></section></div></>),
    "Assigned Patients": <section className="card"><h3>Assigned patients</h3>{full((p) => <span className="btns">{view(p)}<button className="btn primary sm" onClick={() => call(p)}>📞 Call</button></span>)}</section>,
    "Medication Schedule": <section className="card"><h3>Medication schedules</h3>{full(view)}</section>,
    "Adherence Reports": <section className="card"><h3>Adherence by patient</h3>{pts.map((p) => <div className="line" key={p.id}><Av n={p.name} /><b className="grow">{p.name}</b><div className="bar"><i style={{ width: p.status === "Missed" ? "55%" : "90%" }} /></div><small>{p.status === "Missed" ? "55%" : "90%"}</small></div>)}</section>,
    "Refill Alerts": <section className="card"><h3>Refill alerts</h3><Table head={["Patient", "Medicine", "Refill"]} rows={pts.map((p) => [p.name, p.med, p.refill ? <Pill s="Missed" /> : <Pill s="Taken" />])} /></section>,
    "My Profile": <section className="card narrow"><h3>My profile</h3><p><b>{user.name}</b></p><p>✉️ {user.email}</p><p>📞 {user.phone || "—"}</p><p>Role: Caregiver</p></section>,
    Settings: <section className="card narrow"><h3>Alert settings</h3>{Object.keys(prefs).map((k) => <label className="switch" key={k}><span>{k}</span><input type="checkbox" checked={prefs[k]} onChange={() => { setPrefs({ ...prefs, [k]: !prefs[k] }); toast("success", `${k} ${prefs[k] ? "off" : "on"}.`); }} /></label>)}</section>,
  };
  const nav = [["Dashboard", "🏠"], ["Assigned Patients", "👥"], ["Medication Schedule", "🗓️"], ["Adherence Reports", "📊"], ["Refill Alerts", "🔔"], ["My Profile", "👤"], ["Settings", "⚙️"]];
  return (<><Shell nav={nav} page={page} setPage={setPage} user={user} onLogout={onLogout} icon="👥" title={`Welcome, ${user.name.split(" ")[0]}! 👋`} sub="Care for your patients, together." bell={{ n: missed.length + refills.length, page: "Refill Alerts" }}>{pages[page]}</Shell>
    {sel && <Modal title={sel.name} onClose={() => setSel(null)}><p>📞 {sel.phone}</p><p>💊 {sel.med} at {sel.time}</p><p>Status: <Pill s={sel.status} /></p><p>Refill needed: {sel.refill ? "Yes" : "No"}</p><button className="btn primary full" onClick={() => call(sel)}>📞 Call Patient</button></Modal>}</>);
}

/* ---------- ADMIN ---------- */
const smooth = (p) => p.reduce((d, [x, y], i, a) => (i ? `${d} C${(a[i - 1][0] + x) / 2},${a[i - 1][1]} ${(a[i - 1][0] + x) / 2},${y} ${x},${y}` : `M${x},${y}`), "");
function Chart() {
  const W = 520, H = 200, P = 34, S = [["Patients", "#6741d9", [20, 28, 31, 36, 33]], ["Caregivers", "#2f9e44", [11, 17, 21, 26, 23]], ["Alerts", "#339af0", [3, 7, 10, 13, 12]]];
  const pts = (v) => v.map((n, i) => [P + (i * (W - 2 * P)) / (v.length - 1), H - P - (n / 40) * (H - 2 * P)]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="System overview chart (sample data)">
      {[0, 10, 20, 30, 40].map((n) => { const y = H - P - (n / 40) * (H - 2 * P); return <g key={n}><line x1={P} x2={W - P} y1={y} y2={y} className="grid-l" /><text x="6" y={y + 4}>{n}</text></g>; })}
      {["Nov 1", "Nov 8", "Nov 15", "Nov 22", "Nov 30"].map((l, i) => <text key={l} x={P + (i * (W - 2 * P)) / 4} y={H - 8} textAnchor="middle">{l}</text>)}
      {S.map(([n, c, v]) => { const p = pts(v); return <g key={n}><path d={`${smooth(p)} L${W - P},${H - P} L${P},${H - P} Z`} fill={c} opacity=".1" /><path d={smooth(p)} fill="none" stroke={c} strokeWidth="2.5" /></g>; })}
    </svg>
  );
}
function Admin({ user, onLogout, toast, users, setUsers }) {
  const [page, setPage] = useState("Dashboard");
  const [stock, setStock] = useState([{ id: 1, name: "Metformin 500 mg", stock: 120 }, { id: 2, name: "Amlodipine 5 mg", stock: 6 }, { id: 3, name: "Vitamin D3 1000 IU", stock: 8 }]);
  const [alerts, setAlerts] = useState([{ id: 1, type: "Missed Dose", text: "Missed dose alert – Anitha Sharma", ago: "10 min ago" }, { id: 2, type: "Missed Dose", text: "Missed dose alert – Ravi Kumar", ago: "25 min ago" }, { id: 3, type: "Refill", text: "Refill alert – Vitamin D3", ago: "1 hr ago" }, { id: 4, type: "System", text: "Reminder service restarted", ago: "2 hrs ago" }]);
  const [acts, setActs] = useState([{ i: "👥", t: "New patient registered – Bhavitha Vadlamudi", w: "2 min ago" }, { i: "🔗", t: "Patient assigned to caregiver – Ravi Kumar", w: "5 min ago" }, { i: "🔔", t: "Missed dose alert – Anitha Sharma", w: "10 min ago" }, { i: "🧑‍⚕️", t: "New caregiver registered – Priya Reddy", w: "15 min ago" }]);
  const [asg, setAsg] = useState({ patient: "", caregiver: "" }), [q, setQ] = useState(""), [ni, setNi] = useState({ name: "", stock: "" });
  useEffect(() => { api("/admin/dashboard").then((r) => { if (r.ok && r.data.users) setUsers(r.data.users); }); }, []);
  const pts = users.filter((u) => u.role === "Patient"), cgs = users.filter((u) => u.role === "Caregiver");
  const ac = (t) => alerts.filter((a) => a.type === t).length;
  const assign = async (e) => {
    e.preventDefault();
    if (!asg.patient || !asg.caregiver) return toast("error", "Choose a patient and a caregiver.");
    const c = cgs.find((x) => String(x.id) === asg.caregiver), p = pts.find((x) => String(x.id) === asg.patient);
    await api("/admin/assignments", "POST", { patient_id: p.id, caregiver_id: c.id });
    setUsers(users.map((u) => (u.id === p.id ? { ...u, caregiver: c.name } : u)));
    setActs([{ i: "🔗", t: `Patient assigned to caregiver – ${p.name}`, w: "Just now" }, ...acts]); setAsg({ patient: "", caregiver: "" }); toast("success", `${p.name} assigned to ${c.name}.`);
  };
  const quick = [["👥", "Manage Users", "User Management"], ["🔗", "Assign Caregivers", "Caregiver Assignments"], ["📦", "Manage Inventory", "Medicine Inventory"], ["🔔", "View Alerts", "Alerts Log"]];
  const pages = {
    Dashboard: (<div className="admin-grid"><div>
      <div className="stats"><Stat tone="lav" icon="👥" v={pts.length} l="Total Patients" s="Registered patients" /><Stat tone="mint" icon="🧑‍⚕️" v={cgs.length} l="Total Caregivers" s="Registered caregivers" /><Stat tone="blue" icon="🔗" v={pts.filter((p) => p.caregiver).length} l="Assignments" s="Patient-caregiver links" /><Stat tone="peach" icon="🔔" v={alerts.length} l="Total Alerts" s="Pending alerts" /></div>
      <div className="grid g7"><section className="card"><div className="card-h"><h3>📊 System Overview</h3><span className="chip static">Last 30 Days</span></div><div className="legend row"><span><i className="d p" />Patients</span><span><i className="d g" />Caregivers</span><span><i className="d b" />Alerts</span></div><Chart /></section>
        <section className="card"><h3>⚡ Quick Actions</h3><div className="quick">{quick.map(([i, l, p]) => <button key={l} onClick={() => setPage(p)}>{i}<span>{l}</span></button>)}</div></section></div>
      <div className="grid g8"><section className="card"><div className="card-h"><h3>🕒 Recent Activities</h3><button className="chip" onClick={() => setPage("Alerts Log")}>View All →</button></div>{acts.slice(0, 4).map((a, i) => <div className="act" key={i}><span>{a.i}</span><b>{a.t}</b><small>{a.w}</small></div>)}</section>
        <section className="card"><h3>🔔 Alert Summary</h3><div className="adh"><Donut segs={[{ v: ac("Missed Dose"), c: "#6741d9" }, { v: ac("Refill"), c: "#f59f00" }, { v: ac("System"), c: "#339af0" }]} label={String(alerts.length)} sub="Alerts" /><ul className="legend"><li><i className="d p" />Missed Dose Alerts <b>{ac("Missed Dose")}</b></li><li><i className="d o" />Refill Alerts <b>{ac("Refill")}</b></li><li><i className="d b" />System Alerts <b>{ac("System")}</b></li></ul></div></section></div></div>
      <aside className="banner"><div className="b-art">👩‍⚕️</div><p className="script">Together for<br />a Healthier Tomorrow</p><div className="b-card">🛡️<b>PillSync</b><span>Your Health,<br />Our Priority ♥</span></div></aside></div>),
    "User Management": <section className="card"><div className="card-h"><h3>All users</h3><input className="search" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Table head={["Name", "Role", "Email", "Phone", ""]} rows={users.filter((u) => (u.name + u.email).toLowerCase().includes(q.toLowerCase())).map((u) => [<span className="who"><Av n={u.name} /><b>{u.name}</b></span>, u.role, u.email, u.phone, <button className="link danger" onClick={async () => { if (!window.confirm(`Delete ${u.name}?`)) return; await api(`/admin/users/${u.id}`, "DELETE"); setUsers(users.filter((x) => x.id !== u.id)); toast("success", `${u.name} removed.`); }}>Delete</button>])} /></section>,
    "Caregiver Assignments": (<div className="grid g4"><form className="card" onSubmit={assign}><h3>Assign patient to caregiver</h3>
      <select value={asg.patient} onChange={(e) => setAsg({ ...asg, patient: e.target.value })}><option value="">Select patient</option>{pts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <select value={asg.caregiver} onChange={(e) => setAsg({ ...asg, caregiver: e.target.value })}><option value="">Select caregiver</option>{cgs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="btn primary full">Assign</button></form>
      <section className="card"><h3>Current assignments</h3><Table head={["Patient", "Caregiver"]} rows={pts.map((p) => [p.name, p.caregiver || "Not assigned"])} /></section></div>),
    "Medicine Inventory": (<div className="grid g4"><form className="card" onSubmit={(e) => { e.preventDefault(); if (!ni.name.trim() || ni.stock === "" || Number(ni.stock) < 0) return toast("error", "Enter medicine name and stock."); setStock([...stock, { id: Date.now(), name: ni.name.trim(), stock: Number(ni.stock) }]); setNi({ name: "", stock: "" }); toast("success", "Medicine added to inventory."); }}><h3>Add medicine</h3>
      <input placeholder="Medicine name and strength" value={ni.name} onChange={(e) => setNi({ ...ni, name: e.target.value })} /><input type="number" min="0" placeholder="Stock (tablets)" value={ni.stock} onChange={(e) => setNi({ ...ni, stock: e.target.value })} /><button className="btn primary full">Add</button></form>
      <section className="card"><h3>Medicine inventory</h3><Table head={["Medicine", "Stock", "Status", ""]} rows={stock.map((s) => [s.name, s.stock, <span className={`stock ${s.stock < 10 ? "low" : "good"}`}>{s.stock < 10 ? "⚠ Low Stock" : "Good"}</span>, <span className="btns"><button className="link" onClick={() => { setStock(stock.map((x) => (x.id === s.id ? { ...x, stock: x.stock + 30 } : x))); toast("success", `Restocked ${s.name} (+30).`); }}>Restock +30</button><button className="link danger" onClick={() => setStock(stock.filter((x) => x.id !== s.id))}>Remove</button></span>])} /></section></div>),
    "Alerts Log": <section className="card"><h3>Alerts log</h3><Table head={["Type", "Details", "When", ""]} rows={alerts.map((a) => [a.type, a.text, a.ago, <button className="link" onClick={() => { setAlerts(alerts.filter((x) => x.id !== a.id)); toast("success", "Alert dismissed."); }}>Dismiss</button>])} /></section>,
    Settings: <section className="card narrow"><h3>System settings</h3><label className="switch"><span>Email reminders</span><input type="checkbox" defaultChecked /></label><label className="switch"><span>SMS reminders</span><input type="checkbox" defaultChecked /></label><label className="switch"><span>Google Calendar sync</span><input type="checkbox" defaultChecked /></label></section>,
  };
  const nav = [["Dashboard", "🏠"], ["User Management", "👥"], ["Caregiver Assignments", "🔗"], ["Medicine Inventory", "📦"], ["Alerts Log", "🔔"], ["Settings", "⚙️"]];
  return <Shell nav={nav} page={page} setPage={setPage} user={user} onLogout={onLogout} icon="🛡️" title="Admin Dashboard" sub="Manage users, monitor activity, and ensure better care." bell={{ n: alerts.length, page: "Alerts Log" }}>{pages[page]}</Shell>;
}

/* ---------- ROOT: role-based routing ---------- */
export default function App() {
  const [users, setUsers] = useState(SEED_USERS), [user, setUser] = useState(() => store.get("user", null)), [t, setT] = useState(null);
  const toast = (kind, msg) => { setT({ kind, msg }); setTimeout(() => setT(null), 4000); };
  const login = (u, demo) => { store.set("user", u); setUser(u); toast("success", demo ? `Welcome, ${u.name}! (demo mode: backend not reachable)` : `Welcome, ${u.name}!`); };
  const logout = () => { store.del("user"); store.del("token"); setUser(null); toast("success", "You have been logged out."); };
  const c = { user, onLogout: logout, toast };
  return (
    <>
      {!user && <Auth users={users} setUsers={setUsers} onLogin={login} toast={toast} />}
      {user?.role === "Patient" && <Patient {...c} />}
      {user?.role === "Caregiver" && <Caregiver {...c} />}
      {user?.role === "Admin" && <Admin {...c} users={users} setUsers={setUsers} />}
      {t && <div className={`toast ${t.kind}`} role="status">{t.msg}</div>}
    </>
  );
}