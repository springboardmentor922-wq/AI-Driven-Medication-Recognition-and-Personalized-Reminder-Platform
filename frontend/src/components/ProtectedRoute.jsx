import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export function roleHome(role) {
  return ({ patient: "/patient", caregiver: "/caregiver", admin: "/admin" })[role] || "/login";
}

export default function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="screen-center"><span className="spinner" />Checking your session…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  const role = user.role || user.role_name;
  if (roles && !roles.includes(role)) return <Navigate to={roleHome(role)} replace />;
  return <Outlet />;
}