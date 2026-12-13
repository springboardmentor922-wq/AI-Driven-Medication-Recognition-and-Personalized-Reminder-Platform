
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  ShieldCheck,
  HeartPulse,
  Eye,
  EyeOff,
  ArrowRight,
  Pill,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await login({ email, password });

      const role = data.user?.role;

      if (role === "patient") {
        navigate("/patient/dashboard");
      } else if (role === "caregiver") {
        navigate("/caregiver/dashboard");
      } else if (role === "admin") {
        navigate("/admin/dashboard");
      } else {
        setError("Invalid user role received.");
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Login failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-showcase">
        <div className="auth-brand">
          <div className="auth-brand-icon">
            <Activity size={25} />
          </div>
          <span>PillSync</span>
        </div>

        <div className="auth-showcase-content">
          <span className="auth-eyebrow">
            SMARTER HEALTHCARE MANAGEMENT
          </span>

          <h1>
            Your health journey,
            <br />
            <span>connected.</span>
          </h1>

          <p>
            A unified healthcare platform designed to connect
            patients and caregivers through better medication
            management and personalized care.
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature-item">
              <div className="auth-feature-icon">
                <HeartPulse size={20} />
              </div>
              <div>
                <strong>Patient-focused care</strong>
                <span>Manage your healthcare profile.</span>
              </div>
            </div>

            <div className="auth-feature-item">
              <div className="auth-feature-icon">
                <Pill size={20} />
              </div>
              <div>
                <strong>Medication management</strong>
                <span>Keep your medication details organized.</span>
              </div>
            </div>

            <div className="auth-feature-item">
              <div className="auth-feature-icon">
                <ShieldCheck size={20} />
              </div>
              <div>
                <strong>Role-based access</strong>
                <span>Dedicated access for patients, caregivers and admins.</span>
              </div>
            </div>
          </div>
        </div>

        <div className="auth-showcase-footer">
          AI-Driven Medication Recognition and Personalized Reminder Platform
        </div>
      </div>

      <div className="auth-form-side">
        <div className="auth-mobile-brand">
          <div className="auth-brand-icon">
            <Activity size={23} />
          </div>
          <span>PillSync</span>
        </div>

        <div className="auth-form-wrapper">
          <div className="auth-form-heading">
            <span className="auth-form-label">WELCOME BACK</span>
            <h2>Sign in to PillSync</h2>
            <p>
              Enter your account details to access your dashboard.
            </p>
          </div>

          {error && (
            <div className="auth-error-message">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="modern-auth-form">
            <div className="auth-input-group">
              <label htmlFor="login-email">Email Address</label>
              <input
                id="login-email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="auth-input-group">
              <label htmlFor="login-password">Password</label>

              <div className="auth-password-wrapper">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="auth-submit-button"
              disabled={loading}
            >
              {loading ? (
                "Signing in..."
              ) : (
                <>
                  Sign In
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="auth-footer">
            Don't have an account?
            <Link to="/register">Create Account</Link>
          </div>

          <div className="auth-security-note">
            <ShieldCheck size={16} />
            Secure access to your healthcare account
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;
