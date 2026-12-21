import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { NotificationProvider } from "./context/NotificationContext";
import Layout from "./components/Layout";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import MedicationsPage from "./pages/MedicationsPage";
import RemindersPage from "./pages/RemindersPage";
import CalendarPage from "./pages/CalendarPage";
import OCRScannerPage from "./pages/OCRScannerPage";
import RefillEnginePage from "./pages/RefillEnginePage";
import AnalyticsPage from "./pages/AnalyticsPage";
import CaregiverPage from "./pages/CaregiverPage";
import AdminPage from "./pages/AdminPage";
import SettingsPage from "./pages/SettingsPage";

function getDefaultTabForRole(role) {
  if (role === "admin") return "admin";
  if (role === "caregiver") return "caregiver";
  return "dashboard";
}

function AppShell() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState("dashboard");

  useEffect(() => {
    if (user?.role) {
      setActiveTab(getDefaultTabForRole(user.role));
    }
  }, [user?.id, user?.role]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
        Initializing PillSync...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const renderPage = () => {
    switch (activeTab) {
      case "dashboard":
        return <DashboardPage onNavigate={setActiveTab} />;
      case "medications":
        return <MedicationsPage />;
      case "reminders":
        return <RemindersPage onNavigate={setActiveTab} />;
      case "calendar":
        return <CalendarPage />;
      case "ocr":
        return <OCRScannerPage />;
      case "refill":
        return <RefillEnginePage />;
      case "analytics":
        return <AnalyticsPage />;
      case "caregiver":
        return <CaregiverPage />;
      case "admin":
        return user.role === "admin" ? <AdminPage /> : <DashboardPage onNavigate={setActiveTab} />;
      case "settings":
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={setActiveTab} />;
    }
  };

  return (
    <Layout activeTab={activeTab} setActiveTab={setActiveTab}>
      {renderPage()}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <AppShell />
      </NotificationProvider>
    </AuthProvider>
  );
}
