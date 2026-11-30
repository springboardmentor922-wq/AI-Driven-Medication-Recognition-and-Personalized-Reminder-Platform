import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Bell, CheckCheck, ChevronDown, LogOut, Menu, Pill, User, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { patientService } from "../../services/patientService";

export default function AppShell({ navItems, title, subtitle, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const actionsRef = useRef(null);

  const loadNotifications = async () => {
    try {
      const data = await patientService.getNotifications();
      setNotifications(data.results || []);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (actionsRef.current && !actionsRef.current.contains(e.target)) {
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleNotificationClick = async (item) => {
    if (!item.is_read) {
      try {
        await patientService.markNotificationRead(item.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    setNotifOpen(false);
    if (item.related_url) {
      navigate(item.related_url);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await patientService.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const profilePath =
    user?.role === "caregiver"
      ? "/caregiver/profile"
      : user?.role === "admin"
      ? "/admin"
      : "/patient/profile";

  const initials = (user?.name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? "open" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-icon">
            <Pill size={20} />
          </div>
          <div>
            <div className="brand-title">PillSync</div>
            <div className="brand-sub">Medication Care</div>
          </div>
        </div>

        <div className="sidebar-user-card">
          <div className="user-avatar">{initials}</div>
          <div style={{ minWidth: 0 }}>
            <div className="sidebar-user-name">{user?.name || "User"}</div>
            <div className="sidebar-user-role">{user?.role || "member"}</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className="nav-item logout-btn" onClick={handleLogout}>
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="main-wrapper">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div>
              <h1 className="page-title">{title}</h1>
              {subtitle && <p className="page-subtitle">{subtitle}</p>}
            </div>
          </div>

          <div className="topbar-actions" ref={actionsRef}>
            <button
              type="button"
              className="icon-button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setUserMenuOpen(false);
                loadNotifications();
              }}
              aria-label="Notifications"
            >
              <Bell size={18} />
              {unreadCount > 0 && <span className="notif-badge">{unreadCount}</span>}
            </button>

            {notifOpen && (
              <div className="dropdown-panel">
                <div
                  style={{
                    padding: "12px 16px",
                    borderBottom: "1px solid var(--border-color)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <strong style={{ fontSize: "0.9rem" }}>Notifications</strong>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleMarkAllRead}
                    >
                      <CheckCheck size={14} /> Mark all read
                    </button>
                  )}
                </div>
                <div style={{ maxHeight: 340, overflowY: "auto" }}>
                  {notifications.length === 0 ? (
                    <div className="empty-state" style={{ padding: "24px 16px" }}>
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => handleNotificationClick(n)}
                        style={{
                          width: "100%",
                          textAlign: "left",
                          padding: "12px 16px",
                          border: "none",
                          borderBottom: "1px solid #f1f5f9",
                          background: n.is_read ? "#ffffff" : "#eff6ff",
                          cursor: "pointer",
                          display: "block",
                        }}
                      >
                        <div style={{ fontSize: "0.84rem", color: "#0f172a", fontWeight: n.is_read ? 400 : 600 }}>
                          {n.message}
                        </div>
                        <div style={{ fontSize: "0.74rem", color: "#64748b", marginTop: 4 }}>
                          {new Date(n.created_at).toLocaleString()}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              className="user-menu-trigger"
              onClick={() => {
                setUserMenuOpen((v) => !v);
                setNotifOpen(false);
              }}
            >
              <span>{user?.name}</span>
              <ChevronDown size={15} />
            </button>

            {userMenuOpen && (
              <div className="dropdown-panel narrow">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate(profilePath);
                  }}
                  style={{
                    width: "100%",
                    padding: "11px 14px",
                    border: "none",
                    background: "#fff",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "pointer",
                    fontSize: "0.875rem",
                    borderBottom: "1px solid #f1f5f9",
                  }}
                >
                  <User size={15} /> My Profile
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    width: "100%",
                    padding: "11px 14px",
                    border: "none",
                    background: "#fff",
                    color: "var(--danger)",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "pointer",
                    fontSize: "0.875rem",
                  }}
                >
                  <LogOut size={15} /> Logout
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="content-area">{children}</main>
      </div>
    </div>
  );
}
