import {
  BarChart3,
  CalendarClock,
  LayoutDashboard,
  
  Package,
  Settings,
  UserCircle,
  Users,
} from "lucide-react";
import AppShell from "../components/common/AppShell";

const CAREGIVER_NAV = [
  { to: "/caregiver", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/caregiver/patients", label: "Assigned Patients", icon: Users },
  { to: "/caregiver/schedule", label: "Medication Schedule", icon: CalendarClock },
  { to: "/caregiver/stock", label: "Stock Refill", icon: Package },
  { to: "/caregiver/adherence", label: "Adherence Report", icon: BarChart3 },
  { to: "/caregiver/profile", label: "My Profile", icon: UserCircle },
  { to: "/caregiver/settings", label: "Settings", icon: Settings },
];

export default function CaregiverLayout({ title, subtitle, children }) {
  return (
    <AppShell navItems={CAREGIVER_NAV} title={title} subtitle={subtitle}>
      {children}
    </AppShell>
  );
}
