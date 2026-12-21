import {
  Activity,
  LayoutDashboard,
  Pill,
  CalendarClock,
  ScanLine,
  ChartNoAxesCombined,
  UserRound,
  Users,
  FileText,
  Bell,
  ShieldCheck,
  LogOut,
  Package,
  HeartHandshake,
  Settings,
} from "lucide-react";

import { NavLink, useNavigate } from "react-router-dom";
import { logout } from "../api/client";

const menus = {
  patient: [
    { label: "Dashboard", path: "/app", icon: LayoutDashboard, end: true },
    { label: "Medications", path: "/app/medications", icon: Pill },
    { label: "Reminders", path: "/app/reminders", icon: CalendarClock },
    { label: "Scan & Import", path: "/app/scan", icon: ScanLine },
    { label: "Analytics", path: "/app/analytics", icon: ChartNoAxesCombined },
    {label: "Refill Engine",path: "/app/refill-engine",icon: Package },
    { label: "Reports", path: "/app/reports", icon: FileText },
    { label: "Notifications", path: "/app/notifications", icon: Bell },
    { label: "Profile", path: "/app/profile", icon: UserRound }
  ],

  caregiver: [
    { label: "Dashboard", path: "/app", icon: LayoutDashboard, end: true },
    { label: "My Patients", path: "/app/patients", icon: Users },
    { label: "Reports", path: "/app/reports", icon: FileText },
    { label: "Alerts", path: "/app/alerts", icon: Bell },
    { label: "Profile", path: "/app/profile", icon: UserRound }
  ],

  admin: [
    {
      label: "Dashboard",
      path: "/app",
      icon: LayoutDashboard,
    },
    {
      label: "User Management",
      path: "/app/users",
      icon: Users,
    },
    {
      label: "Caregiver Assignments",
      path: "/app/assignments",
      icon: HeartHandshake,
    },
    {
      label: "Platform Activities",
      path: "/app/activities",
      icon: Activity,
    },
    {
      label: "Notification Settings",
      path: "/app/notification-settings",
      icon: Bell,
    },
    {
      label: "Platform Analytics",
      path: "/app/analytics",
      icon: ChartNoAxesCombined,
    },
    {
      label: "System Settings",
      path: "/app/system",
      icon: Settings,
    },
  ]
};

export default function Sidebar({ user, onLogout }) {
  const navigate = useNavigate();
  const role = user?.role || "patient";
  const items = menus[role] || menus.patient;

  function handleLogout() {
    logout();
    onLogout?.();
    navigate("/login", { replace: true });
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="brand-icon">
          <Activity size={23} />
        </span>
        <span>PillSync</span>
      </div>

      <p className="sidebar-label">WORKSPACE</p>

      <nav className="sidebar-menu">
  {items.map(({ label, path, icon: Icon, end }) => (
    <NavLink
      key={path + label}
      to={path}
      end={Boolean(end)}
      className={({ isActive }) =>
        `sidebar-link ${isActive ? "active" : ""}`
      }
    >
      <Icon size={19} />
      <span>{label}</span>
    </NavLink>
  ))}

  {/* Mobile logout - last item in horizontal navigation */}
  <button
    type="button"
    className="mobile-logout-link"
    onClick={handleLogout}
  >
    <LogOut size={17} />
    <span>Sign out</span>
  </button>
</nav>

      <div className="sidebar-bottom">
        <div className="user-summary">
          <div className="user-avatar">
            {(user?.name || user?.email || "U")
              .charAt(0)
              .toUpperCase()}
          </div>

          <div className="user-details">
            <strong>{user?.name || "PillSync User"}</strong>
            <span>
              {role.charAt(0).toUpperCase() + role.slice(1)}
            </span>
          </div>
        </div>

        <button className="logout-button" onClick={handleLogout}>
          <LogOut size={17} />
          Sign out
        </button>
      </div>
    </aside>
  );
}