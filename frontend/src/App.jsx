import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login";
import Register from "./pages/Register";
import DashboardLayout from "./components/DashboardLayout";

function Placeholder({ title }) {
  return (
    <DashboardLayout title={title} subtitle="Layout test">
      <p className="text-slate-600">Page content goes here.</p>
    </DashboardLayout>
  );
}

export default function App() {
  const { loading } = useAuth();
  if (loading) return <div className="p-8">Loading...</div>;

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/patient" element={<ProtectedRoute role="patient"><Placeholder title="Patient Dashboard" /></ProtectedRoute>} />
      <Route path="/caregiver" element={<ProtectedRoute role="caregiver"><Placeholder title="Caregiver Dashboard" /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute role="admin"><Placeholder title="Admin Dashboard" /></ProtectedRoute>} />
    </Routes>
  );
}