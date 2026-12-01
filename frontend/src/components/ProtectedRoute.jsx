import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const HOME = { admin: "/admin", patient: "/patient", caregiver: "/caregiver" };

export default function ProtectedRoute({ role, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) {
    return <Navigate to={HOME[user.role] || "/login"} replace />;
  }
  return children;
}