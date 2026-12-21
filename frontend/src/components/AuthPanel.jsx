
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  UserRound,
  HeartHandshake,
  ShieldCheck 
} from "lucide-react";
import { Link } from "react-router-dom";
import { login, register, googleLogin } from "../api/client";

const GOOGLE_SCRIPT_ID = "google-identity-services";

export default function AuthPanel({
  mode = "login",
  onAuthenticated
}) {
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "patient",
    phone_number: "",
    relationship: "",
    admin_invitation_code: "",
  });

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const googleButtonRef = useRef(null);

  const isRegister = mode === "register";

  function update(e) {
    setForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value
    }));
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      if (isRegister) {
        const payload = {
  name: form.name,
  email: form.email,
  password: form.password,
  role: form.role,
  phone_number: form.phone_number,

  ...(form.role === "caregiver"
    ? { relationship: form.relationship }
    : {}),

  ...(form.role === "admin"
    ? {
        admin_invitation_code:
          form.admin_invitation_code.trim().toUpperCase(),
      }
    : {}),
};

        await register(payload);
      }

      const data = await login(form.email, form.password);

      onAuthenticated(data.user);

    } catch (err) {
      const response = err.response?.data;

      setError(
        typeof response === "string"
          ? response
          : response?.detail ||
            JSON.stringify(
              response || "Unable to connect to the server."
            )
      );

    } finally {
      setBusy(false);
    }
  }

  // =====================================================
  // GOOGLE SIGN-IN
  // =====================================================

  useEffect(() => {
    if (isRegister) return;

    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

    if (!clientId) {
      setError(
        "Google Sign-In is not configured. Please contact support."
      );
      return;
    }

    let cancelled = false;

    const initializeGoogleSignIn = () => {
      if (
        cancelled ||
        !window.google?.accounts?.id ||
        !googleButtonRef.current
      ) {
        return;
      }

      window.google.accounts.id.initialize({
        client_id: clientId,

        callback: async (response) => {
          if (!response?.credential) {
            setError("Google did not return a valid credential.");
            return;
          }

          setError("");
          setBusy(true);

          try {
            const data = await googleLogin(
              response.credential
            );

            onAuthenticated(data.user);

          } catch (err) {
            const responseData = err.response?.data;

            setError(
              responseData?.detail ||
              "Google Sign-In failed. Please try again."
            );

          } finally {
            setBusy(false);
          }
        },

        auto_select: false,
        cancel_on_tap_outside: true
      });

      googleButtonRef.current.innerHTML = "";

      window.google.accounts.id.renderButton(
        googleButtonRef.current,
        {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          logo_alignment: "center",
          width: 320
        }
      );
    };

    let script = document.getElementById(GOOGLE_SCRIPT_ID);

    if (window.google?.accounts?.id) {
      initializeGoogleSignIn();

    } else if (script) {
      script.addEventListener(
        "load",
        initializeGoogleSignIn
      );

      script.addEventListener(
        "error",
        () => {
          if (!cancelled) {
            setError("Unable to load Google Sign-In.");
          }
        }
      );

    } else {
      script = document.createElement("script");

      script.id = GOOGLE_SCRIPT_ID;
      script.src =
        "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;

      script.onload = initializeGoogleSignIn;

      script.onerror = () => {
        if (!cancelled) {
          setError("Unable to load Google Sign-In.");
        }
      };

      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;

      if (script) {
        script.removeEventListener(
          "load",
          initializeGoogleSignIn
        );
      }
    };

  }, [isRegister, onAuthenticated]);

  return (
    <main className="auth-page">
      <div className="auth-wrapper">

        <Link to="/" className="brand auth-brand">
          <span className="brand-icon">
            <Activity size={22} />
          </span>
          PillSync
        </Link>

        <section className="auth-card">

          <Link to="/" className="back-link">
            <ArrowLeft size={16} />
            Back to home
          </Link>

          <h1>
            {isRegister
              ? "Create your account"
              : "Welcome back"}
          </h1>

          <p className="auth-subtitle">
            {isRegister
              ? "Join PillSync and organize your medication management."
              : "Sign in to manage your medicines and reminders."}
          </p>

          <form onSubmit={submit} className="auth-form">

            {isRegister && (
              <>
                <label>I am registering as</label>

                <div className="role-selector">

                  <button
                    type="button"
                    className={
                      form.role === "patient"
                        ? "role-option selected"
                        : "role-option"
                    }
                    onClick={() =>
                      setForm({
                        ...form,
                        role: "patient"
                      })
                    }
                  >
                    <UserRound size={19} />
                    Patient
                  </button>

                  <button
                    type="button"
                    className={
                      form.role === "caregiver"
                        ? "role-option selected"
                        : "role-option"
                    }
                    onClick={() =>
                      setForm({
                        ...form,
                        role: "caregiver"
                      })
                    }
                  >
                    <HeartHandshake size={19} />
                    Caregiver
                  </button>
                  <button
  type="button"
  className={
    form.role === "admin"
      ? "role-option selected"
      : "role-option"
  }
  onClick={() =>
    setForm({
      ...form,
      role: "admin"
    })
  }
>
  <ShieldCheck size={19} />
  Admin
</button>
                   
                </div>

                <label htmlFor="name">Full name</label>

                <input
                  id="name"
                  className="auth-input"
                  name="name"
                  placeholder="Enter your full name"
                  value={form.name}
                  onChange={update}
                  required
                />

                <label htmlFor="phone_number">
                  Mobile number (optional)
                </label>

                <input
                  id="phone_number"
                  className="auth-input"
                  name="phone_number"
                  placeholder="Enter mobile number"
                  value={form.phone_number}
                  onChange={update}
                />

                {form.role === "caregiver" && (
                  <>
                    <label htmlFor="relationship">
                      Relationship (optional)
                    </label>

                    <input
                      id="relationship"
                      className="auth-input"
                      name="relationship"
                      placeholder="e.g. Family member"
                      value={form.relationship}
                      onChange={update}
                    />
                  </>
                )}
                {form.role === "admin" && (
  <>
    <label htmlFor="admin_invitation_code">
      Admin invitation code
    </label>

    <input
      id="admin_invitation_code"
      className="auth-input"
      name="admin_invitation_code"
      placeholder="Enter admin invitation code"
      value={form.admin_invitation_code || ""}
      onChange={update}
      required
    />
  </>
)}
              </>
            )}
            
            <label htmlFor="email">Email address</label>

            <input
              id="email"
              className="auth-input"
              type="email"
              name="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={update}
              required
            />
            {form.role === "admin" && (
  <div className="auth-field">
    <label htmlFor="admin_invitation_code">
      Admin Activation Code
    </label>

    <input
      id="admin_invitation_code"
      className="auth-input"
      type="text"
      name="admin_invitation_code"
      placeholder="Enter the code received by email"
      value={form.admin_invitation_code}
      onChange={update}
      autoComplete="one-time-code"
      required
    />

    <p className="auth-helper-text">
      Enter the activation code sent to your registered email address
      by an existing PillSync administrator.
    </p>
  </div>
)}
            <label htmlFor="password">Password</label>

            <input
              id="password"
              className="auth-input"
              type="password"
              name="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={update}
              minLength={8}
              required
            />
            {!isRegister && (
  <div className="forgot-password-row">
    <Link to="/forgot-password">
      Forgot password?
    </Link>
  </div>
)}
            
            {error && (
              <div className="auth-error">
                {error}
              </div>
            )}

            <button
              className="auth-submit"
              disabled={busy}
            >
              {busy
                ? "Please wait..."
                : isRegister
                  ? "Create account"
                  : "Sign in"}
            </button>

          </form>

          <p className="auth-switch">
            {isRegister
              ? "Already have an account?"
              : "New to PillSync?"}{" "}

            <Link to={isRegister ? "/login" : "/register"}>
              {isRegister
                ? "Sign in"
                : "Create an account"}
            </Link>
          </p>

          {/* Google Sign-In appears only on login page */}
          {!isRegister && (
            <div className="google-signin-section">

              <div
  ref={googleButtonRef}
  className="google-signin-button"
  style={{
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    margin: "18px auto 0"
  }}
/>

            </div>
          )}

        </section>

        <p className="auth-disclaimer">
          PillSync supports medication organization and does not
          provide medical diagnosis or treatment recommendations.
        </p>

      </div>
    </main>
  );
}
