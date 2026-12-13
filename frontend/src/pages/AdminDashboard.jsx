
import { useEffect, useState } from "react";

import {
  Users,
  UserRound,
  HeartHandshake,
  UserPlus,
  ShieldCheck,
  Activity,
  RefreshCw,
  Mail,
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Trash2,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import DashboardLayout from "../components/DashboardLayout";

import {
  getAllUsers,
  updateUserStatus,
  deleteUser,
  assignPatientToCaregiver,
  getAllAssignments,
  updateAssignmentStatus,
} from "../services/adminService";

function AdminDashboard() {
  const { user } = useAuth();

  // User management states
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteMessage, setDeleteMessage] = useState("");

  // Patient-caregiver assignment states
  const [selectedPatient, setSelectedPatient] = useState("");
  const [selectedCaregiver, setSelectedCaregiver] = useState("");
  const [assignmentMessage, setAssignmentMessage] = useState("");
  const [assignmentError, setAssignmentError] = useState("");
  const [assigning, setAssigning] = useState(false);

  // Assignment management states
  const [assignments, setAssignments] = useState([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [assignmentsError, setAssignmentsError] = useState("");
  const [assignmentUpdatingId, setAssignmentUpdatingId] = useState(null);
  const [assignmentManagementMessage, setAssignmentManagementMessage] =
    useState("");

  // Fetch registered users
  const fetchUsers = async () => {
    try {
      setError("");
      const data = await getAllUsers();
      setUsers(data);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load registered users."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // Fetch patient-caregiver assignments
  const loadAssignments = async () => {
    try {
      setAssignmentsLoading(true);
      setAssignmentsError("");

      const data = await getAllAssignments();
      setAssignments(data.assignments || []);
    } catch (err) {
      setAssignmentsError(
        err.response?.data?.detail ||
          "Unable to load patient-caregiver assignments."
      );
    } finally {
      setAssignmentsLoading(false);
    }
  };

  useEffect(() => {
    loadAssignments();
  }, []);

  // Activate or deactivate user accounts
  const handleStatusChange = async (item) => {
    const newStatus = !item.is_active;
    const action = newStatus ? "activate" : "deactivate";

    if (
      !window.confirm(
        `Are you sure you want to ${action} ${item.full_name}'s account?`
      )
    ) {
      return;
    }

    try {
      setUpdatingId(item.id);
      setError("");
      setDeleteMessage("");

      const updatedUser = await updateUserStatus(
        item.id,
        newStatus
      );

      setUsers((previousUsers) =>
        previousUsers.map((userItem) =>
          userItem.id === updatedUser.id
            ? updatedUser
            : userItem
        )
      );
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to update account status."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  // Permanently delete a patient or caregiver account
  const handleDeleteUser = async (item) => {
    if (item.role === "admin") {
      return;
    }

    const confirmed = window.confirm(
      `PERMANENT ACCOUNT DELETION\n\n` +
      `Name: ${item.full_name}\n` +
      `Email: ${item.email}\n\n` +
      `This will permanently delete this account and its related ` +
      `profiles, medications, health conditions, and assignments.\n\n` +
      `This action cannot be undone. Continue?`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(item.id);
      setError("");
      setDeleteMessage("");

      const result = await deleteUser(item.id);

      setDeleteMessage(
        result.message || "User account deleted successfully."
      );

      // Refresh users and assignments
      await Promise.all([
        fetchUsers(),
        loadAssignments(),
      ]);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to delete user account."
      );
    } finally {
      setDeletingId(null);
    }
  };

  // Assign a patient to a caregiver
  const handleAssignPatient = async (e) => {
    e.preventDefault();

    setAssignmentMessage("");
    setAssignmentError("");

    if (!selectedPatient || !selectedCaregiver) {
      setAssignmentError(
        "Please select both patient and caregiver."
      );
      return;
    }

    try {
      setAssigning(true);

      const result = await assignPatientToCaregiver(
        selectedPatient,
        selectedCaregiver
      );

      setAssignmentMessage(result.message);

      setSelectedPatient("");
      setSelectedCaregiver("");

      await loadAssignments();
    } catch (err) {
      setAssignmentError(
        err.response?.data?.detail ||
          "Unable to assign patient to caregiver."
      );
    } finally {
      setAssigning(false);
    }
  };

  // Activate or deactivate assignments
  const handleAssignmentStatusChange = async (item) => {
    const newStatus = !item.is_active;
    const action = newStatus ? "reactivate" : "deactivate";

    if (
      !window.confirm(
        `Are you sure you want to ${action} this assignment between ${item.patient_name} and ${item.caregiver_name}?`
      )
    ) {
      return;
    }

    try {
      setAssignmentUpdatingId(item.assignment_id);
      setAssignmentsError("");
      setAssignmentManagementMessage("");

      const result = await updateAssignmentStatus(
        item.assignment_id,
        newStatus
      );

      setAssignmentManagementMessage(result.message);

      setAssignments((previousAssignments) =>
        previousAssignments.map((assignment) =>
          assignment.assignment_id === item.assignment_id
            ? {
                ...assignment,
                is_active: result.assignment.is_active,
              }
            : assignment
        )
      );
    } catch (err) {
      setAssignmentsError(
        err.response?.data?.detail ||
          "Unable to update assignment status."
      );
    } finally {
      setAssignmentUpdatingId(null);
    }
  };

  // Active patients and caregivers for assignment
  const activePatients = users.filter(
    (item) => item.role === "patient" && item.is_active
  );

  const activeCaregivers = users.filter(
    (item) => item.role === "caregiver" && item.is_active
  );

  const totalPatients = users.filter(
    (item) => item.role === "patient"
  ).length;

  const totalCaregivers = users.filter(
    (item) => item.role === "caregiver"
  ).length;

  const activeAssignments = assignments.filter(
    (item) => item.is_active
  ).length;

  return (
    <DashboardLayout
      title="Admin Dashboard"
      subtitle="Manage users and platform assignments"
    >
      {/* Welcome Banner */}
      <section className="admin-welcome-banner">
        <div>
          <span className="admin-welcome-label">
            ADMINISTRATION PORTAL
          </span>

          <h2>
            Welcome, {user?.full_name || "Administrator"}!
          </h2>

          <p>
            Manage registered users, monitor platform activity,
            and control patient-caregiver assignments.
          </p>
        </div>

        <div className="admin-welcome-icon">
          <ShieldCheck size={48} />
        </div>
      </section>

      {/* Dashboard Statistics */}
      <section className="admin-stats-grid">
        <div className="admin-stat-card">
          <div className="admin-stat-icon blue">
            <Users size={23} />
          </div>
          <div>
            <span>Total Registered Users</span>
            <h3>{loading ? "..." : users.length}</h3>
          </div>
        </div>

        <div className="admin-stat-card">
          <div className="admin-stat-icon teal">
            <UserRound size={23} />
          </div>
          <div>
            <span>Total Patients</span>
            <h3>{loading ? "..." : totalPatients}</h3>
          </div>
        </div>

        <div className="admin-stat-card">
          <div className="admin-stat-icon purple">
            <HeartHandshake size={23} />
          </div>
          <div>
            <span>Total Caregivers</span>
            <h3>{loading ? "..." : totalCaregivers}</h3>
          </div>
        </div>

        <div className="admin-stat-card">
          <div className="admin-stat-icon orange">
            <Activity size={23} />
          </div>
          <div>
            <span>Active Assignments</span>
            <h3>
              {assignmentsLoading ? "..." : activeAssignments}
            </h3>
          </div>
        </div>
      </section>

      {/* Assignment Creation */}
      <section className="admin-section-card">
        <div className="admin-section-heading">
          <div className="admin-heading-icon">
            <UserPlus size={21} />
          </div>

          <div>
            <h3>Patient-Caregiver Assignment</h3>
            <p>
              Assign an active caregiver to an active patient.
            </p>
          </div>
        </div>

        <form
          className="admin-assignment-form"
          onSubmit={handleAssignPatient}
        >
          <div className="admin-form-field">
            <label htmlFor="admin-patient">
              Select Patient
            </label>

            <select
              id="admin-patient"
              value={selectedPatient}
              onChange={(e) => setSelectedPatient(e.target.value)}
              required
            >
              <option value="">Choose a patient</option>

              {activePatients.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name} (ID: {item.id})
                </option>
              ))}
            </select>
          </div>

          <div className="admin-form-field">
            <label htmlFor="admin-caregiver">
              Select Caregiver
            </label>

            <select
              id="admin-caregiver"
              value={selectedCaregiver}
              onChange={(e) => setSelectedCaregiver(e.target.value)}
              required
            >
              <option value="">Choose a caregiver</option>

              {activeCaregivers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name} (ID: {item.id})
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="btn-primary admin-assign-button"
            disabled={
              assigning ||
              activePatients.length === 0 ||
              activeCaregivers.length === 0
            }
          >
            <UserPlus size={17} />
            {assigning ? "Assigning..." : "Assign Patient"}
          </button>
        </form>

        {assignmentMessage && (
          <div className="admin-success-message">
            <CheckCircle2 size={17} />
            {assignmentMessage}
          </div>
        )}

        {assignmentError && (
          <div className="admin-error-message">
            <AlertCircle size={17} />
            {assignmentError}
          </div>
        )}

        {!loading && activePatients.length === 0 && (
          <p className="admin-helper-text">
            No active patients available for assignment.
          </p>
        )}

        {!loading && activeCaregivers.length === 0 && (
          <p className="admin-helper-text">
            No active caregivers available for assignment.
          </p>
        )}
      </section>

      {/* Assignment Management */}
      <section className="admin-section-card">
        <div className="admin-section-heading admin-table-heading">
          <div className="admin-heading-icon">
            <ClipboardList size={21} />
          </div>

          <div>
            <h3>Assignment Management</h3>
            <p>
              View and manage patient-caregiver assignments.
            </p>
          </div>

          <button
            className="btn-secondary admin-refresh-button"
            onClick={loadAssignments}
            disabled={assignmentsLoading}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {assignmentManagementMessage && (
          <div className="admin-success-message">
            <CheckCircle2 size={17} />
            {assignmentManagementMessage}
          </div>
        )}

        {assignmentsError && (
          <div className="admin-error-message">
            <AlertCircle size={17} />
            {assignmentsError}
          </div>
        )}

        {assignmentsLoading ? (
          <div className="admin-table-state">
            Loading assignments...
          </div>
        ) : assignments.length === 0 ? (
          <div className="admin-table-state">
            No patient-caregiver assignments found.
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-data-table">
              <thead>
                <tr>
                  <th>Assignment ID</th>
                  <th>Patient</th>
                  <th>Caregiver</th>
                  <th>Assigned Date</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {assignments.map((item) => (
                  <tr key={item.assignment_id}>
                    <td>#{item.assignment_id}</td>

                    <td>
                      <strong>{item.patient_name}</strong>
                      <small>ID: {item.patient_id}</small>
                    </td>

                    <td>
                      <strong>{item.caregiver_name}</strong>
                      <small>ID: {item.caregiver_id}</small>
                    </td>

                    <td>
                      {item.assigned_at
                        ? new Date(item.assigned_at).toLocaleString()
                        : "Not available"}
                    </td>

                    <td>
                      <span
                        className={`admin-status ${
                          item.is_active ? "active" : "inactive"
                        }`}
                      >
                        {item.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td>
                      <button
                        className={`admin-action-button ${
                          item.is_active ? "deactivate" : "activate"
                        }`}
                        onClick={() =>
                          handleAssignmentStatusChange(item)
                        }
                        disabled={
                          assignmentUpdatingId === item.assignment_id
                        }
                      >
                        {assignmentUpdatingId === item.assignment_id
                          ? "Updating..."
                          : item.is_active
                            ? "Deactivate"
                            : "Reactivate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Registered Users */}
      <section className="admin-section-card">
        <div className="admin-section-heading admin-table-heading">
          <div className="admin-heading-icon">
            <Users size={21} />
          </div>

          <div>
            <h3>Registered Users</h3>
            <p>
              Manage platform accounts, access status, and deletion.
            </p>
          </div>

          <button
            className="btn-secondary admin-refresh-button"
            onClick={fetchUsers}
            disabled={loading}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="admin-error-message">
            <AlertCircle size={17} />
            {error}
          </div>
        )}

        {deleteMessage && (
          <div className="admin-success-message">
            <CheckCircle2 size={17} />
            {deleteMessage}
          </div>
        )}

        {loading ? (
          <div className="admin-table-state">
            Loading registered users...
          </div>
        ) : users.length === 0 ? (
          <div className="admin-table-state">
            No registered users found.
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-data-table">
              <thead>
                <tr>
                  <th>User ID</th>
                  <th>Full Name</th>
                  <th>Email Address</th>
                  <th>Role</th>
                  <th>Account Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {users.map((item) => (
                  <tr key={item.id}>
                    <td>#{item.id}</td>

                    <td>
                      <strong>{item.full_name}</strong>
                    </td>

                    <td>
                      <span className="admin-email-cell">
                        <Mail size={14} />
                        {item.email}
                      </span>
                    </td>

                    <td>
                      <span className={`admin-role ${item.role}`}>
                        {item.role}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`admin-status ${
                          item.is_active ? "active" : "inactive"
                        }`}
                      >
                        {item.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td>
                      {item.role === "admin" ? (
                        <span className="admin-protected-label">
                          <ShieldCheck size={15} />
                          Protected
                        </span>
                      ) : (
                        <div className="admin-user-actions">
                          <button
                            className={`admin-action-button ${
                              item.is_active ? "deactivate" : "activate"
                            }`}
                            onClick={() => handleStatusChange(item)}
                            disabled={
                              updatingId === item.id ||
                              deletingId === item.id
                            }
                          >
                            {updatingId === item.id
                              ? "Updating..."
                              : item.is_active
                                ? "Deactivate"
                                : "Activate"}
                          </button>

                          <button
                            className="admin-delete-button"
                            onClick={() => handleDeleteUser(item)}
                            disabled={
                              deletingId === item.id ||
                              updatingId === item.id
                            }
                            title="Permanently delete this account"
                          >
                            <Trash2 size={15} />
                            {deletingId === item.id
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardLayout>
  );
}

export default AdminDashboard;
