
import { useCallback, useEffect, useMemo, useState } from "react";
import ModuleHeader from "../components/ModuleHeader";
import {
  Users,
  UserRound,
  HeartHandshake,
  ShieldCheck,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  UserCheck,
  UserX,
  Mail,
  Phone,
  CalendarDays,
  Filter,
  AlertCircle,
  LoaderCircle,
  UserRoundCog,
} from "lucide-react";

import api from "../api/client";


const formatDate = (value) => {
  if (!value) return "Never";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};


const getFullName = (user) => {
  const name = `${user.first_name || ""} ${user.last_name || ""}`.trim();

  return name || user.username || "Unnamed user";
};


function SummaryCard({ icon: Icon, label, value, description }) {
  return (
    <div className="metric-card">
      <div className="metric-icon">
        <Icon size={21} />
      </div>

      <p>{label}</p>
      <h2>{value}</h2>
      <span>{description}</span>
    </div>
  );
}


function RoleBadge({ role }) {
  const roles = {
    patient: "Patient",
    caregiver: "Caregiver",
    admin: "Administrator",
    unassigned: "Unassigned",
  };

  return (
    <span className={`admin-role-badge role-${role || "unassigned"}`}>
      {roles[role] || "Unassigned"}
    </span>
  );
}


function StatusBadge({ active }) {
  return (
    <span
      className={`admin-status-badge ${
        active ? "status-active" : "status-inactive"
      }`}
    >
      {active ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
      {active ? "Active" : "Inactive"}
    </span>
  );
}


export default function UsersPage({ user }) {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");


  const loadUsers = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await api.get("/admin/users/");

      const data = response.data || {};

      setUsers(Array.isArray(data.results) ? data.results : []);
      setTotal(Number(data.count) || 0);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load users. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);


  useEffect(() => {
    loadUsers();
  }, [loadUsers]);


  const summary = useMemo(() => {
    return {
      active: users.filter((item) => item.is_active).length,
      inactive: users.filter((item) => !item.is_active).length,
      patients: users.filter((item) => item.role === "patient").length,
      caregivers: users.filter((item) => item.role === "caregiver").length,
      admins: users.filter((item) => item.role === "admin").length,
    };
  }, [users]);


  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((item) => {
      const matchesSearch =
        !query ||
        [
          item.username,
          item.email,
          item.first_name,
          item.last_name,
          item.phone_number,
          getFullName(item),
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));

      const matchesRole =
        roleFilter === "all" || item.role === roleFilter;

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && item.is_active) ||
        (statusFilter === "inactive" && !item.is_active);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);


  const handleStatusChange = async (selectedUser) => {
    const nextStatus = !selectedUser.is_active;

    if (Number(selectedUser.id) === Number(user?.id) && !nextStatus) {
      setError("You cannot deactivate your own administrator account.");
      return;
    }

    const action = nextStatus ? "activate" : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${getFullName(selectedUser)}?`
    );

    if (!confirmed) return;

    setUpdatingId(selectedUser.id);
    setError("");
    setSuccess("");

    try {
      await api.patch(
        `/admin/users/${selectedUser.id}/status/`,
        {
          is_active: nextStatus,
        }
      );

      setSuccess(
        `${getFullName(selectedUser)} has been ${nextStatus ? "activated" : "deactivated"} successfully.`
      );

      await loadUsers(true);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          err.response?.data?.is_active?.[0] ||
          `Unable to ${action} this account.`
      );
    } finally {
      setUpdatingId(null);
    }
  };


  return (
    <div className="dashboard-content admin-users-page">

      <ModuleHeader
  badge="ADMINISTRATION"
  title="User Management"
  description="View, monitor and manage registered PillSync accounts."
  icon={Users}
  actions={
    <button
      type="button"
      className="refresh-button"
      onClick={() => loadUsers(true)}
      disabled={refreshing}
    >
      <RefreshCw
        size={16}
        className={refreshing ? "admin-spinning" : ""}
      />
      Refresh
    </button>
  }
/>


      {error && (
        <div className="admin-feedback admin-feedback-error">
          <AlertCircle size={17} />
          {error}
        </div>
      )}

      {success && (
        <div className="admin-feedback admin-feedback-success">
          <CheckCircle2 size={17} />
          {success}
        </div>
      )}


      <div className="metrics-grid admin-user-metrics">

        <SummaryCard
          icon={Users}
          label="Total Users"
          value={total}
          description="All registered accounts"
        />

        <SummaryCard
          icon={UserCheck}
          label="Active Accounts"
          value={summary.active}
          description="Currently active users"
        />

        <SummaryCard
          icon={UserX}
          label="Inactive Accounts"
          value={summary.inactive}
          description="Deactivated accounts"
        />

        <SummaryCard
          icon={UserRound}
          label="Patients"
          value={summary.patients}
          description="Patient accounts"
        />

        <SummaryCard
          icon={HeartHandshake}
          label="Caregivers"
          value={summary.caregivers}
          description="Caregiver accounts"
        />

        <SummaryCard
          icon={ShieldCheck}
          label="Administrators"
          value={summary.admins}
          description="Administrator accounts"
        />

      </div>


      <section className="dashboard-panel admin-users-panel">

        <div className="admin-users-toolbar">

          <div className="admin-section-heading">
            <div>
              <span className="eyebrow">ACCOUNT DIRECTORY</span>
              <h2>Registered Users</h2>
              <p>
                Showing {filteredUsers.length} of {total} accounts
              </p>
            </div>
          </div>


          <div className="admin-user-filters">

            <div className="admin-user-search">
              <Search size={17} />

              <input
                type="search"
                placeholder="Search name, email, username or phone..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>


            <div className="admin-user-select">
              <Filter size={16} />

              <select
                value={roleFilter}
                onChange={(event) => setRoleFilter(event.target.value)}
              >
                <option value="all">All roles</option>
                <option value="patient">Patients</option>
                <option value="caregiver">Caregivers</option>
                <option value="admin">Administrators</option>
                <option value="unassigned">Unassigned</option>
              </select>
            </div>


            <div className="admin-user-select">
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

          </div>

        </div>


        {loading ? (
          <div className="admin-table-state">
            <LoaderCircle size={25} className="admin-spinning" />
            <p>Loading registered users...</p>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="admin-table-state">
            <Users size={30} />
            <strong>No users found</strong>
            <p>Try changing your search or filters.</p>
          </div>
        ) : (

          <div className="admin-table-wrapper">
            <table className="admin-users-table">

              <thead>
                <tr>
                  <th>User</th>
                  <th>Contact</th>
                  <th>Role</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>


              <tbody>
                {filteredUsers.map((item) => (
                  <tr key={item.id}>

                    <td>
                      <div className="admin-user-identity">
                        <div className="admin-user-avatar">
                          {getFullName(item).charAt(0).toUpperCase()}
                        </div>

                        <div>
                          <strong>{getFullName(item)}</strong>
                          <small>
                            @{item.username}
                          </small>
                          <small>
                            ID: {item.id}
                          </small>
                        </div>
                      </div>
                    </td>


                    <td>
                      <div className="admin-user-contact">
                        <span>
                          <Mail size={14} />
                          {item.email || "No email"}
                        </span>

                        <span>
                          <Phone size={14} />
                          {item.phone_number || "Not provided"}
                        </span>
                      </div>
                    </td>


                    <td>
                      <RoleBadge role={item.role} />
                    </td>


                    <td>
                      <span className="admin-user-date">
                        <CalendarDays size={14} />
                        {formatDate(item.date_joined)}
                      </span>
                    </td>


                    <td>
                      <StatusBadge active={item.is_active} />
                    </td>


                    <td>
                      <button
                        type="button"
                        className={`admin-user-action ${
                          item.is_active
                            ? "admin-deactivate-button"
                            : "admin-activate-button"
                        }`}
                        onClick={() => handleStatusChange(item)}
                        disabled={
                          updatingId === item.id ||
                          (Number(item.id) === Number(user?.id) && item.is_active)
                        }
                        title={
                          Number(item.id) === Number(user?.id)
                            ? "You cannot deactivate your own account"
                            : item.is_active
                              ? "Deactivate account"
                              : "Activate account"
                        }
                      >
                        {updatingId === item.id ? (
                          <LoaderCircle
                            size={15}
                            className="admin-spinning"
                          />
                        ) : item.is_active ? (
                          <UserX size={15} />
                        ) : (
                          <UserCheck size={15} />
                        )}

                        {updatingId === item.id
                          ? "Updating..."
                          : item.is_active
                            ? "Deactivate"
                            : "Activate"}
                      </button>
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>
          </div>
        )}

      </section>

      <p className="medical-disclaimer">
        Account management is restricted to authorized administrators.
        Deactivating an account prevents that user from accessing
        authenticated PillSync services.
      </p>

    </div>
  );
}
