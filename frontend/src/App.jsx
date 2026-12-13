import {
  Routes,
  Route,
  Navigate,
} from 'react-router-dom'

import { LoaderCircle } from 'lucide-react'

import Login from './pages/auth/Login'
import Register from './pages/auth/Register'

import ProtectedRoute from './components/ProtectedRoute'
import DashboardLayout from './layouts/DashboardLayout'


// Patient pages

import PatientDashboard from './pages/patient/PatientDashboard'
import PatientProfile from './pages/patient/PatientProfile'
import HealthConditions from './pages/patient/HealthConditions'


// Caregiver pages

import CaregiverDashboard from './pages/caregiver/CaregiverDashboard'
import CaregiverProfile from './pages/caregiver/CaregiverProfile'
import AssignedPatients from './pages/caregiver/AssignedPatients'
import PatientDetails from './pages/caregiver/PatientDetails'


// Admin pages

import AdminDashboard from './pages/admin/AdminDashboard'
import UserManagement from './pages/admin/UserManagement'
import Patients from './pages/admin/Patients'
import Caregivers from './pages/admin/Caregivers'
import CaregiverAssignments from './pages/admin/CaregiverAssignments'


import useAuth from './hooks/useAuth'

import {
  getRoleDashboard,
} from './utils/roleRoutes'


function App() {
  const { user, loading } = useAuth()


  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50">

        <LoaderCircle
          size={40}
          className="animate-spin text-teal-600"
        />

        <p className="font-medium text-slate-600">
          Loading PillSync...
        </p>

      </div>
    )
  }


  return (
    <Routes>

      {/* Default route */}

      <Route
        path="/"
        element={
          <Navigate
            to={
              user
                ? getRoleDashboard(user.role)
                : '/login'
            }
            replace
          />
        }
      />


      {/* Public authentication routes */}

      <Route
        path="/login"
        element={<Login />}
      />

      <Route
        path="/register"
        element={<Register />}
      />


      {/* ========================= */}
      {/* Patient protected routes  */}
      {/* ========================= */}

      <Route
        element={
          <ProtectedRoute
            allowedRoles={['patient']}
          />
        }
      >

        <Route
          path="/patient"
          element={<DashboardLayout />}
        >

          <Route
            index
            element={
              <Navigate to="dashboard" replace />
            }
          />

          <Route
            path="dashboard"
            element={<PatientDashboard />}
          />

          <Route
            path="profile"
            element={<PatientProfile />}
          />

          <Route
            path="health-conditions"
            element={<HealthConditions />}
          />

        </Route>

      </Route>


      {/* =========================== */}
      {/* Caregiver protected routes  */}
      {/* =========================== */}

      <Route
        element={
          <ProtectedRoute
            allowedRoles={['caregiver']}
          />
        }
      >

        <Route
          path="/caregiver"
          element={<DashboardLayout />}
        >

          <Route
            index
            element={
              <Navigate to="dashboard" replace />
            }
          />

          <Route
            path="dashboard"
            element={<CaregiverDashboard />}
          />

          <Route
            path="profile"
            element={<CaregiverProfile />}
          />

          <Route
            path="patients"
            element={<AssignedPatients />}
          />

          <Route
            path="patients/:patientId"
            element={<PatientDetails />}
          />

        </Route>

      </Route>


      {/* ======================= */}
      {/* Admin protected routes  */}
      {/* ======================= */}

      <Route
        element={
          <ProtectedRoute
            allowedRoles={['admin']}
          />
        }
      >

        <Route
          path="/admin"
          element={<DashboardLayout />}
        >

          <Route
            index
            element={
              <Navigate to="dashboard" replace />
            }
          />

          <Route
            path="dashboard"
            element={<AdminDashboard />}
          />

          <Route
            path="users"
            element={<UserManagement />}
          />

          <Route
            path="patients"
            element={<Patients />}
          />

          <Route
            path="caregivers"
            element={<Caregivers />}
          />

          <Route
            path="assignments"
            element={<CaregiverAssignments />}
          />

        </Route>

      </Route>


      {/* Unknown routes */}

      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />

    </Routes>
  )
}


export default App