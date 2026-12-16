import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute";

import Login from "./pages/Login";
import Register from "./pages/Register";
import PatientDashboard from "./pages/PatientDashboard";
import CaregiverDashboard from "./pages/CaregiverDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import PatientProfile from "./pages/PatientProfile";
import CaregiverProfile from "./pages/CaregiverProfile";
import AssignedPatientDetails from "./pages/AssignedPatientDetails";
import MedicationManagement from "./pages/MedicationManagement";
import MedicationSchedule from "./pages/MedicationSchedule";
import MedicationHistory from "./pages/MedicationHistory";
import Notifications from "./pages/Notifications";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Patient Routes */}
<Route element={<ProtectedRoute allowedRoles={["patient"]} />}>
  <Route path="/patient/dashboard" element={<PatientDashboard />} />
  <Route path="/patient/profile" element={<PatientProfile />} />
  <Route
    path="/patient/medications"
    element={<MedicationManagement />}
  />
  <Route
    path="/patient/schedule"
    element={<MedicationSchedule />}
  />
  <Route
  path="/patient/history"
  element={<MedicationHistory />}
  />
  <Route
  path="/patient/notifications"
  element={<Notifications />}
  />
</Route>

        {/* Caregiver Routes */}
<Route element={<ProtectedRoute allowedRoles={["caregiver"]} />}>
  <Route path="/caregiver/dashboard" element={<CaregiverDashboard />} />
  <Route path="/caregiver/profile" element={<CaregiverProfile />} />
  <Route
    path="/caregiver/patient/:patientId"
    element={<AssignedPatientDetails />}
  />
</Route>

        {/* Admin Routes */}
        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
        </Route>

        {/* Default Route */}
        <Route path="/" element={<Navigate to="/login" replace />} />

        {/* Unknown Route */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;