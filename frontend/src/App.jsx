import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import RegisterPage from './pages/RegisterPage'
import PortalSelectionPage from './pages/PortalSelectionPage'
import PortalLoginPage from './pages/PortalLoginPage'
import AdminLandingPage from './pages/AdminLandingPage'
import PatientDashboard from './pages/PatientDashboard'
import AIAssistantPage from './pages/AIAssistantPage'
import CaregiverDashboard from './pages/CaregiverDashboard'
import ProfilePage from './pages/ProfilePage'
import CareChatPage from './pages/CareChatPage'
import './App.css'

function HomeRedirect() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="auth-loading">
        <div className="auth-spinner" />
        <p>Preparing your PillSync workspace...</p>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  const destination = user.role === 'admin'
    ? '/admin'
    : user.role === 'caregiver'
      ? '/caregiver'
      : '/patient'

  return <Navigate to={destination} replace />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<PortalSelectionPage />} />
      <Route path="/portals" element={<PortalSelectionPage />} />
      <Route path="/login/:role" element={<PortalLoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute allowedRoles={['patient']} />}>
        <Route path="/patient" element={<PatientDashboard />} />
        <Route path="/ai-assistant" element={<AIAssistantPage />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['caregiver']} />}>
        <Route path="/caregiver" element={<CaregiverDashboard />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route path="/admin" element={<AdminLandingPage />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['patient', 'caregiver']} />}>
        <Route path="/care-chat" element={<CareChatPage />} />
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
