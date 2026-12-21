import { Navigate } from "react-router-dom";

export default function ProtectedRoute({ children }) {
  const token = localStorage.getItem("pillsync_access");

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return children;
}