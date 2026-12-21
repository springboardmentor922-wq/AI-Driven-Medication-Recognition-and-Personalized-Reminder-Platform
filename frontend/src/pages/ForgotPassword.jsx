
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Mail, ShieldCheck, LockKeyhole, CheckCircle } from "lucide-react";
import api from "../api/client";
import "./ForgotPassword.css";

export default function ForgotPassword() {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const requestOTP = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      await api.post("/auth/password-reset/request-otp/", {
        email: email.trim()
      });

      setStep(2);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to send OTP. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    setBusy(true);

    try {
      await api.post("/auth/password-reset/confirm/", {
        email: email.trim(),
        otp: otp.trim(),
        new_password: password
      });

      setSuccess(true);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        Array.isArray(detail)
          ? detail.join(" ")
          : detail || "Password reset failed. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="forgot-page">
      <section className="forgot-card">

        <Link to="/login" className="forgot-back">
          <ArrowLeft size={17} />
          Back to Sign In
        </Link>

        <div className="forgot-icon">
          {step === 1 ? <Mail size={28} /> : <ShieldCheck size={28} />}
        </div>

        <h1>{step === 1 ? "Forgot Password?" : "Reset Your Password"}</h1>

        <p className="forgot-description">
          {step === 1
            ? "Enter your registered email address. We'll send you a verification code."
            : "Enter the OTP sent to your email and choose a new password."}
        </p>

        {step === 1 ? (
          <form onSubmit={requestOTP}>
            <label>Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />

            {error && <p className="forgot-error">{error}</p>}

            <button type="submit" disabled={busy}>
              {busy ? "Sending OTP..." : "Send Verification OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={resetPassword}>
            <label>Email Address</label>
            <input value={email} disabled />

            <label>6-Digit OTP</label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) =>
                setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="Enter OTP"
              required
            />

            <label>New Password</label>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter new password"
              required
            />

            <label>Confirm New Password</label>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              required
            />

            {error && <p className="forgot-error">{error}</p>}

            <button type="submit" disabled={busy}>
              {busy ? "Resetting Password..." : "Reset Password"}
            </button>
          </form>
        )}

        {step === 2 && (
          <button
            type="button"
            className="forgot-resend"
            disabled={busy}
            onClick={requestOTP}
          >
            Resend OTP
          </button>
        )}

      </section>

      {success && (
        <div className="forgot-overlay">
          <div className="forgot-success">
            <CheckCircle size={55} />
            <h2>Password Reset Successful!</h2>
            <p>Your PillSync password has been updated successfully.</p>
            <button onClick={() => navigate("/login")}>
              Continue to Sign In
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
