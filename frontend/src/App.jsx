import { useState } from "react";
import {
  Navigate,
  Route,
  Routes,
  useNavigate
} from "react-router-dom";
import { ToastProvider } from "./context/ToastContext";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import RoleDashboard from "./pages/RoleDashboard";

import ProtectedRoute from "./components/ProtectedRoute";
import DashboardLayout from "./layouts/DashboardLayout";
import ForgotPassword from "./pages/ForgotPassword";
function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("pillsync_user") || "null");
  } catch {
    return null;
  }
}

export default function App() {
  const navigate = useNavigate();

  const [user, setUser] = useState(getStoredUser);
  const [authenticated, setAuthenticated] = useState(
    Boolean(
      localStorage.getItem("pillsync_access") &&
      getStoredUser()
    )
  );

  function handleAuthenticated(userData) {
    setUser(userData);
    setAuthenticated(true);
    navigate("/app", { replace: true });
  }

  function handleLogout() {
    setUser(null);
    setAuthenticated(false);
  }

  return (
    <ToastProvider>
    <Routes>
      <Route path="/" element={<LandingPage />} />

      <Route
        path="/login"
        element={
          authenticated
            ? <Navigate to="/app" replace />
            : <LoginPage onAuthenticated={handleAuthenticated} />
        }
      />
      
      <Route
        path="/forgot-password"
        element={<ForgotPassword />}
      />

      <Route
        path="/register"
        element={
          authenticated
            ? <Navigate to="/app" replace />
            : <RegisterPage onAuthenticated={handleAuthenticated} />
        }
      />

      <Route
        path="/app/*"
        element={
          <ProtectedRoute>
            <DashboardLayout
              user={user}
              onLogout={handleLogout}
            >
              <RoleDashboard user={user} />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </ToastProvider>
  );
}