
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  ShieldCheck,
  HeartPulse,
  Eye,
  EyeOff,
  ArrowRight,
  UserPlus,
  Users,
} from "lucide-react";

import { registerUser } from "../services/authService";

function Register() {
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "patient",
  });

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      await registerUser(formData);

      setSuccess("Registration successful. Please sign in.");

      setTimeout(() => navigate("/login"), 1500);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      {/* Left Information Panel */}
      <div className="auth-showcase">
        <div className="auth-brand">
          <div className="auth-brand-icon">
            <Activity size={25} />
          </div>
          <span>PillSync</span>
        </div>

        <div className="auth-showcase-content">
          <span className="auth-eyebrow">
            JOIN THE PILLSYNC COMMUNITY
          </span>

          <h1>
            Better care
            <br />
            starts with <span>connection.</span>
          </h1>

          <p>
            Create your PillSync account and access a connected
            healthcare platform designed to support patients
            and caregivers.
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature-item">
              <div className="auth-feature-icon">
                <HeartPulse size={20} />
              </div>
              <div>
                <strong>For Patients</strong>
                <span>Manage your profile and medication information.</span>
              </div>
            </div>

            <div className="auth-feature-item">
              <div className="auth-feature-icon">
                <Users size={20} />
              </div>
              <div>
                <strong>For Caregivers</strong>
                <span>Access information for assigned patients.</span>
              </div>
            </div>

            <div className="auth-feature-item">
              <div className="auth-feature-icon">
                <ShieldCheck size={20} />
              </div>
              <div>
                <strong>Secure account access</strong>
                <span>Role-based access to your account.</span>
              </div>
            </div>
          </div>
        </div>

        <div className="auth-showcase-footer">
          AI-Driven Medication Recognition and Personalized Reminder Platform
        </div>
      </div>

      {/* Registration Form */}
      <div className="auth-form-side">
        <div className="auth-mobile-brand">
          <div className="auth-brand-icon">
            <Activity size={23} />
          </div>
          <span>PillSync</span>
        </div>

        <div className="auth-form-wrapper register-form-wrapper">
          <div className="auth-form-heading">
            <span className="auth-form-label">
              GET STARTED
            </span>

            <h2>Create your account</h2>

            <p>
              Fill in your details to join PillSync.
            </p>
          </div>

          {error && (
            <div className="auth-error-message">
              {error}
            </div>
          )}

          {success && (
            <div className="auth-success-message">
              <ShieldCheck size={17} />
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="modern-auth-form">
            <div className="auth-input-group">
              <label htmlFor="register-name">
                Full Name
              </label>

              <input
                id="register-name"
                type="text"
                name="full_name"
                placeholder="Enter your full name"
                value={formData.full_name}
                onChange={handleChange}
                autoComplete="name"
                required
              />
            </div>

            <div className="auth-input-group">
              <label htmlFor="register-email">
                Email Address
              </label>

              <input
                id="register-email"
                type="email"
                name="email"
                placeholder="Enter your email"
                value={formData.email}
                onChange={handleChange}
                autoComplete="email"
                required
              />
            </div>

            <div className="auth-input-group">
              <label htmlFor="register-password">
                Password
              </label>

              <div className="auth-password-wrapper">
                <input
                  id="register-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="Create a password"
                  value={formData.password}
                  onChange={handleChange}
                  autoComplete="new-password"
                  minLength={8}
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

              <span className="auth-input-hint">
                Password must contain at least 8 characters.
              </span>
            </div>

            <div className="auth-input-group">
              <label htmlFor="register-role">
                Account Type
              </label>

              <div className="auth-role-select-wrapper">
                <UserPlus size={18} />

                <select
                  id="register-role"
                  name="role"
                  value={formData.role}
                  onChange={handleChange}
                >
                  <option value="patient">Patient</option>
                  <option value="caregiver">Caregiver</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="auth-submit-button"
              disabled={loading}
            >
              {loading ? (
                "Creating Account..."
              ) : (
                <>
                  Create Account
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="auth-footer">
            Already have an account?
            <Link to="/login">Sign In</Link>
          </div>

          <div className="auth-security-note">
            <ShieldCheck size={16} />
            Your account is protected by role-based access
          </div>
        </div>
      </div>
    </div>
  );
}

export default Register;
