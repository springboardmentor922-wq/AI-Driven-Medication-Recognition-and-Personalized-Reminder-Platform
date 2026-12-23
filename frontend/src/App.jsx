import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import Icon from "./components/Icon";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./components/AppLayout";
import AdminUsersPage from "./pages/AdminUsersPage";
import AdminAssignmentsPage from "./pages/AdminAssignmentsPage";
import AssignmentsPage from "./pages/AssignmentsPage";
import AdherencePage from "./pages/AdherencePage";
import DashboardPage from "./pages/DashboardPage";
import HistoryPage from "./pages/HistoryPage";
import LoginPage from "./pages/LoginPage";
import MedicinesPage from "./pages/MedicinesPage";
import NotificationsPage from "./pages/NotificationsPage";
import OCRPage from "./pages/OCRPage";
import ProfilePage from "./pages/ProfilePage";
import RegisterPage from "./pages/RegisterPage";
import RefillsPage from "./pages/RefillsPage";
import RemindersPage from "./pages/RemindersPage";
import SchedulesPage from "./pages/SchedulesPage";

export default function App() {
  const { user } = useAuth();

  return (
    <div className={`app-shell${user ? " app-shell-authenticated" : " app-shell-public"}`}>
      <header className="site-header">
        <Link className="brand" to={user ? "/dashboard" : "/login"}>
          <span className="brand-mark"><Icon name="capsule" size={20} /></span>
          PillSync
        </Link>
        <span className="header-note">Medication care, in sync.</span>
      </header>
      <Routes>
        <Route path="/" element={<Navigate to={user ? "/dashboard" : "/login"} replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route element={<ProtectedRoute allowedRoles={["patient", "caregiver", "admin"]} />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={["patient", "caregiver"]} />}>
              <Route path="/medicines" element={<MedicinesPage />} />
              <Route path="/schedules" element={<SchedulesPage />} />
              <Route path="/reminders" element={<RemindersPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/refills" element={<RefillsPage />} />
              <Route path="/care-team" element={<AssignmentsPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={["patient", "caregiver", "admin"]} />}>
              <Route path="/analytics/adherence" element={<AdherencePage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={["patient"]} />}>
              <Route path="/medicines/recognize" element={<OCRPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="/admin/assignments" element={<AdminAssignmentsPage />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <footer className="site-footer">
        Your health information is private. Share it only with people you trust.
      </footer>
    </div>
  );
}
