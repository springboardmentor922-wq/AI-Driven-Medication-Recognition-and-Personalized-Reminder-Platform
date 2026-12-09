"use client";
import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, useRefills } from "@/hooks";
import {
  LayoutDashboard,
  Pill,
  ScanLine,
  Calendar,
  RefreshCw,
  History,
  FileBarChart,
  Users,
  LogOut,
  Shield,
  Activity,
  Settings,
  Bell,
  User,
} from "lucide-react";

export default function PortalSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const { lowStockCount } = useRefills();

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const getNavLinks = () => {
    if (user?.role === "caregiver") {
      return [
        { label: "My Profile", href: "/caregiver/profile", icon: User },
        { label: "Dashboard", href: "/caregiver/dashboard", icon: LayoutDashboard },
        { label: "Monitored Patients", href: "/caregiver/patients", icon: Users },
        { label: "Missed-Dose Alerts", href: "/caregiver/alerts", icon: Bell },
        { label: "Refills & Stock", href: "/caregiver/refills", icon: RefreshCw },
        { label: "Adherence Reports", href: "/caregiver/reports", icon: FileBarChart },
      ];
    }

    if (user?.role === "admin") {
      return [
        { label: "My Profile", href: "/admin/profile", icon: User },
        { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
        { label: "User Accounts", href: "/admin/users", icon: Users },
        { label: "Authorizations", href: "/admin/assignments", icon: Shield },
        { label: "Activity Logs", href: "/admin/activity", icon: Activity },
        { label: "System Settings", href: "/admin/settings", icon: Settings },
      ];
    }

    // Default: Citizen Patient
    return [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "My Medicines", href: "/medications", icon: Pill },
      {
        label: "Scan Prescription",
        href: "/prescriptions",
        icon: ScanLine,
        badge: "AI OCR",
      },
      { label: "Dose Schedule", href: "/schedule", icon: Calendar },
      {
        label: "Refills & Stock",
        href: "/refills",
        icon: RefreshCw,
        badgeCount: lowStockCount > 0 ? lowStockCount : null,
      },
      { label: "History", href: "/history", icon: History },
      { label: "Reports", href: "/reports", icon: FileBarChart },
      { label: "Caregiver Access", href: "/caregiver-access", icon: Users },
    ];
  };

  const navLinks = getNavLinks();

  return (
    <aside className="w-full md:w-64 bg-[#07192f] text-white flex flex-col justify-between shrink-0 shadow-2xl md:min-h-screen md:sticky md:top-0 md:h-screen md:overflow-y-auto z-20">
      <div className="p-5">
        {/* PillSync Logo Brand */}
        <Link href="/" className="flex items-center group">
          <div className="w-12 h-12 bg-[#0b386b]/5 shrink-0 group-hover:bg-[#0b386b]/10 transition-colors">
            <img src="/logo.png" alt="" />
          </div>
          <span className="text-3xl font-extrabold tracking-tight text-white">
            PillSync
          </span>
        </Link>

        {/* Navigation Links */}
        <nav className="mt-6 space-y-1.5">
          {navLinks.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between px-4 py-3 text-sm font-semibold transition-all group ${isActive
                  ? "bg-[#2563eb] text-white font-bold shadow-md shadow-blue-900/30"
                  : "text-slate-300 hover:text-white hover:bg-[#0f2747]"
                  }`}
              >
                <div className="flex items-center gap-3 truncate">
                  <Icon
                    className={`w-5 h-5 shrink-0 transition-transform group-hover:scale-105 ${isActive ? "text-white" : "text-slate-400 group-hover:text-white"
                      }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>

                {item.badge && (
                  <span className="text-[10px] font-mono font-bold bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full shrink-0 shadow-2xs">
                    {item.badge}
                  </span>
                )}

                {item.badgeCount && (
                  <span className="text-[10px] font-mono font-bold bg-rose-500 text-white px-2 py-0.5 rounded-full shrink-0 shadow-2xs">
                    {item.badgeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Logout Button */}
      <div className="p-5 border-t border-[#122e50]">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-4 py-3 text-slate-400 hover:text-red-300 hover:bg-red-500/10 rounded-xl text-sm font-semibold transition-colors"
        >
          <LogOut className="w-5 h-5" />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
