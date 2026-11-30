import {
  BarChart3,
  CalendarClock,
  FileUp,
  History,
  LayoutDashboard,
  Package,
  Pill,
  Settings,
  UserCircle,
} from "lucide-react";
import AppShell from "../components/common/AppShell";

const PATIENT_NAV = [
  { to: "/patient", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/patient/medicines", label: "My Medicines", icon: Pill },
  { to: "/patient/schedule", label: "Medication Schedule", icon: CalendarClock },
  { to: "/patient/prescriptions", label: "Upload Prescription", icon: FileUp },
  { to: "/patient/history", label: "Medication History", icon: History },
  { to: "/patient/stock", label: "Medicine Stock", icon: Package },
  { to: "/patient/adherence", label: "Adherence Report", icon: BarChart3 },
  { to: "/patient/profile", label: "My Profile", icon: UserCircle },
  { to: "/patient/settings", label: "Settings", icon: Settings },
];

export default function PatientLayout({ title, subtitle, children }) {
  return (
    <AppShell navItems={PATIENT_NAV} title={title} subtitle={subtitle}>
      {children}
    </AppShell>
  );
}
