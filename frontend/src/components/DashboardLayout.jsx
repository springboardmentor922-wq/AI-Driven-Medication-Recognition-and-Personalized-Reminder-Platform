
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  UserRound,
  Pill,
  CalendarDays,
  ClipboardList,
  Bell,
  Settings,
  Menu,
  X,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const navigation = {
  patient: [
    { label: "Dashboard", path: "/patient/dashboard", icon: LayoutDashboard, available: true },
    { label: "My Profile", path: "/patient/profile", icon: UserRound, available: true },
    { label: "My Medications", path: "/patient/medications", icon: Pill, available: true },
    { label: "Medication Schedule", path: "/patient/schedule", icon: CalendarDays, available: true },
    { label: "Medication History", path: "/patient/history", icon: ClipboardList, available: true },
    { label: "Notifications & Integrations", path: "/patient/notifications", icon: Bell, available: true },
  ],
  caregiver: [
    { label: "Dashboard", path: "/caregiver/dashboard", icon: LayoutDashboard, available: true },
    { label: "My Profile", path: "/caregiver/profile", icon: UserRound, available: true },
  ],
  admin: [
    { label: "Dashboard", path: "/admin/dashboard", icon: LayoutDashboard, available: true },
  ],
};

export default function DashboardLayout({ title, subtitle, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const role = user?.role || "patient";
  const links = navigation[role] || navigation.patient;
  const userName = user?.full_name || user?.name || "User";

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handleNavigation = (item) => {
    if (!item.available) return;

    navigate(item.path);
    setMobileOpen(false);
  };

  return (
    <div className="app-shell">
      {mobileOpen && (
        <button
          className="sidebar-overlay"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-icon">
            <Pill size={23} />
          </div>

          <div>
            <h2>PillSync</h2>
            <span>Healthcare Platform</span>
          </div>

          <button
            className="mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-section-label">WORKSPACE</div>

        <nav className="sidebar-nav">
          {links.filter((item) => item.available).map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;

            return (
              <button
                key={item.path}
                className={`nav-item ${active ? "active" : ""}`}
                onClick={() => handleNavigation(item)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
                {active && <ChevronRight size={16} />}
              </button>
            );
          })}
        </nav>

        {role === "patient" && (
          <>
            <div className="sidebar-section-label coming-label">
              MILESTONE 2
            </div>

            <nav className="sidebar-nav">
              {links.filter((item) => !item.available).map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    className="nav-item nav-disabled"
                    key={item.path}
                    title="This page is under development"
                  >
                    <Icon size={19} />
                    <span>{item.label}</span>
                    <span className="coming-soon-tag">Soon</span>
                  </div>
                );
              })}
            </nav>
          </>
        )}

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <div className="help-icon">
              <Settings size={18} />
            </div>

            <div>
              <strong>Need assistance?</strong>
              <span>Contact your administrator</span>
            </div>
          </div>

          <button className="sidebar-logout" onClick={handleLogout}>
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={22} />
            </button>

            <div>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>

          <div className="topbar-user">
            <div className="user-avatar">{initials || "U"}</div>

            <div className="user-details">
              <strong>{userName}</strong>
              <span>{role.charAt(0).toUpperCase() + role.slice(1)}</span>
            </div>
          </div>
        </header>

        <section className="page-content">{children}</section>
      </main>
    </div>
  );
}
