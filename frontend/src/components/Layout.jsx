import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  CalendarDays,
  Camera,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Pill,
  Settings,
  Shield,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import api from "../api/client";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["patient", "caregiver", "admin"] },
  { id: "medications", label: "Medications", icon: Pill, roles: ["patient", "caregiver", "admin"] },
  { id: "reminders", label: "Smart Reminders", icon: ClipboardList, roles: ["patient", "caregiver", "admin"] },
  { id: "calendar", label: "Medication Calendar", icon: CalendarDays, roles: ["patient", "caregiver", "admin"] },
  { id: "ocr", label: "OCR Scanner", icon: Camera, roles: ["patient", "caregiver", "admin"] },
  { id: "refill", label: "AI Refill Engine", icon: PackageCheck, roles: ["patient", "caregiver", "admin"] },
  { id: "analytics", label: "Adherence & Reports", icon: Activity, roles: ["patient", "caregiver", "admin"] },
  { id: "caregiver", label: "Caregiver Hub", icon: Users, roles: ["caregiver", "admin", "patient"] },
  { id: "admin", label: "Admin Console", icon: Shield, roles: ["admin"] },
  { id: "settings", label: "Profile & Security", icon: Settings, roles: ["patient", "caregiver", "admin"] },
];

export default function Layout({ activeTab, setActiveTab, children }) {
  const { user, profiles, activeProfileId, setActiveProfileId, logout } = useAuth();
  const { notifications, unreadCount, markRead, markAllRead, showToast } = useNotifications();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user?.role || "patient"));

  const triggerEmergencyAlert = async () => {
    if (!activeProfileId) {
      showToast("Select a patient profile first", "warning");
      return;
    }
    try {
      const res = await api.post("/notifications/emergency-caregiver-alert", {
        patient_profile_id: activeProfileId,
        message: "Urgent medication check-in requested from PillSync dashboard.",
      });
      showToast(`Emergency alert sent to ${res.data.notified_caregivers} caregiver(s)`, "warning");
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to send emergency alert", "error");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-100 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center">
              <Pill className="h-5 w-5" />
            </div>
            <div>
              <div className="font-bold text-base tracking-tight">PillSync</div>
              <div className="text-[11px] text-slate-400 capitalize">{user?.role} Portal</div>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2.5">
          {activeProfileId && (
            <button
              onClick={triggerEmergencyAlert}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-600/90 hover:bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition"
            >
              <AlertTriangle className="h-4 w-4" />
              Emergency Caregiver Alert
            </button>
          )}
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>

            {profiles.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500 hidden sm:inline">
                  Patient Profile:
                </span>
                <select
                  aria-label="Active Patient Profile"
                  value={activeProfileId || ""}
                  onChange={(e) => setActiveProfileId(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.relationship_label})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 relative">
            <button
              onClick={() => setNotifOpen((o) => !o)}
              className="relative p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="h-8 w-8 rounded-full bg-teal-100 text-teal-800 font-bold text-xs flex items-center justify-center">
                {user?.full_name?.slice(0, 2).toUpperCase()}
              </div>
              <div className="text-left">
                <div className="text-xs font-semibold text-slate-800">{user?.full_name}</div>
                <div className="text-[11px] text-slate-500 capitalize">{user?.role}</div>
              </div>
            </div>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800">Notifications</span>
                  <button
                    onClick={markAllRead}
                    className="text-xs font-semibold text-teal-600 hover:text-teal-700"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">No notifications yet.</p>
                  ) : (
                    notifications.slice(0, 12).map((n) => (
                      <div
                        key={n.id}
                        onClick={() => !n.is_read && markRead(n.id)}
                        className={`p-3.5 cursor-pointer hover:bg-slate-50 transition ${
                          !n.is_read ? "bg-teal-50/40" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-bold text-slate-800">{n.title}</span>
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                            {n.channel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
