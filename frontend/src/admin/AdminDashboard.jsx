
import { driver } from "driver.js";
import "driver.js/dist/driver.css";

import { useCallback, useEffect, useState } from "react";

import {
  Activity,
  Users,
  UserRound,
  HeartHandshake,
  ShieldCheck,
  Pill,
  Bell,
  CalendarClock,
  RefreshCw,
  HelpCircle,
  ArrowUpRight,
  ClipboardList,
  Settings,
  ChartNoAxesCombined,
  CheckCircle2,
  Clock,
  XCircle,
} from "lucide-react";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import { useNavigate } from "react-router-dom";

import api from "../api/client";
import ModuleHeader from "../components/ModuleHeader";


function Metric({ icon: Icon, label, value, description }) {
  return (
    <div className="metric-card">
      <div className="metric-icon">
        <Icon size={21} />
      </div>

      <p>{label}</p>
      <h2>{value ?? 0}</h2>
      <span>{description}</span>
    </div>
  );
}


function DoseOverview({ doses = {} }) {
  const total = Number(doses.total) || 0;
  const taken = Number(doses.taken) || 0;
  const skipped = Number(doses.skipped) || 0;
  const pending = Number(doses.pending) || 0;

  const completed = taken + skipped;
  const adherence = completed > 0
    ? (taken / completed) * 100
    : 0;

  const chartData = [
    { name: "Taken", value: taken },
    { name: "Skipped", value: skipped },
    { name: "Pending", value: pending },
  ];

  const COLORS = ["#0d9488", "#ef4444", "#e5f2ef"];

  return (
    <section
      className="dashboard-panel"
      data-tour="admin-dose-overview"
    >
      <div className="admin-section-heading">
        <div>
          <span className="eyebrow">MEDICATION ACTIVITY</span>
          <h2>Dose Overview</h2>
        </div>

        <Activity size={21} />
      </div>

      <div className="admin-dose-layout">
        <div className="admin-dose-chart">
          <ResponsiveContainer width="100%" height={190}>
            <PieChart>
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={76}
                paddingAngle={2}
                stroke="none"
              >
                {chartData.map((entry, index) => (
                  <Cell
                    key={entry.name}
                    fill={COLORS[index]}
                  />
                ))}
              </Pie>

              <Tooltip />
            </PieChart>
          </ResponsiveContainer>

          <div className="admin-dose-chart-center">
            <strong>{total}</strong>
            <span>Total doses</span>
          </div>
        </div>

        <div className="admin-dose-details">
          <div className="admin-dose-stat">
            <span className="adherence-dot taken-dot" />
            <div>
              <strong>{taken}</strong>
              <small>Doses taken</small>
            </div>
          </div>

          <div className="admin-dose-stat">
            <span className="adherence-dot skipped-dot" />
            <div>
              <strong>{skipped}</strong>
              <small>Doses skipped</small>
            </div>
          </div>

          <div className="admin-dose-stat">
            <span className="adherence-dot remaining-dot" />
            <div>
              <strong>{pending}</strong>
              <small>Pending doses</small>
            </div>
          </div>

          <div className="admin-dose-adherence">
            <span>Recorded-dose adherence</span>
            <strong>{adherence.toFixed(1)}%</strong>
          </div>
        </div>
      </div>
    </section>
  );
}


function AssignmentOverview({ assignments = {} }) {
  const items = [
    {
      label: "Active",
      value: assignments.active,
      icon: CheckCircle2,
      className: "taken-dot",
    },
    {
      label: "Pending",
      value: assignments.pending,
      icon: Clock,
      className: "remaining-dot",
    },
    {
      label: "Rejected",
      value: assignments.rejected,
      icon: XCircle,
      className: "skipped-dot",
    },
    {
      label: "Revoked",
      value: assignments.revoked,
      icon: XCircle,
      className: "skipped-dot",
    },
  ];

  return (
    <section
      className="dashboard-panel"
      data-tour="admin-assignments"
    >
      <div className="admin-section-heading">
        <div>
          <span className="eyebrow">CARE NETWORK</span>
          <h2>Caregiver Assignments</h2>
        </div>

        <HeartHandshake size={21} />
      </div>

      <div className="admin-assignment-total">
        <strong>{assignments.total ?? 0}</strong>
        <span>Total assignments</span>
      </div>

      <div className="admin-assignment-list">
        {items.map((item) => {
          const Icon = item.icon;

          return (
            <div
              className="admin-assignment-row"
              key={item.label}
            >
              <div>
                <Icon size={17} />
                <span>{item.label}</span>
              </div>

              <strong>{item.value ?? 0}</strong>
            </div>
          );
        })}
      </div>
    </section>
  );
}


