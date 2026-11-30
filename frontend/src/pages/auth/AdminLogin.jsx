import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export default function AdminLogin() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login({ email, password, role: "admin" });
      navigate("/admin");
    } catch (err) {
      setError(err.message || "Administrator authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <div className="brand-icon">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: "1.35rem", fontWeight: 700 }}>Administrator Portal</h1>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              Restricted access for system provisioning and assignments
            </p>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="admin-email">Administrator Email</label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Verifying..." : "Sign In as Administrator"}
          </button>
        </form>

        <div style={{ marginTop: 18, textAlign: "center", fontSize: "0.85rem" }}>
          <Link to="/login" style={{ color: "var(--primary)", fontWeight: 600 }}>
            Return to Patient / Caregiver Login
          </Link>
        </div>
      </div>
    </div>
  );
}
