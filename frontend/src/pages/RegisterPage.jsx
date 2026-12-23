import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthFrame from "../components/AuthFrame";
import Icon from "../components/Icon";
import PasswordField from "../components/PasswordField";

function messageFrom(error) {
  const detail = error.response?.data?.detail;
  return Array.isArray(detail)
    ? detail.map((item) => item.msg).join(", ")
    : detail || "Unable to connect. Please try again.";
}

export default function RegisterPage() {
  const { register, token } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "patient",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (token) return <Navigate to="/dashboard" replace />;

  function update(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await register(form);
      navigate("/dashboard", { replace: true });
    } catch (requestError) {
      setError(messageFrom(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFrame>
      <main className="auth-card auth-card-register">
        <div className="auth-form-kicker">
          <span className="auth-form-icon"><Icon name="capsule" size={19} /></span>
          <p className="eyebrow">GET STARTED</p>
        </div>
        <h1>Create Your Account</h1>
        <p className="intro">Personalized medication care starts here.</p>
        <form className="form-stack" onSubmit={handleSubmit}>
          <label className="auth-field">
            <span>Full Name</span>
            <span className="auth-input-wrap">
              <Icon name="user" size={18} />
              <input
                name="full_name"
                autoComplete="name"
                placeholder="Enter your full name"
                minLength="2"
                maxLength="100"
                required
                value={form.full_name}
                onChange={update}
              />
            </span>
          </label>
          <label className="auth-field">
            <span>Email Address</span>
            <span className="auth-input-wrap">
              <Icon name="mail" size={18} />
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="Enter your email address"
                required
                value={form.email}
                onChange={update}
              />
            </span>
          </label>
          <PasswordField
            label="Password"
            autoComplete="new-password"
            placeholder="Create a password"
            minLength="8"
            maxLength="128"
            value={form.password}
            onChange={(event) =>
              setForm({ ...form, password: event.target.value })
            }
          />
          <label className="auth-field">
            <span>I am joining as a</span>
            <select name="role" value={form.role} onChange={update}>
              <option value="patient">Patient</option>
              <option value="caregiver">Caregiver</option>
            </select>
          </label>
          {error && <p className="error-message" role="alert">{error}</p>}
          <button className="button-primary auth-submit" disabled={submitting}>
            {submitting ? "Creating account…" : "Create Account"}
            {!submitting && <Icon name="arrowUpRight" size={18} />}
          </button>
        </form>
        <p className="form-footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </main>
    </AuthFrame>
  );
}
