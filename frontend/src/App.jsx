import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/common/ProtectedRoute";

// Auth
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import AdminLogin from "./pages/auth/AdminLogin";

// Patient
import PatientDashboard from "./pages/patient/Dashboard";
import PatientMedicines from "./pages/patient/Medicines";
import PatientSchedule from "./pages/patient/Schedule";
import PatientPrescriptions from "./pages/patient/Prescriptions";
import PatientHistory from "./pages/patient/History";
import PatientStock from "./pages/patient/Stock";
import PatientAdherence from "./pages/patient/Adherence";
import PatientProfile from "./pages/patient/Profile";
import PatientSettings from "./pages/patient/Settings";

// Caregiver
import CaregiverDashboard from "./pages/caregiver/Dashboard";
import CaregiverPatients from "./pages/caregiver/Patients";
import CaregiverSchedule from "./pages/caregiver/Schedule";
import CaregiverStock from "./pages/caregiver/Stock";
import CaregiverAdherence from "./pages/caregiver/Adherence";
import CaregiverProfile from "./pages/caregiver/Profile";
import CaregiverSettings from "./pages/caregiver/Settings";

// Admin
import AdminDashboard from "./pages/admin/Dashboard";
import AdminAssignments from "./pages/admin/Assignments";

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "caregiver") return <Navigate to="/caregiver" replace />;
  if (user.role === "admin") return <Navigate to="/admin" replace />;
  return <Navigate to="/patient" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/admin-login" element={<AdminLogin />} />

      {/* Patient Routes */}
      <Route path="/patient" element={<ProtectedRoute role="patient"><PatientDashboard /></ProtectedRoute>} />
      <Route path="/patient/medicines" element={<ProtectedRoute role="patient"><PatientMedicines /></ProtectedRoute>} />
      <Route path="/patient/schedule" element={<ProtectedRoute role="patient"><PatientSchedule /></ProtectedRoute>} />
      <Route path="/patient/prescriptions" element={<ProtectedRoute role="patient"><PatientPrescriptions /></ProtectedRoute>} />
      <Route path="/patient/history" element={<ProtectedRoute role="patient"><PatientHistory /></ProtectedRoute>} />
      <Route path="/patient/stock" element={<ProtectedRoute role="patient"><PatientStock /></ProtectedRoute>} />
      <Route path="/patient/adherence" element={<ProtectedRoute role="patient"><PatientAdherence /></ProtectedRoute>} />
      <Route path="/patient/profile" element={<ProtectedRoute role="patient"><PatientProfile /></ProtectedRoute>} />
      <Route path="/patient/settings" element={<ProtectedRoute role="patient"><PatientSettings /></ProtectedRoute>} />

      {/* Caregiver Routes */}
      <Route path="/caregiver" element={<ProtectedRoute role="caregiver"><CaregiverDashboard /></ProtectedRoute>} />
      <Route path="/caregiver/patients" element={<ProtectedRoute role="caregiver"><CaregiverPatients /></ProtectedRoute>} />
      <Route path="/caregiver/schedule" element={<ProtectedRoute role="caregiver"><CaregiverSchedule /></ProtectedRoute>} />
      <Route path="/caregiver/stock" element={<ProtectedRoute role="caregiver"><CaregiverStock /></ProtectedRoute>} />
      <Route path="/caregiver/adherence" element={<ProtectedRoute role="caregiver"><CaregiverAdherence /></ProtectedRoute>} />
      <Route path="/caregiver/profile" element={<ProtectedRoute role="caregiver"><CaregiverProfile /></ProtectedRoute>} />
      <Route path="/caregiver/settings" element={<ProtectedRoute role="caregiver"><CaregiverSettings /></ProtectedRoute>} />

      {/* Admin Routes */}
      <Route path="/admin" element={<ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/assignments" element={<ProtectedRoute role="admin"><AdminAssignments /></ProtectedRoute>} />

      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
}
