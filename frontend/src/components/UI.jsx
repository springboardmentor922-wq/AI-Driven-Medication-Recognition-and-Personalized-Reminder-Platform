import { useState } from "react";

export function Brand({ inverse = false }) {
  return <span className={`brand ${inverse ? "brand-inverse" : ""}`}><span className="brand-mark">+</span> pill<span>sync</span></span>;
}

export function Button({ children, variant = "primary", className = "", ...props }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>;
}

export function Card({ children, className = "" }) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function Notice({ children, kind = "error" }) {
  if (!children) return null;
  return <div className={`notice notice-${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</div>;
}

export function Field({ label, className = "", type = "text", ...props }) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";

  return (
    <label className={`field ${className}`}>
      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>{label}</span>
        {isPassword && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setShowPassword((v) => !v);
            }}
            style={{
              background: "none",
              border: "none",
              color: "#4979db",
              cursor: "pointer",
              fontSize: "11px",
              fontWeight: "600",
              padding: "0 2px",
            }}
          >
            {showPassword ? "Hide password" : "Show password"}
          </button>
        )}
      </span>
      <input type={isPassword && showPassword ? "text" : type} {...props} />
    </label>
  );
}

export function PageTitle({ eyebrow, title, description, action }) {
  return <div className="page-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}

export function EmptyState({ title, children }) {
  return <div className="empty-state"><span className="empty-icon">✦</span><strong>{title}</strong><p>{children}</p></div>;
}

export function LoadingState() {
  return <div className="loading-state"><span className="spinner" /> Loading your information…</div>;
}