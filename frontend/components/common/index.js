"use client";
import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle,
  Clock,
  ChevronRight,
  X,
} from "lucide-react";

// Re-export standalone Navbar and Footer components
export { default as Navbar, GovHeader, AccessibilityToolbar } from "../Navbar";
export { default as Footer, GovFooter } from "../Footer";

// ----------------------------------------------------
// Official Alert Banner (Info, Warning, Danger, Success)
// ----------------------------------------------------
export function GovNoticeBanner({
  type = "info",
  title,
  children,
  actionButton,
}) {
  const styles = {
    info: {
      bg: "bg-blue-50",
      border: "border-l-4 border-l-[#0b386b] border-y border-r border-slate-300",
      icon: <AlertCircle className="w-5 h-5 text-[#0b386b] shrink-0" />,
      textTitle: "text-[#0b386b]",
    },
    warning: {
      bg: "bg-amber-50",
      border: "border-l-4 border-l-amber-600 border-y border-r border-slate-300",
      icon: <AlertCircle className="w-5 h-5 text-amber-700 shrink-0" />,
      textTitle: "text-amber-900",
    },
    danger: {
      bg: "bg-red-50",
      border: "border-l-4 border-l-red-700 border-y border-r border-slate-300",
      icon: <AlertCircle className="w-5 h-5 text-red-700 shrink-0" />,
      textTitle: "text-red-900",
    },
    success: {
      bg: "bg-green-50",
      border: "border-l-4 border-l-green-700 border-y border-r border-slate-300",
      icon: <CheckCircle className="w-5 h-5 text-green-700 shrink-0" />,
      textTitle: "text-green-900",
    },
  }[type];

  return (
    <div className={`p-4 sm:p-5 mb-5 rounded-lg ${styles.bg} ${styles.border} flex flex-wrap sm:flex-nowrap items-start justify-between gap-4 shadow-sm`}>
      <div className="flex items-start gap-3.5">
        <div className="mt-0.5">{styles.icon}</div>
        <div>
          {title && <h4 className={`font-bold text-base sm:text-lg ${styles.textTitle} mb-1`}>{title}</h4>}
          <div className="text-sm text-slate-800 leading-relaxed font-normal">{children}</div>
        </div>
      </div>
      {actionButton && <div className="shrink-0 self-center">{actionButton}</div>}
    </div>
  );
}

// ----------------------------------------------------
// Official Rectangular Badges
// ----------------------------------------------------
export function GovBadge({ status, label }) {
  const statusLower = (status || "").toLowerCase();

  let colorClasses = "bg-slate-100 text-slate-800 border-slate-300";

  if (statusLower === "active" || statusLower === "taken" || statusLower === "confirmed") {
    colorClasses = "bg-emerald-50 text-emerald-800 border-emerald-600 font-semibold";
  } else if (statusLower === "missed" || statusLower === "critical" || statusLower === "inactive") {
    colorClasses = "bg-rose-50 text-rose-800 border-rose-600 font-semibold";
  } else if (statusLower === "pending" || statusLower === "low stock" || statusLower === "pending_review") {
    colorClasses = "bg-amber-50 text-amber-900 border-amber-600 font-semibold";
  } else if (statusLower === "completed" || statusLower === "archived") {
    colorClasses = "bg-slate-100 text-slate-700 border-slate-400";
  } else if (statusLower === "revoked") {
    colorClasses = "bg-neutral-100 text-neutral-800 border-neutral-400";
  }

  return (
    <span
      className={`inline-block px-2.5 py-1 text-xs uppercase tracking-wider border rounded-md ${colorClasses}`}
    >
      {label || status}
    </span>
  );
}

// ----------------------------------------------------
// Official Stat Card (Flat, High Legibility, No Gradients)
// ----------------------------------------------------
export function GovStatCard({ title, value, subtitle, badge, icon: Icon, alert = false }) {
  return (
    <div
      className={`gov-card p-5 sm:p-6 border transition-all ${
        alert ? "border-l-4 border-l-red-600 border-slate-200" : "border-slate-200"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider">
            {title}
          </div>
          <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-2 font-sans tracking-tight">
            {value}
          </div>
        </div>
        {Icon && (
          <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-[#0b386b] shrink-0">
            <Icon className="w-6 h-6" />
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm text-slate-600">
        <span>{subtitle}</span>
        {badge && <span>{badge}</span>}
      </div>
    </div>
  );
}

// ----------------------------------------------------
// Official Modal Dialog
// ----------------------------------------------------
export function GovModal({ isOpen, onClose, title, children }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-slate-300 rounded-xl max-w-2xl w-full shadow-2xl relative my-8 overflow-hidden">
        <div className="gov-card-header flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
          <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2.5">
            <span className="w-3 h-3 bg-[#0b386b] rounded-sm inline-block"></span>
            {title}
          </h3>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-800 p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 max-h-[75vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// ----------------------------------------------------
// Official Breadcrumbs
// ----------------------------------------------------
export function GovBreadcrumbs({ items }) {
  return (
    <nav className="flex items-center gap-2 text-sm text-slate-600 mb-6 py-1">
      <Link href="/" className="hover:text-[#0b386b] hover:underline font-medium text-slate-500">
        Home
      </Link>
      {items.map((item, idx) => (
        <React.Fragment key={idx}>
          <ChevronRight className="w-4 h-4 text-slate-400" />
          {item.href ? (
            <Link href={item.href} className="hover:text-[#0b386b] hover:underline font-medium text-slate-600">
              {item.label}
            </Link>
          ) : (
            <span className="text-slate-900 font-bold">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}
