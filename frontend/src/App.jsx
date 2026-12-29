
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";

import DashboardLayout from "./components/DashboardLayout";
import CaregiverDashboard from "./pages/CaregiverDashboard";
import AdminDashboard from "./pages/AdminDashboard";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Analytics from "./pages/Analytics";
import Medicines from "./pages/Medicines";
import PrescriptionOCR from "./pages/PrescriptionOCR";
import RefillPrediction from "./pages/RefillPrediction";
import Schedules from "./pages/Schedules";
import DoseTracking from "./pages/DoseTracking";
import Notifications from "./pages/Notifications";
import Caregivers from "./pages/Caregivers";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import Calendar from "./pages/Calendar";

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) return <p>Loading...</p>;

  if (!user) return <Navigate to="/" replace />;

  if (
    allowedRoles &&
    !allowedRoles.includes(user.role?.toLowerCase())
  ) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function RoleDashboard() {
  const { user } = useAuth();

  if (user?.role?.toLowerCase() === "admin") {
    return <AdminDashboard />;
  }

  if (user?.role?.toLowerCase() === "caregiver") {
    return <CaregiverDashboard />;
  }

  return <Dashboard />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route
        element={
          <ProtectedRoute allowedRoles={["patient", "caregiver", "admin"]}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<RoleDashboard />} />

        {/* PATIENT ROUTES */}

        <Route
          path="/medicines"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <Medicines />
            </ProtectedRoute>
          }
        />

        <Route
          path="/prescriptions"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PrescriptionOCR />
            </ProtectedRoute>
          }
        />

        <Route
          path="/refill-prediction"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <RefillPrediction />
            </ProtectedRoute>
          }
        />

        <Route
          path="/schedules"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <Schedules />
            </ProtectedRoute>
          }
        />

        <Route
          path="/doses"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <DoseTracking />
            </ProtectedRoute>
          }
        />

        <Route
          path="/calendar"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <Calendar />
            </ProtectedRoute>
          }
        />

        <Route
          path="/notifications"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <Notifications />
            </ProtectedRoute>
          }
        />

        <Route
          path="/caregivers"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <Caregivers />
            </ProtectedRoute>
          }
        />

        <Route
          path="/analytics"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <Analytics />
            </ProtectedRoute>
          }
        />

        {/* CAREGIVER ROUTES */}

        <Route
          path="/caregiver/patients"
          element={
            <ProtectedRoute allowedRoles={["caregiver"]}>
              <CaregiverDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/caregiver/monitoring"
          element={
            <ProtectedRoute allowedRoles={["caregiver"]}>
              <CaregiverDashboard />
            </ProtectedRoute>
          }
        />

        {/* NEW: CAREGIVER PATIENT SEARCH AND CONNECTIONS */}

        <Route
          path="/caregiver/connections"
          element={
            <ProtectedRoute allowedRoles={["caregiver"]}>
              <Caregivers />
            </ProtectedRoute>
          }
        />

        {/* ADMIN ROUTES */}

        <Route
          path="/admin/users"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/audit-logs"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* COMMON ROUTES */}

        <Route path="/profile" element={<Profile />} />
        <Route path="/settings" element={<Settings />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
