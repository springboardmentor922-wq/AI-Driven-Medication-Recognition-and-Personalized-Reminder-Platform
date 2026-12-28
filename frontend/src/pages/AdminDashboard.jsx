
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Users,
  UserCheck,
  UserX,
  ShieldCheck,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  LayoutDashboard,
  X,
  UserCog,
  Activity,
  ArrowUpRight,
  UserRound,
} from "lucide-react";

import api from "../services/api";
import "./AdminDashboard.css";

function AdminDashboard() {
  const location = useLocation();
  const navigate = useNavigate();

  const [stats, setStats] = useState({
    total_users: 0,
    active_users: 0,
    inactive_users: 0,
    patients: 0,
    caregivers: 0,
    admins: 0,
  });

  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalLogs, setTotalLogs] = useState(0);

  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [logPage, setLogPage] = useState(1);

  const [selectedUser, setSelectedUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const limit = 10;

  const currentPage =
    location.pathname === "/admin/users"
      ? "users"
      : location.pathname === "/admin/audit-logs"
      ? "logs"
      : "overview";

  const totalUserPages = Math.max(1, Math.ceil(totalUsers / limit));
  const totalLogPages = Math.max(1, Math.ceil(totalLogs / limit));

  const showMessage = (message) => {
    setSuccess(message);
    setError("");
  };

  const showError = (err, fallback) => {
    setError(err.response?.data?.detail || fallback);
    setSuccess("");
  };

  // Dashboard statistics
  const fetchStats = async () => {
    try {
      setError("");
      const response = await api.get("/admin/dashboard");
      setStats(response.data);
    } catch (err) {
      showError(err, "Unable to load dashboard statistics.");
    }
  };

  // User list
  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/admin/users", {
        params: {
          search: search || undefined,
          role: role || undefined,
          page,
          limit,
        },
      });

      setUsers(response.data.users || []);
      setTotalUsers(response.data.total || 0);
    } catch (err) {
      showError(err, "Unable to load users.");
    } finally {
      setLoading(false);
    }
  };

  // Audit logs
  const fetchLogs = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/admin/audit-logs", {
        params: {
          page: logPage,
          limit,
        },
      });

      setLogs(response.data.logs || []);
      setTotalLogs(response.data.total || 0);
    } catch (err) {
      showError(err, "Unable to load audit logs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentPage === "overview") {
      fetchStats();
    }
  }, [currentPage]);

  useEffect(() => {
    if (currentPage === "users") {
      fetchUsers();
    }
  }, [currentPage, page, role]);

  useEffect(() => {
    if (currentPage === "logs") {
      fetchLogs();
    }
  }, [currentPage, logPage]);

  // Search users
  const handleSearch = async (event) => {
    event.preventDefault();

    if (page !== 1) {
      setPage(1);
      return;
    }

    await fetchUsers();
  };

  // Activate or deactivate user without deleting records
  const toggleStatus = async (user) => {
    const message = user.is_active
      ? `Are you sure you want to remove ${user.name}? They will no longer be able to log in. All medical records will be preserved.`
      : `Are you sure you want to restore ${user.name}?`;

    if (!window.confirm(message)) return;

    try {
      await api.patch(
        `/admin/users/${user.id}/status`,
        null,
        {
          params: {
            is_active: !user.is_active,
          },
        }
      );

      showMessage(
        user.is_active
          ? "User removed successfully. Medical records are preserved."
          : "User restored successfully."
      );

      await Promise.all([fetchUsers(), fetchStats()]);
    } catch (err) {
      showError(err, "Unable to update user status.");
    }
  };

  // Change patient/caregiver role
  const changeRole = async (user, newRole) => {
    if (!newRole || newRole === user.role) return;

    if (
      !window.confirm(
        `Change ${user.name}'s role from ${user.role} to ${newRole}?`
      )
    ) {
      return;
    }

    try {
      await api.patch(
        `/admin/users/${user.id}/role`,
        null,
        {
          params: {
            new_role: newRole,
          },
        }
      );

      showMessage("User role updated successfully.");

      await Promise.all([fetchUsers(), fetchStats()]);
    } catch (err) {
      showError(err, "Unable to change user role.");
    }
  };

  // Individual user details
  const viewUser = async (userId) => {
    try {
      setError("");
      const response = await api.get(`/admin/users/${userId}`);
      setSelectedUser(response.data);
    } catch (err) {
      showError(err, "Unable to load user details.");
    }
  };

  const refreshCurrentPage = () => {
    if (currentPage === "overview") fetchStats();
    if (currentPage === "users") fetchUsers();
    if (currentPage === "logs") fetchLogs();
  };

  const statsCards = [
    {
      title: "Total Users",
      value: stats.total_users,
      icon: Users,
      color: "blue",
      description: "Registered accounts",
    },
    {
      title: "Active Users",
      value: stats.active_users,
      icon: UserCheck,
      color: "green",
      description: "Currently enabled",
    },
    {
      title: "Inactive Users",
      value: stats.inactive_users,
      icon: UserX,
      color: "red",
      description: "Disabled accounts",
    },
    {
      title: "Patients",
      value: stats.patients,
      icon: UserRound,
      color: "purple",
      description: "Patient accounts",
    },
    {
      title: "Caregivers",
      value: stats.caregivers,
      icon: Users,
      color: "orange",
      description: "Caregiver accounts",
    },
    {
      title: "Administrators",
      value: stats.admins,
      icon: ShieldCheck,
      color: "teal",
      description: "Admin accounts",
    },
  ];

  const formatDate = (date) => {
    if (!date) return "-";

    const parsed = new Date(date);

    return Number.isNaN(parsed.getTime())
      ? "-"
      : parsed.toLocaleString();
  };

  const pageHeading =
    currentPage === "users"
      ? "User Management"
      : currentPage === "logs"
      ? "Audit Logs"
      : "Admin Dashboard";

  return (
    <div className="admin-dashboard">
      {/* HEADER */}
      <div className="admin-dashboard-header">
        <div className="admin-header-content">
          <span className="admin-eyebrow">
            <ShieldCheck size={15} />
            PILLSYNC ADMINISTRATION
          </span>

          <h1>{pageHeading}</h1>

          <p>
            Manage users, maintain platform security, and monitor
            activity across PillSync.
          </p>
        </div>

        <button
          className="admin-refresh-btn"
          onClick={refreshCurrentPage}
          disabled={loading}
        >
          <RefreshCw
            size={17}
            className={loading ? "admin-refresh-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* NAVIGATION */}
      <div className="admin-tabs">
        <button
          className={currentPage === "overview" ? "active" : ""}
          onClick={() => navigate("/dashboard")}
        >
          <LayoutDashboard size={17} />
          Overview
        </button>

        <button
          className={currentPage === "users" ? "active" : ""}
          onClick={() => navigate("/admin/users")}
        >
          <Users size={17} />
          User Management
        </button>

        <button
          className={currentPage === "logs" ? "active" : ""}
          onClick={() => navigate("/admin/audit-logs")}
        >
          <History size={17} />
          Audit Logs
        </button>
      </div>

      {/* FEEDBACK */}
      {error && (
        <div className="admin-error">
          <X size={17} />
          {error}
        </div>
      )}

      {success && (
        <div className="admin-success">
          <UserCheck size={17} />
          {success}
        </div>
      )}

      {/* OVERVIEW */}
      {currentPage === "overview" && (
        <>
          <section className="admin-welcome-card">
            <div className="admin-welcome-content">
              <span className="admin-welcome-label">
                PLATFORM OVERVIEW
              </span>

              <h2>Welcome to PillSync Administration</h2>

              <p>
                Your central workspace for managing accounts,
                reviewing activity, and keeping the platform
                organized.
              </p>

              <div className="admin-welcome-actions">
                <button onClick={() => navigate("/admin/users")}>
                  Manage Users
                  <ArrowUpRight size={17} />
                </button>

                <button
                  className="admin-secondary-action"
                  onClick={() => navigate("/admin/audit-logs")}
                >
                  View Activity
                </button>
              </div>
            </div>

            <div className="admin-welcome-illustration">
              <div className="admin-shield-circle">
                <ShieldCheck size={55} />
              </div>

              <span className="admin-decoration admin-decoration-one" />
              <span className="admin-decoration admin-decoration-two" />
            </div>
          </section>

          <div className="admin-section-title">
            <div>
              <h2>Platform Statistics</h2>
              <p>A summary of registered PillSync accounts.</p>
            </div>

            <span className="admin-section-icon">
              <Activity size={19} />
            </span>
          </div>

          <div className="admin-stats-grid">
            {statsCards.map((card) => {
              const Icon = card.icon;

              return (
                <div className="admin-stat-card" key={card.title}>
                  <div className={`admin-stat-icon ${card.color}`}>
                    <Icon size={22} />
                  </div>

                  <div className="admin-stat-information">
                    <p>{card.title}</p>
                    <h2>{card.value ?? 0}</h2>
                    <span>{card.description}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="admin-section-title admin-quick-title">
            <div>
              <h2>Quick Actions</h2>
              <p>Navigate to the main administration tools.</p>
            </div>
          </div>

          <div className="admin-quick-actions">
            <button
              className="admin-quick-card"
              onClick={() => navigate("/admin/users")}
            >
              <span className="admin-quick-icon">
                <Users size={23} />
              </span>

              <span className="admin-quick-text">
                <strong>Manage Users</strong>
                <small>Search, view, and manage accounts.</small>
              </span>

              <ArrowUpRight size={19} />
            </button>

            <button
              className="admin-quick-card"
              onClick={() => navigate("/admin/audit-logs")}
            >
              <span className="admin-quick-icon history">
                <History size={23} />
              </span>

              <span className="admin-quick-text">
                <strong>Audit Logs</strong>
                <small>Review recorded platform activities.</small>
              </span>

              <ArrowUpRight size={19} />
            </button>
          </div>
        </>
      )}

      {/* USER MANAGEMENT */}
      {currentPage === "users" && (
        <>
          <div className="admin-section-title">
            <div>
              <h2>Registered Users</h2>
              <p>Search accounts and manage their access.</p>
            </div>

            <span className="admin-total-badge">
              {totalUsers} users
            </span>
          </div>

          <form className="user-filters" onSubmit={handleSearch}>
            <div className="user-search-box">
              <Search size={18} />

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or email..."
              />
            </div>

            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Roles</option>
              <option value="patient">Patient</option>
              <option value="caregiver">Caregiver</option>
              <option value="admin">Admin</option>
            </select>

            <button type="submit" className="user-search-btn">
              <Search size={16} />
              Search
            </button>
          </form>

          <div className="user-table-container">
            {loading ? (
              <div className="admin-loading">
                <RefreshCw size={22} className="admin-refresh-spin" />
                <p>Loading users...</p>
              </div>
            ) : (
              <table className="user-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>User</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th>Details</th>
                    <th>Account</th>
                  </tr>
                </thead>

                <tbody>
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="user-empty">
                        No users found.
                      </td>
                    </tr>
                  ) : (
                    users.map((user) => (
                      <tr key={user.id}>
                        <td className="admin-user-id">#{user.id}</td>

                        <td>
                          <div className="admin-user-name">
                            <span className="admin-user-avatar">
                              {(user.name || "U")
                                .charAt(0)
                                .toUpperCase()}
                            </span>
                            <strong>{user.name || "User"}</strong>
                          </div>
                        </td>

                        <td>{user.email}</td>

                        <td>
                          <div className="admin-role-control">
                            <span className={`user-role ${user.role}`}>
                              {user.role}
                            </span>

                            {user.role !== "admin" && (
                              <select
                                aria-label={`Change role for ${user.name}`}
                                value={user.role}
                                onChange={(e) =>
                                  changeRole(user, e.target.value)
                                }
                              >
                                <option value="patient">Patient</option>
                                <option value="caregiver">Caregiver</option>
                              </select>
                            )}
                          </div>
                        </td>

                        <td>
                          <span
                            className={`user-status ${
                              user.is_active ? "active" : "inactive"
                            }`}
                          >
                            <span />
                            {user.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td>{formatDate(user.created_at)}</td>

                        <td>
                          <button
                            className="user-view-btn"
                            onClick={() => viewUser(user.id)}
                          >
                            <Eye size={15} />
                            View
                          </button>
                        </td>

                        <td>
                          <button
                            className={`user-action-btn ${
                              user.is_active ? "deactivate" : "activate"
                            }`}
                            onClick={() => toggleStatus(user)}
                          >
                            {user.is_active ? (
                              <>
                                <UserX size={15} />
                                Remove
                              </>
                            ) : (
                              <>
                                <UserCheck size={15} />
                                Restore
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="user-pagination">
            <span>
              Total users: <strong>{totalUsers}</strong>
            </span>

            <div>
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={17} />
              </button>

              <span>
                Page {page} of {totalUserPages}
              </span>

              <button
                disabled={page >= totalUserPages}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Next page"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </>
      )}

      {/* AUDIT LOGS */}
      {currentPage === "logs" && (
        <>
          <div className="admin-section-title">
            <div>
              <h2>Platform Activity History</h2>
              <p>Review actions recorded across the platform.</p>
            </div>

            <span className="admin-total-badge">
              {totalLogs} records
            </span>
          </div>

          {loading ? (
            <div className="admin-loading">
              <RefreshCw size={22} className="admin-refresh-spin" />
              <p>Loading audit logs...</p>
            </div>
          ) : (
            <div className="admin-log-list">
              {logs.length === 0 ? (
                <p className="user-empty">No audit logs found.</p>
              ) : (
                logs.map((log) => (
                  <div className="admin-log-item" key={log.id}>
                    <div className="admin-log-icon">
                      <History size={20} />
                    </div>

                    <div className="admin-log-content">
                      <h3>{log.action || "Activity"}</h3>
                      <p>{log.details || "No additional details"}</p>

                      <small>
                        User ID: {log.user_id ?? "-"} ·{" "}
                        {formatDate(log.created_at)}
                      </small>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="user-pagination">
            <span>
              Total logs: <strong>{totalLogs}</strong>
            </span>

            <div>
              <button
                disabled={logPage <= 1}
                onClick={() => setLogPage((p) => p - 1)}
                aria-label="Previous log page"
              >
                <ChevronLeft size={17} />
              </button>

              <span>
                Page {logPage} of {totalLogPages}
              </span>

              <button
                disabled={logPage >= totalLogPages}
                onClick={() => setLogPage((p) => p + 1)}
                aria-label="Next log page"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </>
      )}

      {/* USER DETAILS MODAL */}
      {selectedUser && (
        <div
          className="admin-modal-overlay"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="admin-user-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-modal-header">
              <div>
                <span className="admin-modal-eyebrow">
                  ACCOUNT INFORMATION
                </span>

                <h2>
                  <UserCog size={22} />
                  User Details
                </h2>
              </div>

              <button
                onClick={() => setSelectedUser(null)}
                aria-label="Close user details"
              >
                <X size={21} />
              </button>
            </div>

            <div className="admin-user-details">
              {Object.entries(selectedUser).map(([key, value]) => (
                <div className="admin-detail-row" key={key}>
                  <strong>{key.replaceAll("_", " ")}</strong>

                  <span>
                    {value === null || value === undefined
                      ? "-"
                      : typeof value === "object"
                      ? JSON.stringify(value)
                      : String(value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;
