
import { useEffect } from "react";

import {
  Pill,
  CalendarDays,
  Bell,
  LogOut,
  LayoutDashboard,
  UserRound,
  Users,
  BarChart3,
  Settings,
  FileText,
  ClipboardCheck,
  UserCog,
  History,
  RefreshCw,
} from "lucide-react";

import {
  NavLink,
  Outlet,
  useNavigate,
} from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import "./DashboardLayout.css";

function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const role = user?.role?.toLowerCase();

  // Apply saved theme throughout the application.
  useEffect(() => {
    const applyTheme = () => {
      try {
        const saved = localStorage.getItem("pillsync_settings");
        const settings = saved ? JSON.parse(saved) : {};
        const selectedTheme =
          settings.theme === "dark" ? "dark" : "light";

        document.documentElement.setAttribute(
          "data-theme",
          selectedTheme
        );
      } catch (error) {
        console.error("Unable to apply PillSync theme:", error);
        document.documentElement.setAttribute("data-theme", "light");
      }
    };

    applyTheme();

    // Update when Settings saves a new theme.
    window.addEventListener("pillsync-settings-updated", applyTheme);

    // Update if settings change in another browser tab.
    window.addEventListener("storage", applyTheme);

    return () => {
      window.removeEventListener(
        "pillsync-settings-updated",
        applyTheme
      );
      window.removeEventListener("storage", applyTheme);
    };
  }, []);

  const patientMenu = [
    { name: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
    { name: "Medicines", icon: Pill, path: "/medicines" },
    { name: "Prescription OCR", icon: FileText, path: "/prescriptions" },
    { name: "Refill Prediction", icon: RefreshCw, path: "/refill-prediction" },
    { name: "Schedules", icon: CalendarDays, path: "/schedules" },
    { name: "Dose Tracking", icon: ClipboardCheck, path: "/doses" },
    { name: "Medication Calendar", icon: CalendarDays, path: "/calendar" },
    { name: "Notifications", icon: Bell, path: "/notifications" },
    { name: "Caregivers", icon: Users, path: "/caregivers" },
    { name: "Analytics", icon: BarChart3, path: "/analytics" },
    { name: "My Profile", icon: UserRound, path: "/profile" },
    { name: "Settings", icon: Settings, path: "/settings" },
  ];

  const caregiverMenu = [
    { name: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
    { name: "My Patients", icon: Users, path: "/caregiver/patients" },
    { name: "Patient Monitoring", icon: ActivityIcon, path: "/caregiver/monitoring" },
    { name: "My Profile", icon: UserRound, path: "/profile" },
    { name: "Settings", icon: Settings, path: "/settings" },
  ];

  const adminMenu = [
    { name: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
    { name: "User Management", icon: UserCog, path: "/admin/users" },
    { name: "Audit Logs", icon: History, path: "/admin/audit-logs" },
    { name: "My Profile", icon: UserRound, path: "/profile" },
    { name: "Settings", icon: Settings, path: "/settings" },
  ];

  const menuItems =
    role === "admin"
      ? adminMenu
      : role === "caregiver"
      ? caregiverMenu
      : patientMenu;

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Pill size={28} />
          <span>PillSync</span>
        </div>

        <p className="menu-heading">MAIN MENU</p>

        <nav className="sidebar-nav">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.name}
                to={item.path}
                end={item.path === "/dashboard"}
                className={({ isActive }) =>
                  isActive ? "sidebar-link active" : "sidebar-link"
                }
              >
                <Icon size={19} />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>

        <button className="sidebar-logout" onClick={handleLogout}>
          <LogOut size={19} />
          <span>Logout</span>
        </button>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h1>PillSync</h1>
            <p>Welcome back, {user?.name || "User"}!</p>
          </div>

          <div className="dashboard-user">
            <UserRound size={22} />
            <span>{role || "patient"}</span>
          </div>
        </header>

        <Outlet />
      </main>
    </div>
  );
}

function ActivityIcon(props) {
  return <ClipboardCheck {...props} />;
}

export default DashboardLayout;
