import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { HeartHandshake, Pill, User } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "patient",
    contact_number: "",
    date_of_birth: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
        contact_number: form.contact_number,
      };
      if (form.role === "patient" && form.date_of_birth) {
        payload.date_of_birth = form.date_of_birth;
      }
      const user = await register(payload);
      navigate(user.role === "caregiver" ? "/caregiver" : "/patient");
    } catch (err) {
      setError(err.message || "Registration failed. Please verify your details.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ maxWidth: 500 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <div className="brand-icon">
            <Pill size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: "1.4rem", fontWeight: 700 }}>Create PillSync Account</h1>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              Register as a Patient or Caregiver
            </p>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <label style={{ display: "block", marginBottom: 8 }}>Account Type</label>
          <div className="role-selector">
            <button
              type="button"
              className={`role-pill ${form.role === "patient" ? "active" : ""}`}
              onClick={() => setForm((f) => ({ ...f, role: "patient" }))}
            >
              <User size={17} /> Patient
            </button>
            <button
              type="button"
              className={`role-pill ${form.role === "caregiver" ? "active" : ""}`}
              onClick={() => setForm((f) => ({ ...f, role: "caregiver" }))}
            >
              <HeartHandshake size={17} /> Caregiver
            </button>
          </div>

          <div className="form-group">
            <label htmlFor="reg-name">Full Name</label>
            <input
              id="reg-name"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Aarav Sharma"
            />
          </div>

          <div className="form-group">
            <label htmlFor="reg-email">Email Address</label>
            <input
              id="reg-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="name@example.com"
            />
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="reg-contact">Contact Number</label>
              <input
                id="reg-contact"
                required
                value={form.contact_number}
                onChange={(e) => setForm((f) => ({ ...f, contact_number: e.target.value }))}
                placeholder="+91 9876543210"
              />
            </div>

            {form.role === "patient" && (
              <div className="form-group">
                <label htmlFor="reg-dob">Date of Birth</label>
                <input
                  id="reg-dob"
                  type="date"
                  value={form.date_of_birth}
                  onChange={(e) => setForm((f) => ({ ...f, date_of_birth: e.target.value }))}
                />
              </div>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="reg-password">Password (minimum 8 characters)</label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder="Create a strong password"
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <div style={{ marginTop: 18, textAlign: "center", fontSize: "0.88rem", color: "var(--text-muted)" }}>
          Already registered?{" "}
          <Link to="/login" style={{ color: "var(--primary)", fontWeight: 600 }}>
            Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
