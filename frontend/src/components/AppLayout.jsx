import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import api from "../api";
import { useAuth } from "../auth/AuthContext";
import Icon from "./Icon";

const linksByRole = {
  patient: [
    ["Dashboard", "/dashboard", "dashboard"],
    ["My Medicines", "/medicines", "medicine"],
    ["OCR Scan", "/medicines/recognize", "scan"],
    ["Schedule", "/schedules", "calendar"],
    ["Reminders", "/reminders", "clock"],
    ["Medication History", "/history", "activity"],
    ["Analytics", "/analytics/adherence", "chart"],
    ["Refills", "/refills", "capsule"],
    ["Notifications", "/notifications", "bell"],
    ["Care Team", "/care-team", "people"],
    ["Profile", "/profile", "user"],
  ],
  caregiver: [
    ["Dashboard", "/dashboard", "dashboard"],
    ["My Patients", "/care-team", "people"],
    ["Patient Medicines", "/medicines", "medicine"],
    ["Schedule", "/schedules", "calendar"],
    ["Reminders and Alerts", "/reminders", "clock"],
    ["Medication History", "/history", "activity"],
    ["Adherence Reports", "/analytics/adherence", "chart"],
    ["Refills", "/refills", "capsule"],
    ["Profile", "/profile", "user"],
  ],
  admin: [
    ["Dashboard", "/dashboard", "dashboard"],
    ["User Management", "/admin/users", "people"],
    ["Assignments", "/admin/assignments", "activity"],
    ["Analytics", "/analytics/adherence", "chart"],
    ["Profile", "/profile", "user"],
  ],
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationError, setNotificationError] = useState("");
  const primaryLinks = linksByRole[user?.role] || [];

  useEffect(() => {
    let active = true;
    if (user?.role !== "patient") {
      setUnreadCount(0);
      setNotificationError("");
      return () => {
        active = false;
      };
    }
    api
      .get("/notifications", { params: { unread_only: true } })
      .then(({ data }) => {
        if (active) {
          setUnreadCount(data.length);
          setNotificationError("");
        }
      })
      .catch(() => {
        if (active) setNotificationError("Notification count is unavailable.");
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.role]);

  useEffect(() => {
    const term = query.trim().toLocaleLowerCase();
    if (term.length < 2) {
      setSearchResults([]);
      setSearchError("");
      setSearchLoading(false);
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      setSearchError("");
      try {
        const [{ data: medicines }, { data: reminders }] = await Promise.all([
          api.get("/medicines"),
          api.get("/reminders"),
        ]);
        if (!active) return;
        const medicineById = new Map(
          medicines.map((medicine) => [medicine.id, medicine]),
        );
        const medicineMatches = medicines
          .filter((medicine) =>
            `${medicine.name} ${medicine.dosage}`.toLocaleLowerCase().includes(term),
          )
          .map((medicine) => ({
            id: `medicine-${medicine.id}`,
            title: medicine.name,
            detail: medicine.dosage,
            kind: "Medicine",
            to: "/medicines",
          }));
        const reminderMatches = reminders
          .filter((reminder) => {
            const medicine = medicineById.get(reminder.medicine_id);
            return `${medicine?.name || ""} ${reminder.status}`
              .toLocaleLowerCase()
              .includes(term);
          })
          .map((reminder) => ({
            id: `reminder-${reminder.id}`,
            title: medicineById.get(reminder.medicine_id)?.name || "Medication reminder",
            detail: `${reminder.status} · ${new Date(reminder.scheduled_for).toLocaleString()}`,
            kind: "Reminder",
            to: "/reminders",
          }));
        setSearchResults([...medicineMatches, ...reminderMatches].slice(0, 6));
      } catch (requestError) {
        if (active) {
          setSearchError(
            requestError.response?.data?.detail || "Search is temporarily unavailable.",
          );
        }
      } finally {
        if (active) setSearchLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (requestError) {
      setLogoutError(
        requestError.response?.data?.detail ||
          "Secure sign out failed. Please retry while connected.",
      );
    }
  }

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark"><Icon name="capsule" size={20} /></span>
          <span className="sidebar-brand-copy">
            <strong>PillSync</strong>
            <small>Take Care. Live Better.</small>
          </span>
        </div>
        <div className="sidebar-profile">
          <span className="avatar sidebar-profile-avatar">
            {user?.full_name?.slice(0, 1) || "P"}
          </span>
          <div className="sidebar-profile-copy">
            <strong>{user?.full_name}</strong>
            <span className="sidebar-role-pill">{user?.role}</span>
          </div>
          <Icon name="chevronDown" size={17} />
        </div>
        <button
          className="mobile-nav-toggle"
          type="button"
          aria-expanded={mobileNavOpen}
          aria-controls="primary-navigation"
          onClick={() => setMobileNavOpen((open) => !open)}
        >
          <Icon name="menu" />
          <span>Menu</span>
        </button>
        <p className="sidebar-label">MENU</p>
        <nav
          className={`sidebar-nav${mobileNavOpen ? " sidebar-nav-open" : ""}`}
          id="primary-navigation"
          aria-label="Main navigation"
        >
          {primaryLinks.map(([label, path, icon]) => (
            <NavLink
              key={path}
              to={path}
              end={path === "/dashboard"}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                `nav-link${isActive ? " nav-link-active" : ""}`
              }
            >
              <Icon name={icon} size={17} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button type="button" className="sidebar-logout" onClick={handleLogout}>
            <Icon name="logout" size={18} />
            <span>Log out</span>
          </button>
          {logoutError && <p className="error-message sidebar-error">{logoutError}</p>}
        </div>
        <div className="sidebar-decoration" aria-hidden="true">
          <svg viewBox="0 0 250 110" preserveAspectRatio="none">
            <path className="sidebar-wave-back" d="M0 29c39 18 57 8 92-8 46-21 77 17 158-3v92H0Z" />
            <path className="sidebar-wave-front" d="M0 51c36-13 65 22 107 7 50-18 83-17 143 1v50H0Z" />
            <path className="sidebar-heart" d="M125 34c-6-10-22-6-22 6 0 10 22 23 22 23s22-13 22-23c0-12-16-16-22-6Z" />
            <path className="sidebar-pulse" d="M105 48h12l5-9 7 19 6-12h11" />
          </svg>
          <p>Your Health<br /><strong>Our Priority</strong></p>
        </div>
      </aside>
      <main className="workspace-main">
        <header className="workspace-header">
          <div className="top-search-wrap">
            <label className="top-search">
              <Icon name="search" size={19} />
              <span className="sr-only">Search medicines and reminders</span>
              <input
                type="search"
                value={query}
                placeholder="Search medicines, reminders..."
                autoComplete="off"
                onFocus={() => setSearchOpen(true)}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSearchOpen(true);
                }}
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    setSearchResults([]);
                  }}
                >
                  <Icon name="close" size={15} />
                </button>
              )}
            </label>
            {searchOpen && query.trim().length >= 2 && (
              <div className="search-popover" role="listbox" aria-label="Search results">
                {searchLoading ? (
                  <p className="search-state">Searching your medications…</p>
                ) : searchError ? (
                  <p className="search-state search-error">{searchError}</p>
                ) : searchResults.length ? (
                  searchResults.map((result) => (
                    <NavLink
                      className="search-result"
                      key={result.id}
                      to={result.to}
                      role="option"
                      onClick={() => {
                        setSearchOpen(false);
                        setQuery("");
                      }}
                    >
                      <span className="search-result-icon">
                        <Icon name={result.kind === "Medicine" ? "capsule" : "clock"} size={16} />
                      </span>
                      <span className="search-result-copy">
                        <strong>{result.title}</strong>
                        <small>{result.detail}</small>
                      </span>
                      <span className="search-result-kind">{result.kind}</span>
                    </NavLink>
                  ))
                ) : (
                  <p className="search-state">No matching medicines or reminders.</p>
                )}
              </div>
            )}
          </div>
          <div className="workspace-header-actions">
            {user?.role === "patient" && (
              <NavLink
                className="header-notification"
                to="/notifications"
                aria-label="Open notifications"
                title={notificationError || "Notifications"}
              >
                <Icon name="bell" size={19} />
                {unreadCount > 0 && (
                  <span className="notification-count">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </NavLink>
            )}
            <NavLink className="header-profile" to="/profile">
              <span className="avatar avatar-small">
                {user?.full_name?.slice(0, 1) || "P"}
              </span>
              <span className="header-profile-name">{user?.full_name}</span>
              <span className="header-profile-role">{user?.role}</span>
              <Icon name="chevronDown" size={15} />
            </NavLink>
          </div>
        </header>
        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
