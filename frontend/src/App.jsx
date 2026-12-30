import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "./layouts/AppLayout.jsx";
import ProtectedRoute, { roleHome } from "./components/ProtectedRoute.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import LandingPage from "./pages/LandingPage.jsx";
import { LoginPage, RegisterPage } from "./pages/AuthPages.jsx";
import { PatientDashboard, PatientProfilePage } from "./pages/PatientPages.jsx";
import {
  MedicationHistoryPage,
  MedicinesPage,
  RefillManagementPage,
  SchedulePage,
} from "./pages/MedicinePages.jsx";
import { PatientReportsPage, SettingsPage } from "./pages/DashboardPages.jsx";
import {
  AssignedPatientPage,
  CaregiverAdherencePage,
  CaregiverDashboard,
  CaregiverHistoryPage,
  CaregiverNotificationsPage,
  CaregiverPatientsPage,
  CaregiverProfilePage,
  CaregiverRefillAlertsPage,
  CaregiverSchedulePage,
  CaregiverSettingsPage,
} from "./pages/CaregiverPages.jsx";
import { AdminDashboard, AdminUsersPage, AdminAssignmentsPage, AdminProfilePage } from "./pages/AdminPages.jsx";

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="screen-center"><span className="spinner" />Loading PillSync…</div>;
  return <Navigate to={user ? roleHome(user.role || user.role_name) : "/welcome"} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/welcome" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          {/* Patient Routes */}
          <Route path="/patient" element={<ProtectedRoute roles={["patient"]} />}>
            <Route index element={<PatientDashboard />} />
            <Route path="medicines" element={<MedicinesPage />} />
            <Route path="schedule" element={<SchedulePage />} />
            <Route path="history" element={<MedicationHistoryPage />} />
            <Route path="reports" element={<PatientReportsPage />} />
            <Route path="refills" element={<RefillManagementPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="profile" element={<PatientProfilePage />} />
          </Route>

          {/* Caregiver Routes */}
          <Route path="/caregiver" element={<ProtectedRoute roles={["caregiver"]} />}>
            <Route index element={<CaregiverDashboard />} />
            <Route path="patients" element={<CaregiverPatientsPage />} />
            <Route path="patients/:patientId" element={<AssignedPatientPage />} />
            <Route path="schedule" element={<CaregiverSchedulePage />} />
            <Route path="history" element={<CaregiverHistoryPage />} />
            <Route path="adherence" element={<CaregiverAdherencePage />} />
            <Route path="refills" element={<CaregiverRefillAlertsPage />} />
            <Route path="notifications" element={<CaregiverNotificationsPage />} />
            <Route path="profile" element={<CaregiverProfilePage />} />
            <Route path="settings" element={<CaregiverSettingsPage />} />
          </Route>

          {/* Admin Routes */}
          <Route path="/admin" element={<ProtectedRoute roles={["admin"]} />}>
            <Route index element={<AdminDashboard />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="assignments" element={<AdminAssignmentsPage />} />
            <Route path="profile" element={<AdminProfilePage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
