import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  AlarmClock, BarChart3, Bell, CalendarDays, Check, CheckCircle2, ChevronDown,
  History, LayoutDashboard, LogOut, PackageCheck, Pill, Settings,
  Shield, ShieldCheck, UserRound, Users, X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { Brand, Button, Notice } from "../components/UI.jsx";
import api, { getErrorMessage } from "../services/api.js";
import { playAlarmSound, unlockAlarmSound } from "../services/alarm.js";
import { formatMedicineDose, formatReminderMessage } from "../services/medicines.js";
import { registerFirebaseDevice } from "../services/firebaseMessaging.js";

const navByRole = {
  patient: [
    ["Dashboard", "/patient", LayoutDashboard],
    ["My Medicines", "/patient/medicines", Pill],
    ["Schedule", "/patient/schedule", CalendarDays],
    ["Dose History", "/patient/history", History],
    ["Adherence Reports", "/patient/reports", BarChart3],
    ["Refill Management", "/patient/refills", PackageCheck],
    ["Settings", "/patient/settings", Settings],
    ["My Profile", "/patient/profile", UserRound],
  ],
  caregiver: [
    ["Dashboard", "/caregiver", LayoutDashboard],
    ["Assigned Patients", "/caregiver/patients", Users],
    ["Medication Schedule", "/caregiver/schedule", CalendarDays],
    ["Medication History", "/caregiver/history", History],
    ["Adherence Reports", "/caregiver/adherence", BarChart3],
    ["Refill Alerts", "/caregiver/refills", PackageCheck],
    ["Notifications", "/caregiver/notifications", Bell],
    ["My Profile", "/caregiver/profile", UserRound],
    ["Settings", "/caregiver/settings", Settings],
  ],
  admin: [
    ["Dashboard", "/admin", LayoutDashboard],
    ["Manage Users", "/admin/users", Users],
    ["Patient-Caregiver Assignments", "/admin/assignments", Shield],
    ["My Profile", "/admin/profile", UserRound],
  ],
};

const notificationPathByRole = {
  patient: "/patient/settings",
  caregiver: "/caregiver/notifications",
  admin: "/admin/users",
};

const foodLabels = {
  none: "No food restrictions",
  before: "Before food",
  after: "After food",
  with: "With food",
};