function QuickActions({ navigate }) {
  const actions = [
    {
      title: "Manage Users",
      description: "View and manage platform accounts",
      icon: Users,
      path: "/app/users",
    },
    {
      title: "Caregiver Assignments",
      description: "Review patient-caregiver connections",
      icon: HeartHandshake,
      path: "/app/assignments",
    },
    {
      title: "Platform Analytics",
      description: "Explore platform performance",
      icon: ChartNoAxesCombined,
      path: "/app/analytics",
    },
    {
      title: "System Settings",
      description: "Manage platform-level settings",
      icon: Settings,
      path: "/app/system",
    },
  ];

  return (
    <section
      className="dashboard-panel"
      data-tour="admin-quick-actions"
    >
      <div className="admin-section-heading">
        <div>
          <span className="eyebrow">ADMINISTRATION</span>
          <h2>Quick Actions</h2>
        </div>

        <ArrowUpRight size={21} />
      </div>

      <div className="quick-actions-list">
        {actions.map((action) => {
          const Icon = action.icon;

          return (
            <button
              type="button"
              className="quick-action-item"
              key={action.title}
              onClick={() => navigate(action.path)}
            >
              <span className="quick-action-icon">
                <Icon size={21} />
              </span>

              <span className="quick-action-text">
                <strong>{action.title}</strong>
                <small>{action.description}</small>
              </span>

              <ArrowUpRight
                size={17}
                className="quick-action-arrow"
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}


function RecentActivities({ activities = [] }) {
  return (
    <section
      className="dashboard-panel"
      data-tour="admin-activities"
    >
      <div className="admin-section-heading">
        <div>
          <span className="eyebrow">PLATFORM MONITORING</span>
          <h2>Recent Activities</h2>
        </div>

        <ClipboardList size={21} />
      </div>

      {activities.length === 0 ? (
        <div className="admin-empty-state">
          <Activity size={27} />

          <strong>No activities recorded yet</strong>

          <p>
            Administrative and platform activity records will
            appear here when available.
          </p>
        </div>
      ) : (
        <div className="admin-activity-list">
          {activities.slice(0, 6).map((activity, index) => (
            <div
              className="admin-activity-row"
              key={activity.id ?? index}
            >
              <div className="admin-activity-icon">
                <Activity size={17} />
              </div>

              <div className="admin-activity-content">
                <strong>
                  {activity.action || "Platform activity"}
                </strong>

                <p>
                  {activity.description || "No description available"}
                </p>

                <small>
                  {activity.actor_name || "System"}
                  {activity.created_at
                    ? ` · ${new Date(activity.created_at).toLocaleString()}`
                    : ""}
                </small>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}


export default function AdminDashboard({ user }) {
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/admin/dashboard/");
      setDashboard(response.data || {});
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load Admin dashboard data. Please check your backend."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);


  function startDashboardTour() {
    const tour = driver({
      showProgress: true,
      animate: true,
      smoothScroll: true,
      allowClose: true,
      overlayOpacity: 0.65,
      stagePadding: 8,
      stageRadius: 12,

      nextBtnText: "Next",
      prevBtnText: "Previous",
      doneBtnText: "Finish",

      steps: [
        {
          element: '[data-tour="admin-welcome"]',
          popover: {
            title: "Welcome to the Admin Dashboard",
            description:
              "This is your central PillSync administration workspace. Monitor users, medication activity, caregiver assignments and platform operations.",
            side: "bottom",
            align: "start",
          },
        },
        {
          element: '[data-tour="admin-metrics"]',
          popover: {
            title: "Platform Overview",
            description:
              "Monitor total users, active accounts, patients, caregivers, assignments and medicines through these live statistics.",
            side: "bottom",
          },
        },
        {
          element: '[data-tour="admin-dose-overview"]',
          popover: {
            title: "Medication Activity",
            description:
              "Review platform-wide taken, skipped and pending dose counts.",
            side: "left",
          },
        },
        {
          element: '[data-tour="admin-assignments"]',
          popover: {
            title: "Caregiver Assignments",
            description:
              "Monitor active, pending, rejected and revoked caregiver assignments.",
            side: "right",
          },
        },
        {
          element: '[data-tour="admin-quick-actions"]',
          popover: {
            title: "Administration Shortcuts",
            description:
              "Quickly access user management, caregiver assignments, analytics and system settings.",
            side: "left",
          },
        },
        {
          element: '[data-tour="admin-activities"]',
          popover: {
            title: "Recent Platform Activities",
            description:
              "Review recorded administrative and platform activities in this section.",
            side: "left",
          },
        },
      ],
    });

    tour.drive();
  }


  if (loading) {
    return (
      <div className="loading-state">
        Loading Admin dashboard...
      </div>
    );
  }

  const users = dashboard?.users || {};
  const assignments = dashboard?.assignments || {};
  const doses = dashboard?.doses || {};
  const medicines = dashboard?.medicines || {};
  const notifications = dashboard?.notifications || {};

  const activities = Array.isArray(dashboard?.recent_activities)
    ? dashboard.recent_activities
    : [];

  return (
    <section className="dashboard-content">

      <div data-tour="admin-welcome">
        <ModuleHeader
          badge="ADMIN WORKSPACE"
          title={`Welcome, ${user?.name?.trim() || "Administrator"}`}
          description="Monitor users, medication activity and overall PillSync platform operations."
          icon={ShieldCheck}
          actions={
            <>
              <button
                type="button"
                className="refresh-button"
                onClick={startDashboardTour}
              >
                <HelpCircle size={16} />
                Guided Tour
              </button>

              <button
                type="button"
                className="refresh-button"
                onClick={loadDashboard}
              >
                <RefreshCw size={16} />
                Refresh
              </button>
            </>
          }
        />
      </div>

      {error && (
        <div className="dashboard-error">
          {error}
        </div>
      )}

      <div
        className="metrics-grid"
        data-tour="admin-metrics"
      >
        <Metric
          icon={Users}
          label="Total Users"
          value={users.total}
          description={`${users.active ?? 0} active accounts`}
        />

        <Metric
          icon={UserRound}
          label="Patients"
          value={users.patients}
          description="Registered patients"
        />

        <Metric
          icon={HeartHandshake}
          label="Caregivers"
          value={users.caregivers}
          description="Registered caregivers"
        />

        <Metric
          icon={ShieldCheck}
          label="Administrators"
          value={users.admins}
          description="Admin accounts"
        />

        <Metric
          icon={CheckCircle2}
          label="Active Assignments"
          value={assignments.active}
          description={`${assignments.total ?? 0} total assignments`}
        />

        <Metric
          icon={Pill}
          label="Active Medicines"
          value={medicines.active}
          description={`${medicines.total ?? 0} total medicines`}
        />

        <Metric
          icon={Bell}
          label="Notifications"
          value={notifications.total}
          description={`${notifications.unread ?? 0} unread notifications`}
        />

        <Metric
          icon={CalendarClock}
          label="Scheduled Doses"
          value={doses.total}
          description={`${doses.pending ?? 0} pending doses`}
        />
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-column">

          <DoseOverview doses={doses} />

          <AssignmentOverview assignments={assignments} />

        </div>

        <div className="dashboard-column">

          <QuickActions navigate={navigate} />

          <RecentActivities activities={activities} />

        </div>
      </div>

      <p className="medical-disclaimer">
        PillSync administration provides platform-level monitoring
        and management. Medication records reflect user-reported
        information and do not independently verify medication ingestion.
      </p>

    </section>
  );
}
