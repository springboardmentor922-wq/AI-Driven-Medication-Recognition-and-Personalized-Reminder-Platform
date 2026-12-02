import { useState, useEffect } from "react";
import "./App.css";

const API = "http://localhost:8000";
const box = { display: "block", width: "100%", marginBottom: 10, padding: 8 };
const wrap = { maxWidth: 380, margin: "40px auto", fontFamily: "sans-serif" };

function Register({ goLogin }) {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "patient",
  });
  const [message, setMessage] = useState("");

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async () => {
    setMessage("");
    try {
      const res = await fetch(`${API}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage("Registered successfully! You can login now.");
      } else {
        setMessage(
          typeof data.detail === "string"
            ? data.detail
            : "Please check your details (valid email required)."
        );
      }
    } catch (err) {
      setMessage("Cannot reach server. Is the backend running?");
    }
  };

  return (
    <div style={wrap}>
      <h2>PillSync - Register</h2>
      <input name="full_name" placeholder="Full name" value={form.full_name} onChange={handleChange} style={box} />
      <input name="email" placeholder="Email" value={form.email} onChange={handleChange} style={box} />
      <input name="password" type="password" placeholder="Password" value={form.password} onChange={handleChange} style={box} />
      <select name="role" value={form.role} onChange={handleChange} style={box}>
        <option value="patient">Patient</option>
        <option value="caregiver">Caregiver</option>
      </select>
      <button onClick={handleSubmit} style={{ padding: "8px 16px" }}>Register</button>
      {message && <p style={{ marginTop: 12 }}>{message}</p>}
      <p style={{ marginTop: 20 }}>
        Already have an account?{" "}
        <button onClick={goLogin}>Go to Login</button>
      </p>
    </div>
  );
}

function Login({ goRegister, onLogin }) {
  const [form, setForm] = useState({ email: "", password: "" });
  const [message, setMessage] = useState("");

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async () => {
    setMessage("");
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem("token", data.access_token);
        onLogin();
      } else {
        setMessage(
          typeof data.detail === "string" ? data.detail : "Please check your details."
        );
      }
    } catch (err) {
      setMessage("Cannot reach server. Is the backend running?");
    }
  };

  return (
    <div style={wrap}>
      <h2>PillSync - Login</h2>
      <input name="email" placeholder="Email" value={form.email} onChange={handleChange} style={box} />
      <input name="password" type="password" placeholder="Password" value={form.password} onChange={handleChange} style={box} />
      <button onClick={handleSubmit} style={{ padding: "8px 16px" }}>Login</button>
      {message && <p style={{ marginTop: 12, color: "red" }}>{message}</p>}
      <p style={{ marginTop: 20 }}>
        New user? <button onClick={goRegister}>Go to Register</button>
      </p>
    </div>
  );
}

function Profile({ onLogout }) {
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`${API}/me`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        });
        if (res.status === 401) {
          onLogout();
          return;
        }
        setMe(await res.json());
      } catch (err) {
        setError("Cannot reach server. Is the backend running?");
      }
    };
    load();
  }, []);

  return (
    <div style={wrap}>
      <h2>PillSync - My Profile</h2>
      {error && <p style={{ color: "red" }}>{error}</p>}
      {me && (
        <div>
          <p><b>Name:</b> {me.full_name}</p>
          <p><b>Email:</b> {me.email}</p>
          <p><b>Role:</b> {me.role}</p>
          <p><b>Phone:</b> {me.phone || "-"}</p>
          <p><b>Gender:</b> {me.gender || "-"}</p>
        </div>
      )}
      <button onClick={onLogout} style={{ padding: "8px 16px", marginTop: 12 }}>
        Logout
      </button>
    </div>
  );
}

function App() {
  const [page, setPage] = useState(
    localStorage.getItem("token") ? "profile" : "login"
  );

  const logout = () => {
    localStorage.removeItem("token");
    setPage("login");
  };

  if (page === "register")
    return <Register goLogin={() => setPage("login")} />;
  if (page === "profile") return <Profile onLogout={logout} />;
  return (
    <Login goRegister={() => setPage("register")} onLogin={() => setPage("profile")} />
  );
}

export default App;