function formatTime(isoString) {
  if (!isoString) return "";
  const timePart = isoString.includes("T") ? isoString.split("T")[1] : isoString;
  const [hStr, mStr] = timePart.split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 || 12;
  return `${displayH}:${m.toString().padStart(2, "0")} ${period}`;
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const role = user?.role || user?.role_name || "patient";
  const links = navByRole[role] || [];

  useEffect(() => {
    if (
      role !== "patient"
      || localStorage.getItem("pillsync_reminders_enabled") === "false"
      || !("Notification" in window)
      || Notification.permission !== "granted"
    ) return;
    registerFirebaseDevice().catch((pushError) => {
      console.error("Could not register this device for Firebase medication reminders.", pushError);
    });
  }, [role, user?.user_id]);

  const activePage = links.find(([, path]) => {
    const routePath = path.split("?")[0];
    if (location.pathname === routePath) return true;
    if (routePath !== `/${role}` && location.pathname.startsWith(`${routePath}/`)) return true;
    return false;
  })?.[0] || "Dashboard";

  const profilePath = `/${role}/profile`;
  const today = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(new Date());

  // In-App Reminder Monitor State
  const [activeReminder, setActiveReminder] = useState(null);
  const [showSnoozeMenu, setShowSnoozeMenu] = useState(false);
  const [remindingBusy, setRemindingBusy] = useState(false);
  const [reminderError, setReminderError] = useState("");
  const notifiedDosesRef = useRef(new Set());

  useEffect(() => {
    if (role !== "patient") return undefined;
    let unlocked = false;
    let unlocking = false;

    async function unlockOnInteraction() {
      if (unlocked || unlocking) return;
      unlocking = true;
      try {
        unlocked = await unlockAlarmSound();
      } catch (audioError) {
        console.error("Could not enable medication alarm audio.", audioError);
      } finally {
        unlocking = false;
      }
      if (unlocked) {
        document.removeEventListener("pointerdown", unlockOnInteraction);
        document.removeEventListener("keydown", unlockOnInteraction);
        setReminderError("");
      }
    }

    document.addEventListener("pointerdown", unlockOnInteraction);
    document.addEventListener("keydown", unlockOnInteraction);
    return () => {
      document.removeEventListener("pointerdown", unlockOnInteraction);
      document.removeEventListener("keydown", unlockOnInteraction);
    };
  }, [role]);

  useEffect(() => {
    if (!activeReminder) return undefined;
    let playing = false;
    const playSound = async () => {
      if (playing || document.visibilityState !== "visible" || localStorage.getItem("pillsync_reminders_enabled") === "false") return;
      playing = true;
      try {
        if (!(await playAlarmSound())) {
          setReminderError("Alarm audio is unavailable in this browser. The on-screen reminder is still active.");
        } else {
          setReminderError("");
        }
      } catch (audioError) {
        console.error("Could not play the medication alarm.", audioError);
        setReminderError("Could not play the medication alarm. The on-screen reminder is still active.");
      } finally {
        playing = false;
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") playSound();
    };
    playSound();
    const interval = window.setInterval(playSound, 6000);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [activeReminder]);

  // In-app reminder polling runs only while the patient application is visible.
  useEffect(() => {
    if (role !== "patient") return;

    let isMounted = true;

    async function checkReminders() {
      if (document.visibilityState !== "visible") return;
      const remindersEnabled = localStorage.getItem("pillsync_reminders_enabled") !== "false";
      if (!remindersEnabled) return;

      try {
        const now = new Date();
        const todayStr = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        const { data } = await api.get(`/medicines/schedule?date=${todayStr}`);
        if (!isMounted) return;
        setReminderError("");

        const slots = data?.items || [];

        const notifiedStorageKey = `pillsync_notified:${user?.user_id || "patient"}`;
        const [storedDate, storedKeys = ""] = (localStorage.getItem(notifiedStorageKey) || "").split("|");
        const keysForDate = storedDate === todayStr ? storedKeys.split(",") : [];

        // Reminders are generated only while this page is open; do not alert early.
        const dueSlot = slots.find((slot) => {
          if (!slot.reminders_enabled || slot.status === "taken") return false;

          const targetTimeValue = slot.snoozed_until || slot.scheduled_for;
          const targetTime = new Date(targetTimeValue);

          const diffMinutes = (targetTime.getTime() - now.getTime()) / 60000;
          const overdueLimit = slot.snoozed_until ? 120 : 60;
          const doseKey = `${user?.user_id || "patient"}-${slot.medicine_id}-${slot.scheduled_for}-${targetTimeValue}`;
          return diffMinutes <= 0 && diffMinutes >= -overdueLimit && !notifiedDosesRef.current.has(doseKey) && !keysForDate.includes(doseKey);
        });

        if (dueSlot) {
          const targetTimeValue = dueSlot.snoozed_until || dueSlot.scheduled_for;
          const doseKey = `${user?.user_id || "patient"}-${dueSlot.medicine_id}-${dueSlot.scheduled_for}-${targetTimeValue}`;
          notifiedDosesRef.current.add(doseKey);
          localStorage.setItem(notifiedStorageKey, `${todayStr}|${[...keysForDate, doseKey].join(",")}`);
          setActiveReminder(dueSlot);

          if (dueSlot.notification_preference === "browser" && "Notification" in window && Notification.permission === "granted") {
            try {
              new Notification(`PillSync: Time for ${dueSlot.name}`, {
                body: formatReminderMessage(dueSlot, formatTime(dueSlot.scheduled_for)),
                icon: "/favicon.ico",
              });
            } catch (notificationError) {
              console.error("Could not display the browser notification.", notificationError);
            }
          }
        }
      } catch (reminderError) {
        console.error("Could not check the medication reminder schedule.", reminderError);
        if (isMounted) setReminderError(getErrorMessage(reminderError, "Could not check your medication schedule."));
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") checkReminders();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    checkReminders();
    const interval = setInterval(checkReminders, 25000); // Poll every 25 seconds

    return () => {
      isMounted = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [role, user?.user_id]);

  // Handle Dose Confirmation from Reminder Banner
  async function handleTakeReminderDose() {
    if (!activeReminder) return;
    setRemindingBusy(true);
    setReminderError("");
    try {
      await api.post(`/medicines/${activeReminder.medicine_id}/doses`, {
        scheduled_for: activeReminder.scheduled_for,
        status: "taken",
      });
      setActiveReminder(null);
      // Dispatch custom window event so child pages can reload their schedule
      window.dispatchEvent(new CustomEvent("pillsync_dose_updated"));
    } catch (e) {
      setReminderError(getErrorMessage(e, "Could not record this dose."));
    } finally {
      setRemindingBusy(false);
    }
  }

  // Handle Snooze from Reminder Banner
  async function handleSnoozeReminderDose(minutes) {
    if (!activeReminder) return;
    setRemindingBusy(true);
    setReminderError("");
    try {
      await api.post(`/medicines/${activeReminder.medicine_id}/doses`, {
        scheduled_for: activeReminder.scheduled_for,
        status: "snoozed",
        snooze_minutes: minutes,
      });
      setShowSnoozeMenu(false);
      setActiveReminder(null);
      window.dispatchEvent(new CustomEvent("pillsync_dose_updated"));
    } catch (e) {
      setReminderError(getErrorMessage(e, "Could not snooze this reminder."));
    } finally {
      setRemindingBusy(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className={`app-shell ${role === "admin" ? "admin-shell" : ""}`}>
      <aside className="sidebar">
        <div className="sidebar-header">
          <NavLink to={`/${role}`} className="sidebar-brand">
            <Brand inverse />
          </NavLink>
          <span className="sidebar-subtitle">Medication Management</span>
        </div>

        <NavLink to={profilePath} className="sidebar-profile">
          <span className="avatar avatar-blue">{user?.full_name?.[0]?.toUpperCase() || "U"}</span>
          <span className="sidebar-profile-copy">
            <strong>{user?.full_name || "Account"}</strong>
            <small>{role} care portal</small>
          </span>
        </NavLink>

        <div className="workspace-label">MAIN NAVIGATION</div>

        <nav className="side-nav" aria-label="Main navigation">
          {links.map(([label, path, Icon]) => (
            <NavLink
              key={path}
              to={path}
              end={path === `/${role}`}
              aria-label={label}
              title={label}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-note">
            <ShieldCheck size={18} />
            <div>
              <strong>Private & Secure</strong>
              <small>HIPAA-aligned data model</small>
            </div>
          </div>
          <button className="signout-link" onClick={handleLogout}>
            <LogOut size={17} />
            <span>{role === "admin" ? "Logout" : "Sign out"}</span>
          </button>
        </div>
      </aside>

      <main className="main-area">
        {/* Active In-App Reminder Top Banner (Module 3) */}
        {activeReminder && (
          <div
            style={{
              position: "sticky",
              top: 0,
              zIndex: 100,
              background: "linear-gradient(90deg, #1e3a8a 0%, #2563eb 100%)",
              color: "#fff",
              padding: "12px 24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
              boxShadow: "0 4px 18px rgba(0,0,0,0.18)",
              animation: "fadeIn 0.2s ease-in-out",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: "50%",
                  background: "rgba(255,255,255,0.2)",
                  display: "grid",
                  placeItems: "center",
                  animation: "pulse 1.8s infinite",
                }}
              >
                <Bell size={20} />
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "1px", background: "#fef08a", color: "#854d0e", padding: "2px 7px", borderRadius: 4 }}>
                    MEDICATION DUE NOW
                  </span>
                  <span style={{ fontSize: 12, opacity: 0.9 }}>
                    Scheduled for {formatTime(activeReminder.scheduled_for)}
                  </span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, marginTop: 2 }}>
                  {activeReminder.name} · {formatMedicineDose(activeReminder)}
                  {activeReminder.food_instruction && activeReminder.food_instruction !== "none" && (
                    <span style={{ fontWeight: 400, opacity: 0.9 }}> · {foodLabels[activeReminder.food_instruction]}</span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, position: "relative" }}>
              <button
                type="button"
                onClick={handleTakeReminderDose}
                disabled={remindingBusy}
                style={{
                  background: "#16a34a",
                  color: "#fff",
                  border: "none",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                }}
              >
                <Check size={15} /> {remindingBusy ? "Recording…" : "I Have Taken This"}
              </button>

              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => setShowSnoozeMenu(!showSnoozeMenu)}
                  disabled={remindingBusy}
                  style={{
                    background: "rgba(255,255,255,0.18)",
                    color: "#fff",
                    border: "1px solid rgba(255,255,255,0.3)",
                    borderRadius: 8,
                    padding: "8px 14px",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <AlarmClock size={14} /> Snooze <ChevronDown size={12} />
                </button>

                {showSnoozeMenu && (
                  <div
                    style={{
                      position: "absolute",
                      top: "100%",
                      right: 0,
                      marginTop: 6,
                      background: "#fff",
                      color: "#0f172a",
                      borderRadius: 10,
                      boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
                      padding: 6,
                      minWidth: 150,
                      zIndex: 110,
                    }}
                  >
                    <div style={{ fontSize: 10, fontWeight: 700, color: "#64748b", padding: "4px 8px", textTransform: "uppercase" }}>
                      Remind me in:
                    </div>
                    {[10, 15, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => handleSnoozeReminderDose(mins)}
                        style={{
                          display: "block",
                          width: "100%",
                          textAlign: "left",
                          padding: "6px 8px",
                          fontSize: 12,
                          background: "none",
                          border: "none",
                          borderRadius: 6,
                          cursor: "pointer",
                          color: "#1e293b",
                        }}
                        onMouseEnter={(e) => (e.target.style.background = "#f1f5f9")}
                        onMouseLeave={(e) => (e.target.style.background = "none")}
                      >
                        ⏰ {mins} minutes
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveReminder(null)}
                title="Dismiss banner"
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#fff",
                  cursor: "pointer",
                  padding: 4,
                  opacity: 0.8,
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <X size={18} />
              </button>
            </div>
          </div>
        )}

        <header className="topbar">
          <div className="mobile-brand">
            <Brand inverse />
          </div>
          <div className="topbar-context">
            <span className="topbar-kicker">{role} care workspace <span aria-hidden="true">/</span> {today}</span>
            <strong>{activePage}</strong>
          </div>
          <div className="topbar-spacer" />
          <div className="topbar-date">
            <CalendarDays size={16} />
            <span>{today}</span>
          </div>
          {role !== "admin" && <NavLink
            className="topbar-notification"
            to={notificationPathByRole[role] || "/admin"}
            aria-label="Notifications"
            title="Notifications"
          >
            <Bell size={18} />
          </NavLink>}
          <NavLink to={profilePath} className="account-chip">
            <span className="avatar avatar-blue">{user?.full_name?.[0]?.toUpperCase() || "U"}</span>
            <span className="account-name">
              {user?.full_name || "Account"}
              <small>{role}</small>
            </span>
          </NavLink>
          <button
            className="topbar-mobile-logout"
            onClick={handleLogout}
            aria-label={role === "admin" ? "Logout" : "Sign out"}
            title={role === "admin" ? "Logout" : "Sign out"}
          >
            <LogOut size={18} />
          </button>
        </header>

        <div className="content-area">
          <Notice>{reminderError}</Notice>
          <Outlet />
        </div>

        <footer className="app-footer">
          <ShieldCheck size={14} /> PillSync · Your medication care, connected
        </footer>
      </main>
    </div>
  );
}
