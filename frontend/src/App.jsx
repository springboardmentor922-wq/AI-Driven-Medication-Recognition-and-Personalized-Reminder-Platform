import { Navigate, Route, Routes } from 'react-router-dom'
import { homeFor, useAuth } from './auth/AuthContext'
import ProtectedRoute from './auth/ProtectedRoute'
import Layout from './components/Layout'
import Login from './pages/Login'
import Register from './pages/Register'
import PatientDashboard from './pages/PatientDashboard'
import PatientProfile from './pages/PatientProfile'
import CaregiverDashboard from './pages/CaregiverDashboard'
import CaregiverProfile from './pages/CaregiverProfile'
import AdminDashboard from './pages/AdminDashboard'
import Medicines from './pages/Medicines'
import MedicineForm from './pages/MedicineForm'
import MedicineDetail from './pages/MedicineDetail'
import Schedule from './pages/Schedule'
import History from './pages/History'
import Notifications from './pages/Notifications'
import Scan from './pages/Scan'
import Refills from './pages/Refills'
import Insights from './pages/Insights'
import CaregiverPatient from './pages/CaregiverPatient'
import AdminAnalytics from './pages/AdminAnalytics'
import AdminSettings from './pages/AdminSettings'

const guard = (role) => (
  <ProtectedRoute roles={[role]}>
    <Layout />
  </ProtectedRoute>
)

export default function App() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/patient" element={guard('patient')}>
        <Route index element={<PatientDashboard />} />
        <Route path="profile" element={<PatientProfile />} />
        <Route path="medicines" element={<Medicines />} />
        <Route path="medicines/new" element={<MedicineForm />} />
        <Route path="medicines/:id" element={<MedicineDetail />} />
        <Route path="medicines/:id/edit" element={<MedicineForm />} />
        <Route path="schedule" element={<Schedule />} />
        <Route path="history" element={<History />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="scan" element={<Scan />} />
        <Route path="refills" element={<Refills />} />
        <Route path="insights" element={<Insights />} />
      </Route>
      <Route path="/caregiver" element={guard('caregiver')}>
        <Route index element={<CaregiverDashboard />} />
        <Route path="profile" element={<CaregiverProfile />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="patients/:id" element={<CaregiverPatient />} />
      </Route>
      <Route path="/admin" element={guard('admin')}>
        <Route index element={<AdminDashboard />} />
        <Route path="analytics" element={<AdminAnalytics />} />
        <Route path="settings" element={<AdminSettings />} />
      </Route>
      <Route path="*" element={<Navigate to={user ? homeFor(user.role) : '/login'} replace />} />
    </Routes>
  )
}
