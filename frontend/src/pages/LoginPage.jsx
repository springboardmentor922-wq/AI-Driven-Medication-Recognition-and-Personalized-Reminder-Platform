import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthFrame from "../components/AuthFrame";
import Icon from "../components/Icon";
import PasswordField from "../components/PasswordField";

function messageFrom(error) {
  return error.response?.data?.detail || "Unable to connect. Please try again.";
}

export default function LoginPage() {
  const { login, token } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (token) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/dashboard", { replace: true });
    } catch (requestError) {
      setError(messageFrom(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFrame>
      <main className="auth-card">
        <div className="auth-form-kicker">
          <span className="auth-form-icon"><Icon name="user" size={19} /></span>
          <p className="eyebrow">WELCOME BACK</p>
        </div>
        <h1>Welcome Back!</h1>
        <p className="intro">Sign in to continue your healthcare journey.</p>
        <form className="form-stack" onSubmit={handleSubmit}>
          <label className="auth-field">
            <span>Email Address</span>
            <span className="auth-input-wrap">
              <Icon name="mail" size={18} />
              <input
                type="email"
                autoComplete="email"
                placeholder="Enter your email address"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </span>
          </label>
          <PasswordField
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error && <p className="error-message" role="alert">{error}</p>}
          <button className="button-primary auth-submit" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign In"}
            {!submitting && <Icon name="arrowUpRight" size={18} />}
          </button>
        </form>
        <p className="form-footer">
          New to PillSync? <Link to="/register">Create an account</Link>
        </p>
      </main>
    </AuthFrame>
  );
}
