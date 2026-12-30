import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext.jsx'
import { getDashboardPath } from './auth/dashboardRoutes.js'
import RequireAuth from './auth/RequireAuth.jsx'
import { useAuth } from './auth/useAuth.js'
import './App.css'

const HomePage = lazy(() => import('./pages/HomePage.jsx'))
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'))
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'))
const PatientDashboardPage = lazy(() => import('./pages/PatientDashboardPage.jsx'))
const MedicationHistoryPage = lazy(() => import('./pages/MedicationHistoryPage.jsx'))
const AnalyticsDashboardPage = lazy(() => import('./pages/AnalyticsDashboardPage.jsx'))
const AdherenceReportsPage = lazy(() => import('./pages/AdherenceReportsPage.jsx'))
const RefillManagementPage = lazy(() => import('./pages/RefillManagementPage.jsx'))
const PatientMedicinesPage = lazy(() => import('./pages/PatientMedicinesPage.jsx'))
const MedicationSchedulePage = lazy(() => import('./pages/MedicationSchedulePage.jsx'))
const PatientHealthConditionsPage = lazy(() => import('./pages/PatientHealthConditionsPage.jsx'))
const ScanMedicinePage = lazy(() => import('./pages/ScanMedicinePage.jsx'))
const MedicineDetailsPage = lazy(() => import('./pages/MedicineDetailsPage.jsx'))
const PatientProfilePage = lazy(() => import('./pages/PatientProfilePage.jsx'))
const CaregiverWorkspacePage = lazy(() => import('./pages/CaregiverWorkspacePage.jsx'))
const CaregiverProfilePage = lazy(() => import('./pages/CaregiverProfilePage.jsx'))
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage.jsx'))

function PublicOnly({ children }) {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <main className="auth-loading" aria-live="polite">
        Checking your session…
      </main>
    )
  }
  return user ? <Navigate to={getDashboardPath(user.role)} replace /> : children
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<main className="auth-loading" aria-live="polite">Loading PillSync…</main>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
          <Route path="/register" element={<PublicOnly><RegisterPage /></PublicOnly>} />
          <Route path="/patient" element={<RequireAuth role="patient"><PatientDashboardPage /></RequireAuth>} />
          <Route path="/patient/dashboard" element={<Navigate to="/patient" replace />} />
          <Route path="/patient/history" element={<RequireAuth role="patient"><MedicationHistoryPage /></RequireAuth>} />
          <Route path="/patient/analytics" element={<RequireAuth role="patient"><AnalyticsDashboardPage /></RequireAuth>} />
          <Route path="/patient/reports" element={<RequireAuth role="patient"><AdherenceReportsPage /></RequireAuth>} />
          <Route path="/patient/refills" element={<RequireAuth role="patient"><RefillManagementPage /></RequireAuth>} />
          <Route path="/patient/medicines" element={<RequireAuth role="patient"><PatientMedicinesPage /></RequireAuth>} />
          <Route path="/patient/add-medicine" element={<RequireAuth role="patient"><PatientMedicinesPage /></RequireAuth>} />
          <Route path="/patient/schedule" element={<RequireAuth role="patient"><MedicationSchedulePage /></RequireAuth>} />
          <Route path="/patient/reminders" element={<RequireAuth role="patient"><MedicationSchedulePage /></RequireAuth>} />
          <Route path="/patient/calendar" element={<RequireAuth role="patient"><MedicationSchedulePage /></RequireAuth>} />
          <Route path="/patient/conditions" element={<RequireAuth role="patient"><PatientHealthConditionsPage /></RequireAuth>} />
          <Route path="/patient/scan" element={<RequireAuth role="patient"><ScanMedicinePage /></RequireAuth>} />
<Route path="/patient/medicine-details" element={<RequireAuth role="patient"><MedicineDetailsPage /></RequireAuth>} />
          <Route path="/patient/profile" element={<RequireAuth role="patient"><PatientProfilePage /></RequireAuth>} />
          <Route path="/caregiver" element={<RequireAuth role="caregiver"><CaregiverWorkspacePage /></RequireAuth>} />
          <Route path="/caregiver/dashboard" element={<Navigate to="/caregiver" replace />} />
          <Route path="/caregiver/patients" element={<RequireAuth role="caregiver"><CaregiverWorkspacePage /></RequireAuth>} />
          <Route path="/caregiver/medications" element={<RequireAuth role="caregiver"><CaregiverWorkspacePage /></RequireAuth>} />
          <Route path="/caregiver/reminders" element={<RequireAuth role="caregiver"><CaregiverWorkspacePage /></RequireAuth>} />
          <Route path="/caregiver/refills" element={<RequireAuth role="caregiver"><CaregiverWorkspacePage /></RequireAuth>} />
          <Route path="/caregiver/analytics" element={<RequireAuth role="caregiver"><CaregiverWorkspacePage /></RequireAuth>} />
          <Route path="/caregiver/notifications" element={<RequireAuth role="caregiver"><CaregiverWorkspacePage /></RequireAuth>} />
          <Route path="/caregiver/calendar" element={<RequireAuth role="caregiver"><CaregiverWorkspacePage /></RequireAuth>} />
          <Route path="/caregiver/profile" element={<RequireAuth role="caregiver"><CaregiverProfilePage /></RequireAuth>} />
          <Route path="/admin" element={<RequireAuth role="admin"><AdminDashboardPage /></RequireAuth>} />
          <Route path="/admin/dashboard" element={<Navigate to="/admin" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
