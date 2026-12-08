"use client";
import React from "react";
import { Loader2 } from "lucide-react";

// ----------------------------------------------------
// Official Gov Input Field
// ----------------------------------------------------
export function GovInput({
  label,
  id,
  name,
  type = "text",
  value,
  onChange,
  placeholder,
  required = false,
  error,
  helpText,
  disabled = false,
  className = "",
  min,
  max,
  step,
}) {
  return (
    <div className={`mb-4 ${className}`}>
      {label && (
        <label
          htmlFor={id || name}
          className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1"
        >
          {label} {required && <span className="text-red-600">*</span>}
        </label>
      )}
      <input
        id={id || name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        className={`w-full px-3 py-2 text-sm bg-white border rounded-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0b386b] focus:border-[#0b386b] ${
          error ? "border-red-600 bg-red-50/20" : "border-slate-400 hover:border-slate-600"
        } ${disabled ? "bg-slate-100 cursor-not-allowed opacity-75" : ""}`}
      />
      {helpText && !error && (
        <p className="mt-1 text-[11px] text-slate-600 leading-tight">{helpText}</p>
      )}
      {error && <p className="mt-1 text-xs text-red-700 font-semibold">{error}</p>}
    </div>
  );
}

// ----------------------------------------------------
// Official Gov Select Dropdown
// ----------------------------------------------------
export function GovSelect({
  label,
  id,
  name,
  value,
  onChange,
  options = [],
  required = false,
  error,
  helpText,
  disabled = false,
  className = "",
}) {
  return (
    <div className={`mb-4 ${className}`}>
      {label && (
        <label
          htmlFor={id || name}
          className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1"
        >
          {label} {required && <span className="text-red-600">*</span>}
        </label>
      )}
      <select
        id={id || name}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={`w-full px-3 py-2 text-sm bg-white border rounded-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0b386b] focus:border-[#0b386b] ${
          error ? "border-red-600" : "border-slate-400 hover:border-slate-600"
        } ${disabled ? "bg-slate-100 cursor-not-allowed opacity-75" : ""}`}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {helpText && !error && (
        <p className="mt-1 text-[11px] text-slate-600 leading-tight">{helpText}</p>
      )}
      {error && <p className="mt-1 text-xs text-red-700 font-semibold">{error}</p>}
    </div>
  );
}

// ----------------------------------------------------
// Official Gov Textarea
// ----------------------------------------------------
export function GovTextarea({
  label,
  id,
  name,
  value,
  onChange,
  placeholder,
  rows = 3,
  required = false,
  error,
  helpText,
  disabled = false,
  className = "",
}) {
  return (
    <div className={`mb-4 ${className}`}>
      {label && (
        <label
          htmlFor={id || name}
          className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1"
        >
          {label} {required && <span className="text-red-600">*</span>}
        </label>
      )}
      <textarea
        id={id || name}
        name={name}
        rows={rows}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        className={`w-full px-3 py-2 text-sm bg-white border rounded-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0b386b] focus:border-[#0b386b] ${
          error ? "border-red-600" : "border-slate-400 hover:border-slate-600"
        } ${disabled ? "bg-slate-100 cursor-not-allowed opacity-75" : ""}`}
      />
      {helpText && !error && (
        <p className="mt-1 text-[11px] text-slate-600 leading-tight">{helpText}</p>
      )}
      {error && <p className="mt-1 text-xs text-red-700 font-semibold">{error}</p>}
    </div>
  );
}

// ----------------------------------------------------
// Official Gov Action Button
// ----------------------------------------------------
export function GovButton({
  type = "button",
  variant = "primary",
  onClick,
  disabled = false,
  loading = false,
  icon: Icon,
  children,
  className = "",
}) {
  let variantClass = "gov-btn-primary";
  if (variant === "secondary") variantClass = "gov-btn-secondary";
  if (variant === "danger") variantClass = "gov-btn-danger";
  if (variant === "success") variantClass = "gov-btn-success";

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`${variantClass} ${className} ${
        disabled || loading ? "opacity-60 cursor-not-allowed" : ""
      }`}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : Icon ? (
        <Icon className="w-4 h-4" />
      ) : null}
      <span>{children}</span>
    </button>
  );
}

// ----------------------------------------------------
// Official Gov Checkbox
// ----------------------------------------------------
export function GovCheckbox({
  label,
  id,
  name,
  checked,
  onChange,
  required = false,
  disabled = false,
  helpText,
}) {
  return (
    <div className="mb-4 flex items-start gap-2.5">
      <input
        type="checkbox"
        id={id || name}
        name={name}
        checked={checked}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className="mt-1 h-4 w-4 rounded-sm border-slate-400 text-[#0b386b] focus:ring-[#0b386b]"
      />
      <div>
        <label htmlFor={id || name} className="text-xs font-bold text-slate-900 cursor-pointer">
          {label} {required && <span className="text-red-600">*</span>}
        </label>
        {helpText && <p className="text-[11px] text-slate-600 leading-tight mt-0.5">{helpText}</p>}
      </div>
    </div>
  );
}
