"use client";
import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, useRefills, useSchedule, useCaregiver } from "@/hooks";
import api from "@/services/api";
import { calculateRefillEstimate } from "@/lib";
import {
  ScanLine,
  Plus,
  Bell,
  ChevronDown,
  LogOut,
  Pill,
  Calendar,
  History,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";

const PAGE_META = {
  "/dashboard": {
    title: "Patient Dashboard",
    subtitle: "Monitor your prescribed medications, daily dose schedule, and refill alerts.",
  },
  "/medications": {
    title: "My Medications",
    subtitle: "Manage your active prescription courses, dosages, and regimen details.",
  },
  "/prescriptions": {
    title: "Scan Prescription (OCR)",
    subtitle: "Upload and extract medication details from physical prescription slips using OCR.",
  },
  "/schedule": {
    title: "Daily Dose Schedule",
    subtitle: "Track, take, snooze, and log your scheduled daily medicine doses.",
  },
  "/refills": {
    title: "Refills & Stock Tracker",
    subtitle: "Forecast stock depletion and monitor low stock supply warnings.",
  },
  "/history": {
    title: "Medication Adherence History",
    subtitle: "Complete historical audit log of taken, missed, and snoozed doses.",
  },
  "/reports": {
    title: "Adherence Reports & Analytics",
    subtitle: "Detailed 7-day, 30-day, and 90-day medication compliance analytics.",
  },
  "/caregiver-access": {
    title: "Caregiver Access & Permissions",
    subtitle: "Authorize family members or caregivers to monitor your medication adherence.",
  },
  "/caregiver/dashboard": {
    title: "Caregiver Dashboard",
    subtitle: "Monitor your assigned patients, medication schedules, and alerts.",
  },
  "/caregiver/patients": {
    title: "Monitored Patients",
    subtitle: "Manage assigned citizen patients and inspect detailed schedules.",
  },
  "/caregiver/alerts": {
    title: "Missed-Dose Alerts",
    subtitle: "Review missed-dose notifications and pending patient invitations.",
  },
  "/caregiver/refills": {
    title: "Patient Refills & Stock",
    subtitle: "Monitor low-stock warnings and refill timelines across assigned patients.",
  },
  "/caregiver/reports": {
    title: "Caregiver Adherence Reports",
    subtitle: "Analyze 7-day, 14-day, and 30-day compliance across monitored patients.",
  },
  "/caregiver/profile": {
    title: "My Caregiver Profile",
    subtitle: "View and update your authorized caregiver contact details and account info.",
  },
  "/admin/dashboard": {
    title: "Administration Portal",
    subtitle: "System overview, compliance monitoring, and national health metrics.",
  },
  "/admin/users": {
    title: "User Accounts",
    subtitle: "Manage citizen patients, caregivers, and medical administrative roles.",
  },
  "/admin/assignments": {
    title: "Caregiver Authorizations",
    subtitle: "Review and manage citizen-to-caregiver access relationships.",
  },
  "/admin/activity": {
    title: "System Audit Logs",
    subtitle: "Immutable audit trail of security and prescription modifications.",
  },
  "/admin/analytics": {
    title: "Platform Analytics",
    subtitle: "Aggregated adherence, prescription OCR, and account metrics across the platform.",
  },
  "/admin/settings": {
    title: "System Configuration",
    subtitle: "Platform parameters, adherence thresholds, and security policies.",
  },
  "/admin/profile": {
    title: "My Administrator Profile",
    subtitle: "View and update your platform administrator account details.",
  },
};

export default function PortalHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { refills, lowStockCount, criticalCount } = useRefills();
  const { todayDoses } = useSchedule();
  const { patients: monitoredPatients } = useCaregiver();

  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState("default");
  const [fallbackCaregiverRefills, setFallbackCaregiverRefills] = useState([]);

  const profileRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    if (user?.role !== "caregiver") {
      setFallbackCaregiverRefills([]);
      return;
    }
    const needsFallback = (monitoredPatients || []).filter(
      (p) => !Array.isArray(p.lowStockMedications) && (p.lowStockCount || 0) > 0
    );
    if (needsFallback.length === 0) {
      setFallbackCaregiverRefills([]);
      return;
    }

    let isMounted = true;
    Promise.all(
      needsFallback.map(async (p) => {
        try {
          const meds = await api.caregiver.getPatientMedications(p.patientId);
          return (Array.isArray(meds) ? meds : [])
            .filter((m) => m.status === "active")
            .map((m) => {
              const est = calculateRefillEstimate(m, []);
              return {
                id: m.id || m._id,
                name: m.name,
                currentStock: m.currentStock,
                dosageUnit: m.dosageUnit || "tablet",
                isLowStock: est.isLowStock,
                patientId: p.patientId,
                patientName: p.name,
              };
            })
            .filter((m) => m.isLowStock);
        } catch {
          return [];
        }
      })
    ).then((nested) => {
      if (isMounted) setFallbackCaregiverRefills(nested.flat());
    });

    return () => {
      isMounted = false;
    };
  }, [user?.role, monitoredPatients]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPermission(Notification.permission);
    }
  }, []);

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
  };

  const handleTestReminderPopup = () => {
    setNotifDropdownOpen(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("pillsync-test-reminder"));
    }
  };

  useEffect(() => {
    setUserDropdownOpen(false);
    setNotifDropdownOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setUserDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const matchedRoute = Object.keys(PAGE_META).find(
    (key) => pathname === key || (key !== "/dashboard" && pathname?.startsWith(key))
  );
  const meta = PAGE_META[matchedRoute] || PAGE_META["/dashboard"];

  const pendingDosesCount = todayDoses.filter((d) => d.status === "pending").length;
  const criticalRefills = refills.filter((r) => r.isCritical || r.isLowStock);

  const caregiverMissedAlerts =
    user?.role === "caregiver"
      ? (monitoredPatients || []).flatMap((p) =>
        (p.missedDoseAlerts || []).map((a) => ({ ...a, patientId: p.patientId, patientName: p.name }))
      )
      : [];
  const backendCaregiverRefills =
    user?.role === "caregiver"
      ? (monitoredPatients || []).flatMap((p) =>
        (p.lowStockMedications || []).map((m) => ({ ...m, patientId: p.patientId, patientName: p.name }))
      )
      : [];
  const caregiverRefillAlerts =
    backendCaregiverRefills.length > 0 ? backendCaregiverRefills : fallbackCaregiverRefills;
  const hasAlertDot =
    user?.role === "caregiver"
      ? caregiverMissedAlerts.length > 0 || caregiverRefillAlerts.length > 0
      : criticalCount > 0 || lowStockCount > 0 || pendingDosesCount > 0;

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200/90 shadow-xs px-5 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-4 transition-all">
      {/* Left: Dynamic Page Title & Subtitle */}
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight truncate">
          {meta.title}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate max-w-xl">
          {meta.subtitle}
        </p>
      </div>

      {/* Right: Quick Actions, Notifications, User Chip */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {user?.role === "patient" && (
          <>
            <Link
              href="/prescriptions"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors border border-slate-200 rounded-lg"
              title="Scan and extract medicine details with OCR"
            >
              <ScanLine className="w-4 h-4 text-blue-600" />
              <span>Scan Prescription (OCR)</span>
            </Link>

            <Link
              href="/medications"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-xs transition-colors rounded-lg"
              title="Add a new medication course"
            >
              <Plus className="w-4 h-4" />
              <span>Add Medicine</span>
            </Link>
          </>
        )}

        {/* Notification Bell with interactive alert dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifDropdownOpen(!notifDropdownOpen);
              setUserDropdownOpen(false);
            }}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors relative cursor-pointer"
            title="Notifications & Refill Alerts"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {hasAlertDot && (
              <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full animate-pulse" />
            )}
          </button>

          {notifDropdownOpen && (
            <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white border border-slate-200 shadow-xl rounded-xl p-3 z-50 text-xs">
              <div className="font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center justify-between">
                <span>System Alerts & Reminders</span>
                <span className="text-[10px] font-normal text-slate-400">Live Status</span>
              </div>

              <div className="py-2 space-y-2 max-h-64 overflow-y-auto">
                {user?.role === "caregiver" ? (
                  <>
                    {caregiverMissedAlerts.slice(0, 3).map((a) => (
                      <Link
                        key={`${a.patientId}_${a.id}`}
                        href={`/caregiver/patients?id=${a.patientId}`}
                        onClick={() => setNotifDropdownOpen(false)}
                        className="flex items-start gap-2 p-2 bg-rose-50/80 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors text-rose-900"
                      >
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold">Missed: {a.patientName}</div>
                          <div className="text-[11px] text-rose-800">
                            {a.medicineName} ({a.date} {a.scheduledTime})
                          </div>
                        </div>
                      </Link>
                    ))}
                    {caregiverRefillAlerts.slice(0, 3).map((r) => (
                      <Link
                        key={`${r.patientId}_${r.id}`}
                        href={`/caregiver/patients?id=${r.patientId}`}
                        onClick={() => setNotifDropdownOpen(false)}
                        className="flex items-start gap-2 p-2 bg-amber-50/80 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors text-amber-900"
                      >
                        <RefreshCw className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold">Refill: {r.patientName}</div>
                          <div className="text-[11px] text-amber-800">
                            {r.name} • {r.currentStock} {r.dosageUnit}(s) left
                          </div>
                        </div>
                      </Link>
                    ))}
                    {caregiverMissedAlerts.length === 0 && caregiverRefillAlerts.length === 0 && (
                      <div className="py-4 text-center text-slate-500">
                        <CheckCircle2 className="w-5 h-5 text-green-600 mx-auto mb-1" />
                        <span>All monitored patients are on track!</span>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {pendingDosesCount > 0 && (
                      <Link
                        href="/schedule"
                        onClick={() => setNotifDropdownOpen(false)}
                        className="flex items-start gap-2 p-2 bg-amber-50/80 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors text-amber-900"
                      >
                        <Calendar className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold">{pendingDosesCount} Pending Dose(s) Today</div>
                          <div className="text-[11px] text-amber-800">Click to record or take your doses.</div>
                        </div>
                      </Link>
                    )}

                    {criticalRefills.length > 0 ? (
                      criticalRefills.slice(0, 3).map((r) => (
                        <Link
                          key={r.medicineId}
                          href="/refills"
                          onClick={() => setNotifDropdownOpen(false)}
                          className="flex items-start gap-2 p-2 bg-rose-50/80 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors text-rose-900"
                        >
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold">{r.name}</div>
                            <div className="text-[11px] text-rose-800">
                              {r.isCritical ? "CRITICAL: 0 stock remaining!" : `Low stock: ${r.remainingDays} days left.`}
                            </div>
                          </div>
                        </Link>
                      ))
                    ) : null}

                    {pendingDosesCount === 0 && criticalRefills.length === 0 && (
                      <div className="py-4 text-center text-slate-500">
                        <CheckCircle2 className="w-5 h-5 text-green-600 mx-auto mb-1" />
                        <span>All doses and stocks are up to date!</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  {notifPermission === "granted" ? (
                    <span className="text-[11px] font-semibold text-emerald-700">
                      ✓ Browser Pop-ups Enabled
                    </span>
                  ) : notifPermission === "denied" ? (
                    <span className="text-[11px] text-slate-400">
                      Browser pop-ups blocked
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleEnableBrowserAlerts}
                      className="text-[11px] font-bold text-[#0b386b] hover:underline cursor-pointer"
                    >
                      Enable Browser Pop-ups
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleTestReminderPopup}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                  >
                    Test Pop-up
                  </button>
                </div>
                <div className="text-center">
                  <Link
                    href={user?.role === "caregiver" ? "/caregiver/refills" : "/refills"}
                    onClick={() => setNotifDropdownOpen(false)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                  >
                    View All Inventory & Stock →
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Chip & Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setUserDropdownOpen(!userDropdownOpen);
              setNotifDropdownOpen(false);
            }}
            className="flex items-center gap-2.5 pl-2.5 pr-3 py-1.5 bg-slate-100/90 border border-slate-200/80 hover:bg-slate-200/80 rounded-full transition-colors cursor-pointer"
          >
            <div className="w-7 h-7 bg-blue-600 text-white font-bold text-xs flex items-center justify-center rounded-full shadow-2xs">
              {user?.name ? user.name.charAt(0).toUpperCase() : "R"}
            </div>
            <span className="text-xs font-bold text-slate-800 hidden sm:inline truncate max-w-[120px]">
              {user?.name || "Rajesh Kumar"}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          </button>

          {userDropdownOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 shadow-xl rounded-xl p-2 z-50 text-xs">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="font-bold text-slate-900">{user?.name || "Rajesh Kumar"}</div>
                <div className="text-slate-500 text-[11px] truncate">{user?.email || "patient@pillsync.gov.in"}</div>
                <div className="mt-1">
                  <span className="bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 text-[10px] font-bold uppercase rounded-md">
                    {user?.role || "Patient"}
                  </span>
                </div>
              </div>

              <div className="py-1">
                {user?.role === "caregiver" ? (
                  <>
                    <Link
                      href="/caregiver/dashboard"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <Pill className="w-3.5 h-3.5 text-blue-600" />
                      <span>Caregiver Dashboard</span>
                    </Link>
                    <Link
                      href="/caregiver/patients"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <Calendar className="w-3.5 h-3.5 text-blue-600" />
                      <span>Monitored Patients</span>
                    </Link>
                    <Link
                      href="/caregiver/refills"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                      <span>Refills & Stock</span>
                    </Link>
                    <Link
                      href="/caregiver/reports"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <History className="w-3.5 h-3.5 text-blue-600" />
                      <span>Adherence Reports</span>
                    </Link>
                    <Link
                      href="/caregiver/profile"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <Pill className="w-3.5 h-3.5 text-blue-600" />
                      <span>My Profile</span>
                    </Link>
                  </>
                ) : user?.role === "admin" ? (
                  <>
                    <Link
                      href="/admin/dashboard"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <Pill className="w-3.5 h-3.5 text-blue-600" />
                      <span>Admin Console</span>
                    </Link>
                    <Link
                      href="/admin/users"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <Calendar className="w-3.5 h-3.5 text-blue-600" />
                      <span>User Accounts</span>
                    </Link>
                    <Link
                      href="/admin/assignments"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                      <span>Caregiver Authorizations</span>
                    </Link>
                    <Link
                      href="/admin/profile"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <Pill className="w-3.5 h-3.5 text-blue-600" />
                      <span>My Profile</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/dashboard"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <Pill className="w-3.5 h-3.5 text-blue-600" />
                      <span>Dashboard Overview</span>
                    </Link>
                    <Link
                      href="/medications"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <Pill className="w-3.5 h-3.5 text-blue-600" />
                      <span>My Medications</span>
                    </Link>
                    <Link
                      href="/schedule"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <Calendar className="w-3.5 h-3.5 text-blue-600" />
                      <span>Daily Schedule</span>
                    </Link>
                    <Link
                      href="/refills"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                      <span>Refills & Stock</span>
                    </Link>
                    <Link
                      href="/history"
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors"
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <History className="w-3.5 h-3.5 text-blue-600" />
                      <span>Adherence History</span>
                    </Link>
                  </>
                )}
              </div>

              <div className="pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-3 py-2 hover:bg-red-50 text-red-600 font-semibold flex items-center gap-2 rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
