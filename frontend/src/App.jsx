import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login";
import Register from "./pages/Register";

// Temporary placeholder, replaced by real dashboards later
function Placeholder({ title }) {
  const { user, logout } = useAuth();
  return (
    <div className="p-8 space-y-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p>Logged in as {user?.full_name} ({user?.role})</p>
      <button onClick={logout} className="rounded bg-slate-800 text-white px-4 py-2">
        Log out
      </button>
    </div>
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