import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { HeartHandshake, Pill, User } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState("patient");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login({ email, password, role });
      navigate(user.role === "caregiver" ? "/caregiver" : "/patient");
    } catch (err) {
      setError(err.message || "Unable to log in. Check your role, email, and password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 22 }}>
          <div className="brand-icon">
            <Pill size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: "1.4rem", fontWeight: 700 }}>PillSync Login</h1>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              Sign in to manage schedules, stock, and adherence
            </p>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <label style={{ display: "block", marginBottom: 8 }}>Select your role</label>
          <div className="role-selector">
            <button
              type="button"
              className={`role-pill ${role === "patient" ? "active" : ""}`}
              onClick={() => setRole("patient")}
            >
              <User size={17} /> Patient
            </button>
            <button
              type="button"
              className={`role-pill ${role === "caregiver" ? "active" : ""}`}
              onClick={() => setRole("caregiver")}
            >
              <HeartHandshake size={17} /> Caregiver
            </button>
          </div>

          <div className="form-group">
            <label htmlFor="email">Registered Email Address</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: 6 }}
            disabled={submitting}
          >
            {submitting ? "Signing in..." : `Login as ${role === "patient" ? "Patient" : "Caregiver"}`}
          </button>
        </form>

        <div style={{ marginTop: 20, textAlign: "center", fontSize: "0.88rem", color: "var(--text-muted)" }}>
          Don&apos;t have an account?{" "}
          <Link to="/register" style={{ color: "var(--primary)", fontWeight: 600 }}>
            Register here
          </Link>
          <div style={{ marginTop: 10 }}>
            <Link to="/admin-login" style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>
              System Administrator Portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
