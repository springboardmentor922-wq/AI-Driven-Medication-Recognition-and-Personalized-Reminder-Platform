"use client";
import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import {
  Shield,
  FileText,
  Calendar,
  Clock,
  ArrowRight,
  Pill,
  Users,
  CheckCircle2,
  Bell,
  RefreshCw,
  LogOut,
  ChevronRight,
  UserCheck,
  ShieldCheck,
  HeartPulse,
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const getDashboardHref = () => {
    if (user?.role === "admin") return "/admin/dashboard";
    if (user?.role === "caregiver") return "/caregiver/dashboard";
    return "/dashboard";
  };

  return (
    <div className="space-y-12 pb-8">

      {/* Hero Section with AI-Generated Medicine Photograph as Background */}
      <div className="relative overflow-hidden rounded-xl bg-[#061a33] text-white shadow-xl border border-slate-700/60">
        {/* AI-Generated Medicine Image as Background with Calibrated Opacity */}
        <div
          className="absolute inset-0 bg-cover bg-center pointer-events-none"
          style={{
            backgroundImage: "url('/hero-medicine.jpg')",
            opacity: 0.54,
          }}
        />

        {/* High-Contrast Gradient Overlay for Crisp Text Legibility */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#041427]/95 via-[#071d36]/90 to-[#0b386b]/75 pointer-events-none" />

        {/* Hero Content */}
        <div className="relative z-10 px-6 py-12 sm:px-12 sm:py-16 lg:py-20 max-w-4xl">
          <div className="inline-flex items-center gap-2 bg-[#0b386b]/90 border border-blue-400/40 text-amber-300 text-xs font-bold uppercase tracking-widest px-3.5 py-1.5 mb-6 rounded-full shadow-sm">
            <Shield className="w-4 h-4 text-amber-400" />
            <span>National Health Mission • Citizen Digital Health Service</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white leading-tight mb-5 tracking-tight">
            Organize Prescriptions. Never Miss a Dose.
          </h1>

          <p className="text-base sm:text-lg lg:text-xl text-slate-200 leading-relaxed mb-8 max-w-2xl font-normal">
            A simple, secure government portal for citizens and families to manage daily medication schedules,
            verify prescription details, and receive timely refill alerts.
          </p>

          {/* Primary Action Buttons */}
          <div className="flex flex-wrap items-center gap-3.5">
            {!isAuthenticated ? (
              <>
                <Link
                  href="/login?role=patient"
                  className="gov-btn-primary bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-500 text-base py-3 px-6 font-bold shadow-md transition-all rounded-lg"
                >
                  <span>Citizen Sign In</span>
                  <ArrowRight className="w-4 h-4 text-slate-950" />
                </Link>
                <Link
                  href="/register"
                  className="gov-btn-secondary bg-white/10 hover:bg-white/20 text-white border-white/40 text-base py-3 px-5 font-semibold transition-all rounded-lg backdrop-blur-sm"
                >
                  <span>Register Account</span>
                </Link>
                <Link
                  href="/login?role=caregiver"
                  className="gov-btn-secondary bg-[#0b386b]/80 hover:bg-[#0b386b] text-white border-blue-400/40 text-base py-3 px-5 font-semibold transition-all rounded-lg"
                >
                  <Users className="w-4 h-4 text-amber-300" />
                  <span>Caregiver Portal</span>
                </Link>
              </>
            ) : (
              <Link
                href={getDashboardHref()}
                className="gov-btn-primary bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-500 text-base py-3 px-6 font-bold shadow-md transition-all rounded-lg"
              >
                <span>Open My Dashboard</span>
                <ArrowRight className="w-4 h-4 text-slate-950" />
              </Link>
            )}
          </div>
        </div>

        {/* Feature Trust Bar at Base of Hero */}
        <div className="relative z-10 border-t border-slate-700/80 bg-[#031326]/90 px-6 sm:px-12 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-slate-200 font-medium">Prescription OCR Scan</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
            <span className="text-slate-200 font-medium">Timely Intake Reminders</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-slate-200 font-medium">Automatic Refill Alerts</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-slate-200 font-medium">Read-Only Caregiver Access</span>
          </div>
        </div>
      </div>

      {/* Simple 3-Step "How It Works" Section */}
      <div>
        <div className="text-center max-w-2xl mx-auto mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            How PillSync Works
          </h2>
          <p className="text-base text-slate-600 mt-2">
            Managing your daily medicines in three simple, dependable steps.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="gov-card p-6 border border-slate-200 hover:border-slate-300 transition-all rounded-xl shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#0b386b] font-bold text-lg flex items-center justify-center mb-4 border border-blue-100">
              1
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              Add or Scan Medicines
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Upload a doctor prescription image for OCR extraction or enter medicine names, dosages, and daily frequencies manually.
            </p>
          </div>

          <div className="gov-card p-6 border border-slate-200 hover:border-slate-300 transition-all rounded-xl shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 font-bold text-lg flex items-center justify-center mb-4 border border-amber-100">
              2
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              Take Doses on Time
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              View your personalized morning, afternoon, and evening dose schedule. Mark medicines as Taken, Missed, or Snoozed with one click.
            </p>
          </div>

          <div className="gov-card p-6 border border-slate-200 hover:border-slate-300 transition-all rounded-xl shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-lg flex items-center justify-center mb-4 border border-emerald-100">
              3
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              Never Run Out of Stock
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              PillSync tracks pill counts automatically with transparent remaining-day forecasts and alerts you well in advance of low stock.
            </p>
          </div>
        </div>
      </div>

      {/* Role Portals (Patient, Caregiver, Admin) */}
      <div>
        <div className="text-center max-w-2xl mx-auto mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Designated User Portals
          </h2>
          <p className="text-base text-slate-600 mt-2">
            Secure, role-tailored workspaces for citizens, family caregivers, and administrators.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Patient Card */}
          <div className="gov-card border border-slate-200 rounded-xl p-6 flex flex-col justify-between hover:shadow-md transition-all">
            <div>
              <div className="w-12 h-12 rounded-xl bg-[#0b386b]/10 text-[#0b386b] flex items-center justify-center mb-4">
                <Pill className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                Citizen Patient Portal
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-4">
                For individuals managing personal active prescriptions, daily dose schedules, and home medicine inventory.
              </p>
              <ul className="space-y-2 text-sm text-slate-700 mb-6">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Prescription scanner & manual medicine registry</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Daily schedule: Morning, Afternoon, Evening</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Remaining days stock calculation & refill warnings</span>
                </li>
              </ul>
            </div>
            <Link
              href="/login?role=patient"
              className="gov-btn-primary w-full text-sm py-2.5 text-center justify-center rounded-lg"
            >
              Sign In as Patient
            </Link>
          </div>

          {/* Caregiver Card */}
          <div className="gov-card border border-slate-200 rounded-xl p-6 flex flex-col justify-between hover:shadow-md transition-all">
            <div>
              <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center mb-4">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                Caregiver Oversight
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-4">
                For family members and guardians monitoring elderly or dependent patients under explicit consent.
              </p>
              <ul className="space-y-2 text-sm text-slate-700 mb-6">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Strict read-only adherence monitoring</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Multi-patient overview with missed-dose indicators</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Critical stock warnings for family medicines</span>
                </li>
              </ul>
            </div>
            <Link
              href="/login?role=caregiver"
              className="gov-btn-secondary w-full text-sm py-2.5 text-center justify-center text-[#0b386b] border-[#0b386b]/40 hover:bg-blue-50 rounded-lg"
            >
              Sign In as Caregiver
            </Link>
          </div>

          {/* Admin Card */}
          <div className="gov-card border border-slate-200 rounded-xl p-6 flex flex-col justify-between hover:shadow-md transition-all">
            <div>
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center mb-4">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                Platform Admin
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-4">
                For authorized system personnel managing platform user accounts, authorizations, and security audit logs.
              </p>
              <ul className="space-y-2 text-sm text-slate-700 mb-6">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>User account directory & lifecycle controls</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Caregiver delegation authorization matrix</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Zero direct access to personal medical files</span>
                </li>
              </ul>
            </div>
            <Link
              href="/login?role=admin"
              className="gov-btn-secondary w-full text-sm py-2.5 text-center justify-center text-slate-800 hover:bg-slate-100 rounded-lg"
            >
              Sign In as Admin
            </Link>
          </div>
        </div>
      </div>

      {/* Reassuring Privacy & Safety Notice */}
      <div className="gov-card p-6 border border-slate-200 rounded-xl bg-slate-50 flex items-start gap-4">
        <div className="w-10 h-10 rounded-lg bg-[#0b386b] text-white flex items-center justify-center shrink-0 mt-0.5">
          <Shield className="w-5 h-5" />
        </div>
        <div>
          <h4 className="text-base font-bold text-slate-900 mb-1">
            Data Privacy & Patient Safety
          </h4>
          <p className="text-sm text-slate-600 leading-relaxed">
            PillSync is an organizational reminder utility designed to assist with prescription tracking. It does not provide medical diagnosis, modify physician instructions, or substitute professional healthcare advice. All citizen records are encrypted in compliance with National Health Data Standards.
          </p>
        </div>
      </div>
    </div>
  );
}