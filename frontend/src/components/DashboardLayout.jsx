import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Pill, LayoutDashboard, UserCircle, LogOut, Menu, X, Bell, Users, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV = {
  patient: [
    { to: "/patient", label: "Dashboard", Icon: LayoutDashboard, end: true },
    { to: "/patient/profile", label: "My Profile", Icon: UserCircle },
  ],
  caregiver: [
    { to: "/caregiver", label: "Dashboard", Icon: LayoutDashboard, end: true },
    { to: "/caregiver/profile", label: "My Profile", Icon: UserCircle },
  ],
  admin: [
    { to: "/admin", label: "Dashboard", Icon: ShieldCheck, end: true },
    { to: "/admin/users", label: "Users", Icon: Users },
  ],
};

export default function DashboardLayout({ title, subtitle, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  const initials = (user?.full_name || "?")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Dark overlay on mobile when the menu is open */}
      {open && (
        <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-blue-950 text-white flex flex-col p-5 transition-transform lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Pill className="h-8 w-8 text-blue-400" />
            <span className="text-2xl font-bold">PillSync</span>
          </div>
          <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="mt-8 flex items-center gap-3">
          <div className="h-12 w-12 rounded-full bg-blue-600 flex items-center justify-center font-semibold">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="font-semibold truncate">{user?.full_name}</div>
            <span className="text-xs rounded-full bg-blue-600 px-2 py-0.5 capitalize">{user?.role}</span>
          </div>
        </div>

        <nav className="mt-8 space-y-1 flex-1">
          {(NAV[user?.role] || []).map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                  isActive ? "bg-blue-600 text-white" : "text-blue-100 hover:bg-blue-900"
                }`
              }
            >
              <Icon className="h-5 w-5" />
              {label}
            </NavLink>
          ))}
        </nav>

        <button
          onClick={handleLogout}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-blue-100 hover:bg-blue-900"
        >
          <LogOut className="h-5 w-5" />
          Logout
        </button>
      </aside>

      {/* Main area */}
      <div className="flex-1 min-w-0">
        <header className="flex items-center justify-between gap-4 bg-white border-b border-slate-200 px-4 sm:px-8 py-4">
          <div className="flex items-center gap-3">
            <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-6 w-6 text-slate-700" />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{title}</h1>
              {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button className="rounded-full border border-slate-200 p-2 text-slate-500" aria-label="Notifications">
              <Bell className="h-5 w-5" />
            </button>
            <div className="h-10 w-10 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-semibold">
              {initials}
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-8">{children}</main>
      </div>
    </div>
  );
}