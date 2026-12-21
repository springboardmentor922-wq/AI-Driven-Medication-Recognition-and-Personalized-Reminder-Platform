
import Sidebar from "../components/Sidebar";

export default function DashboardLayout({
  user,
  onLogout,
  children
}) {
  return (
    <div className="dashboard-shell">
      <Sidebar user={user} onLogout={onLogout} />

      <main className="dashboard-main">
        {children}
      </main>
    </div>
  );
}
