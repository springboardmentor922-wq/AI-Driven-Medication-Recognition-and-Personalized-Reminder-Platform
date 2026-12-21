import CaregiverRequestPopup from "../patient/CaregiverRequestPopup";
import { Navigate, Route, Routes } from "react-router-dom";
import ScanImport from "../patient/ScanImport";
import PatientDashboard from "../patient/PatientDashboard";
import Medications from "../patient/Medications";
import Reminders from "../patient/Reminders";
import Analytics from "../patient/Analytics";
import PatientReports from "../patient/Reports";
import CaregiverReports from "../caregiver/Reports";
import CaregiverDashboard from "../caregiver/CaregiverDashboard";
import Patients from "../caregiver/Patients";
import PatientDetails from "../caregiver/PatientDetails";
import Alerts from "../caregiver/Alerts";
import Notifications from "../patient/Notifications";
import Profile from "../patient/Profile";
import RefillEngine from "../patient/RefillEngine";
import AdminDashboard from "../admin/AdminDashboard";
import UsersPage from "../admin/Users";
import Assignments from "../admin/Assignments";
import Activities from "../admin/Activities";
import NotificationSettings from "../admin/NotificationSettings";
import AdminAnalytics from "../admin/AdminAnalytics";
import SystemSettings from "../admin/SystemSettings";
function PlaceholderPage({ title, description }) {
  return (
    <section className="dashboard-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">PILLSYNC WORKSPACE</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>
      <div className="dashboard-panel">
        <p className="muted-text">
          This module is being connected to its backend functionality.
        </p>
      </div>
    </section>
  );
}
//Patient Dashboard //  
export default function RoleDashboard({ user }) {
  const role = user?.role;

  
if (role === "patient") {
  return (
    <>
      <CaregiverRequestPopup />

      <Routes>
        <Route index element={<PatientDashboard user={user} />} />
        <Route path="medications" element={<Medications />} />
        <Route path="reminders" element={<Reminders />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="refill-engine" element={<RefillEngine />} />
        <Route path="profile" element={<Profile />} />
        <Route path="reports" element={<PatientReports />} />
        <Route path="scan" element={<ScanImport />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </>
  );
}

//Caregiver Dashboard //
  if (role === "caregiver") {
    return (
      <Routes>
        <Route index element={<CaregiverDashboard />} />
        <Route path="patients" element={<Patients />} />
        <Route path="patients/:patientId" element={<PatientDetails />} />
        <Route path="reports" element={<CaregiverReports />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="profile" element={<Profile />} />
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    );
  }

  if (role === "admin") {
  return (
    <Routes>
      <Route index element={<AdminDashboard user={user} />} />
      <Route path="users" element={<UsersPage user={user} />} />
      <Route path="assignments" element={<Assignments />} />
      <Route path="activities" element={<Activities />} />
      <Route path="notification-settings" element={<NotificationSettings />} />
      <Route path="analytics" element={<AdminAnalytics />} />
      <Route path="system" element={<SystemSettings />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
      
      
    </Routes>
  );
}

  return <Navigate to="/login" replace />;
}
