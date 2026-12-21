import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export default function ProtectedRoute({ allowedRoles }) {
  const { token, loading, user } = useAuth();
  const location = useLocation();
  if (loading) {
    return <p className="p-8 text-center text-slate-600">Checking your session…</p>;
  }
  if (!token) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return (
      <Navigate
        to="/dashboard"
        replace
        state={{ accessDenied: true, attemptedPath: location.pathname }}
      />
    );
  }
  return <Outlet />;
}
