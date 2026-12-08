"use client";
import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import {
  Shield,
  Phone,
  Eye,
  Type,
  LogOut,
  Menu,
  X,
  User,
  Pill,
} from "lucide-react";

// Top Accessibility & National Health Bar
export function AccessibilityToolbar() {
  const [fontSize, setFontSize] = useState("normal");
  const [contrast, setContrast] = useState(false);

  return (
    <div className="bg-[#061a33] text-slate-200 text-xs sm:text-sm border-b border-[#0d2a4f] py-1.5 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 font-medium">
          <span className="text-white font-semibold tracking-wide">
            भारत सरकार | GOVERNMENT OF INDIA
          </span>
          <span className="text-slate-500">|</span>
          <span className="hidden md:inline text-slate-300">
            National Health Authority
          </span>
        </div>

        <div className="flex items-center gap-4">
          {/* Emergency Helpline */}
          <div className="flex items-center gap-1.5 text-amber-300 font-bold text-xs sm:text-sm">
            <Phone className="w-3.5 h-3.5 text-amber-400" />
            <span>Health Helpline: 14416</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Main Navigation Bar Component
export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const getNavLinks = () => {
    if (!isAuthenticated) {
      return [
        { label: "Home", href: "/" },
        { label: "Citizen Sign In", href: "/login" },
        { label: "Register Account", href: "/register" },
      ];
    }

    if (user?.role === "caregiver") {
      return [
        { label: "Caregiver Dashboard", href: "/caregiver/dashboard" },
        { label: "Monitored Patients", href: "/caregiver/patients" },
      ];
    }

    if (user?.role === "admin") {
      return [
        { label: "Admin Console", href: "/admin/dashboard" },
        { label: "User Accounts", href: "/admin/users" },
        { label: "Caregiver Authorizations", href: "/admin/assignments" },
        { label: "Activity Logs", href: "/admin/activity" },
        { label: "Settings", href: "/admin/settings" },
      ];
    }

    // Default: Patient
    return [
      { label: "Dashboard", href: "/dashboard" },
      { label: "My Medicines", href: "/medications" },
      { label: "Scan Prescription", href: "/prescriptions" },
      { label: "Dose Schedule", href: "/schedule" },
      { label: "Refills & Stock", href: "/refills" },
      { label: "History", href: "/history" },
      { label: "Reports", href: "/reports" },
      { label: "Caregiver Access", href: "/caregiver-access" },
    ];
  };

  const navLinks = getNavLinks();

  return (
    <header className="bg-white border-b border-slate-200 shadow-sm sticky top-0 z-50">
      <AccessibilityToolbar />

      {/* Main Official Title Brand Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3.5 group">
          {/* Government Emblem Line Icon */}
          <div className="w-16 h-16 bg-[#0b386b]/5 text-[#0b386b] shrink-0 group-hover:bg-[#0b386b]/10 transition-colors">
            <img src="/logo.png" alt="" />
          </div>

          <div>
            <div className="text-[11px] font-bold tracking-widest text-[#0b386b] uppercase">
              Digital India • National Health Mission
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#061a33] tracking-tight leading-tight">
              PillSync
            </div>
            <div className="text-xs text-slate-500 font-medium">
              Medication Management & Reminder Portal
            </div>
          </div>
        </Link>

        {/* User Session Bar */}
        <div className="flex items-center gap-3">
          {isAuthenticated ? (
            <div className="flex items-center gap-3 text-sm">
              <div className="text-right">
                <div className="font-bold text-slate-900 text-sm leading-tight">
                  {user?.name}
                </div>
                <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">
                  <span className="text-[#0b386b] font-bold capitalize bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {user?.role}
                  </span>
                </div>
              </div>

              <button
                onClick={async () => {
                  await logout();
                  router.push("/");
                }}
                className="gov-btn-secondary text-xs sm:text-sm py-1.5 px-3 text-red-700 hover:bg-red-50 border-red-300"
                title="Sign out of portal"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                href="/login"
                className="gov-btn-primary text-sm py-2 px-4 shadow-sm"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="gov-btn-secondary text-sm py-2 px-4"
              >
                Register
              </Link>
            </div>
          )}

          {/* Mobile menu trigger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-100"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Primary Navigation Ribbon (Official Dark Blue) */}
      <nav className="bg-[#0b386b] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <ul className="hidden md:flex flex-wrap items-center gap-1 text-sm font-semibold">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={`block px-4 py-3 transition-colors border-b-4 ${
                      isActive
                        ? "bg-[#062445] text-white font-bold border-amber-400"
                        : "text-slate-100 hover:bg-[#0e437e] border-transparent"
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#072242] border-t border-[#0f3b70] px-4 py-3">
            <ul className="space-y-1">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`block px-3 py-2.5 text-sm rounded ${
                        isActive
                          ? "bg-[#0b386b] text-white font-bold border-l-4 border-amber-400"
                          : "text-slate-200 hover:bg-[#0b386b]"
                      }`}
                    >
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>
    </header>
  );
}

// Named alias export for compatibility
export { Navbar as GovHeader, Navbar };
