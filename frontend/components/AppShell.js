"use client";
import React from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PortalSidebar from "@/components/PortalSidebar";
import PortalHeader from "@/components/PortalHeader";
import DosageReminderManager from "@/components/DosageReminderManager";

// List of routes that belong to the portal / dashboard layout
const PORTAL_ROUTES = [
  "/dashboard",
  "/medications",
  "/prescriptions",
  "/schedule",
  "/refills",
  "/history",
  "/reports",
  "/caregiver-access",
  "/caregiver/dashboard",
  "/caregiver/patients",
  "/caregiver/alerts",
  "/caregiver/refills",
  "/caregiver/reports",
  "/caregiver/profile",
  "/admin/dashboard",
  "/admin/users",
  "/admin/assignments",
  "/admin/activity",
  "/admin/analytics",
  "/admin/settings",
  "/admin/profile",
];

export default function AppShell({ children }) {
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();

  const isPortalRoute = PORTAL_ROUTES.some((route) => pathname === route || pathname.startsWith(route + "/"));

  // If on ANY portal route:
  // Render the persistent full-display dashboard shell:
  // Left: PortalSidebar (always docked)
  // Right: Option content (Dashboard, Medications, Prescriptions, Schedule, etc.)
  if (isPortalRoute) {
    return (
      <div className="min-h-screen w-full flex flex-col md:flex-row bg-[#f1f5f9] text-slate-800">
        <PortalSidebar />
        <div className="flex-1 flex flex-col min-w-0 min-h-screen">
          <PortalHeader />
          <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
            {children}
          </main>
          <DosageReminderManager />
        </div>
      </div>
    );
  }

  // ALL PUBLIC PAGES: ('/', '/login', '/register')
  // Retains the exact standard top Navbar and Footer
  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-900">
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {children}
      </main>
      <Footer />
    </div>
  );
}
