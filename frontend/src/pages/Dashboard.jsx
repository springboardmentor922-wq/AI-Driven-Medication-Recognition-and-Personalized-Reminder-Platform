
import { useEffect, useState } from "react";

import {
  Pill,
  CalendarDays,
  Bell,
  Activity,
  CheckCircle,
  AlertCircle,
  Clock,
  BarChart3,
  Smartphone,
  RefreshCw,
  HeartPulse,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import "./Dashboard.css";

const PUSH_STORAGE_KEY = "pillsync_push_enabled";

function Dashboard() {
  const { user, enablePushNotifications } = useAuth();

  const [medicines, setMedicines] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [weeklySummary, setWeeklySummary] = useState(null);
  const [overallSummary, setOverallSummary] = useState(null);
  const [medicineAnalytics, setMedicineAnalytics] = useState([]);

  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [pushEnabled, setPushEnabled] = useState(() => {
    try {
      return localStorage.getItem(PUSH_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [pushLoading, setPushLoading] = useState(false);
  const [pushMessage, setPushMessage] = useState("");
  const [pushError, setPushError] = useState(false);

  // Load dashboard information
  const loadDashboard = async () => {
    setLoadingData(true);

    try {
      const results = await Promise.allSettled([
        api.get("/medicines/"),
        api.get("/schedules/"),
        api.get("/notifications/"),
        api.get("/analytics/weekly"),
        api.get("/analytics/report"),
        api.get("/analytics/by-medicine"),
      ]);

      const getList = (data) => {
        if (Array.isArray(data)) return data;
        return data?.items || [];
      };

      if (results[0].status === "fulfilled") {
        setMedicines(getList(results[0].value.data));
      }

      if (results[1].status === "fulfilled") {
        setSchedules(getList(results[1].value.data));
      }

      if (results[2].status === "fulfilled") {
        setNotifications(getList(results[2].value.data));
      }

      if (results[3].status === "fulfilled") {
        setWeeklySummary(results[3].value.data);
      }

      if (results[4].status === "fulfilled") {
        setOverallSummary(results[4].value.data);
      }

      if (results[5].status === "fulfilled") {
        setMedicineAnalytics(getList(results[5].value.data));
      }
    } catch (error) {
      console.error("Dashboard loading error:", error);
    } finally {
      setLoadingData(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  // Refresh dashboard
  const handleRefresh = async () => {
    setRefreshing(true);
    await loadDashboard();
  };

  // Enable push notifications
  const handleEnableNotifications = async () => {
    if (pushLoading) return;

    setPushLoading(true);
    setPushMessage("");
    setPushError(false);

    try {
      const result = await enablePushNotifications();

      if (result?.success) {
        setPushEnabled(true);

        try {
          localStorage.setItem(PUSH_STORAGE_KEY, "true");
        } catch (error) {
          console.warn("Storage error:", error);
        }

        setPushMessage(
          result.message ||
            "Push notifications registered successfully."
        );
      } else {
        setPushEnabled(false);

        try {
          localStorage.removeItem(PUSH_STORAGE_KEY);
        } catch {
          // Ignore storage errors.
        }

        setPushMessage(
          result?.message || "Unable to register notifications."
        );

        setPushError(true);
      }
    } catch (error) {
      console.error("Notification registration error:", error);

      setPushMessage(
        error.response?.data?.detail ||
          error.message ||
          "Something went wrong."
      );

      setPushError(true);
    } finally {
      setPushLoading(false);
    }
  };

  // Main statistics
  const stats = [
    {
      title: "Total Medicines",
      value: medicines.length,
      icon: Pill,
      color: "teal",
      description: "Medicines in your list",
    },
    {
      title: "Schedules",
      value: schedules.length,
      icon: CalendarDays,
      color: "blue",
      description: "Medication schedules",
    },
    {
      title: "Notifications",
      value: notifications.length,
      icon: Bell,
      color: "purple",
      description: "Available updates",
    },
    {
      title: "Account Status",
      value: user?.is_active ? "Active" : "Inactive",
      icon: CheckCircle,
      color: "green",
      description: "Account information",
    },
  ];

  // Dose statistics
  const doseStats = [
    {
      title: "Total Doses",
      value: overallSummary?.total_doses ?? 0,
      icon: Activity,
      color: "teal",
    },
    {
      title: "Doses Taken",
      value: overallSummary?.taken ?? 0,
      icon: CheckCircle,
      color: "green",
    },
    {
      title: "Doses Missed",
      value: overallSummary?.missed ?? 0,
      icon: AlertCircle,
      color: "red",
    },
    {
      title: "Adherence",
      value: `${overallSummary?.adherence_percentage ?? 0}%`,
      icon: BarChart3,
      color: "blue",
    },
  ];

  // Weekly chart data
  const weeklyChartData = weeklySummary
    ? [
        {
          name: "Taken",
          doses: weeklySummary.taken ?? 0,
        },
        {
          name: "Missed",
          doses: weeklySummary.missed ?? 0,
        },
        {
          name: "Pending",
          doses: weeklySummary.pending ?? 0,
        },
        {
          name: "Snoozed",
          doses: weeklySummary.snoozed ?? 0,
        },
      ]
    : [];

  // Medicine analytics chart data
  const medicineChartData = medicineAnalytics.map((medicine) => ({
    name: medicine.medicine_name || "Medicine",
    Taken: medicine.taken ?? 0,
    Missed: medicine.missed ?? 0,
  }));

  // Adherence chart data
  const adherenceChartData = [
    {
      name: "Taken",
      value: overallSummary?.taken ?? 0,
    },
    {
      name: "Missed",
      value: overallSummary?.missed ?? 0,
    },
  ];

  const COLORS = ["#168f84", "#e57373"];

  const adherencePercentage = Math.min(
    100,
    Math.max(
      0,
      Number(overallSummary?.adherence_percentage ?? 0)
    )
  );

  return (
    <div className="dashboard-overview">

      {/* Header */}
      <header className="dashboard-header dashboard-header-modern">
        <div>
          <span className="dashboard-eyebrow">
            <HeartPulse size={15} />
            YOUR PERSONAL HEALTH SPACE
          </span>

          <h1>Dashboard Overview</h1>

          <p>
            Welcome back, {user?.name || user?.full_name || "User"}!
          </p>
        </div>

        <button
          type="button"
          className="dashboard-refresh-button"
          onClick={handleRefresh}
          disabled={refreshing || loadingData}
        >
          <RefreshCw size={16} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </header>

      {/* Welcome Banner */}
      <section className="welcome-banner welcome-banner-modern">
        <div className="welcome-banner-content">
          <span className="welcome-label">
            WELCOME TO PILLSYNC
          </span>

          <h2>Your Health, Our Priority</h2>

          <p>
            Manage your medicines, schedules and daily medication
            activities in one place.
          </p>
        </div>

        <div className="welcome-banner-art">
          <div className="welcome-art-circle">
            <Pill size={62} />
          </div>
        </div>
      </section>

      {/* Main Statistics */}
      <section className="stats-grid stats-grid-modern">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div className="stat-card stat-card-modern" key={stat.title}>
              <div className={`stat-icon stat-icon-${stat.color}`}>
                <Icon size={23} />
              </div>

              <div className="stat-card-content">
                <p>{stat.title}</p>

                <h2>
                  {loadingData ? "..." : stat.value}
                </h2>

                <span>{stat.description}</span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Medication Overview */}
      <section className="overview-section">
        <div className="overview-heading dashboard-section-heading">
          <div>
            <span className="dashboard-eyebrow">
              PERFORMANCE
            </span>

            <h2>Medication Overview</h2>

            <p>
              Your overall medication tracking performance.
            </p>
          </div>
        </div>

        <div className="overview-stats-grid overview-stats-modern">
          {doseStats.map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                className="overview-stat-card overview-stat-modern"
                key={stat.title}
              >
                <div
                  className={`overview-stat-icon stat-icon-${stat.color}`}
                >
                  <Icon size={23} />
                </div>

                <div>
                  <p>{stat.title}</p>

                  <h2>
                    {loadingData ? "..." : stat.value}
                  </h2>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Adherence Progress */}
      <section className="dashboard-panel adherence-highlight">
        <div className="adherence-highlight-info">
          <div className="adherence-highlight-icon">
            <Activity size={23} />
          </div>

          <div>
            <h2>Medication Adherence</h2>

            <p>
              Overview of your recorded taken and missed doses.
            </p>
          </div>
        </div>

        <div className="adherence-progress-area">
          <div className="adherence-progress-track">
            <div
              className="adherence-progress-fill"
              style={{
                width: `${adherencePercentage}%`,
              }}
            />
          </div>

          <strong>
            {loadingData ? "..." : `${adherencePercentage}%`}
          </strong>
        </div>
      </section>

      {/* Weekly and Adherence Charts */}
      <section className="dashboard-graphs">

        {/* Weekly Chart */}
        <div className="dashboard-chart-card dashboard-chart-modern">
          <div className="chart-heading">
            <div>
              <span className="dashboard-eyebrow">
                THIS WEEK
              </span>

              <h2>Weekly Dose Summary</h2>

              <p>
                Your medication status this week.
              </p>
            </div>

            <div className="chart-heading-icon">
              <BarChart3 size={20} />
            </div>
          </div>

          {loadingData ? (
            <p className="empty-message">
              Loading weekly summary...
            </p>
          ) : weeklyChartData.every(
              (item) => item.doses === 0
            ) ? (
            <p className="empty-message">
              No weekly dose data available yet.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={weeklyChartData}>
                <CartesianGrid
                  strokeDasharray="3 5"
                  vertical={false}
                  stroke="#e9eeee"
                />

                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                />

                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                />

                <Tooltip />

                <Bar
                  dataKey="doses"
                  fill="#168f84"
                  radius={[7, 7, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Adherence Chart */}
        <div className="dashboard-chart-card dashboard-chart-modern">
          <div className="chart-heading">
            <div>
              <span className="dashboard-eyebrow">
                OVERALL RECORDS
              </span>

              <h2>Medication Adherence</h2>

              <p>
                Taken and missed dose comparison.
              </p>
            </div>

            <div className="chart-heading-icon">
              <Activity size={20} />
            </div>
          </div>

          {loadingData ? (
            <p className="empty-message">
              Loading adherence data...
            </p>
          ) : adherenceChartData.every(
              (item) => item.value === 0
            ) ? (
            <p className="empty-message">
              No completed dose records available yet.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={adherenceChartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  outerRadius={85}
                  innerRadius={50}
                  paddingAngle={3}
                >
                  {adherenceChartData.map((entry, index) => (
                    <Cell
                      key={entry.name}
                      fill={COLORS[index % COLORS.length]}
                    />
                  ))}
                </Pie>

                <Tooltip />

                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Medicine-wise Chart */}
      <section className="dashboard-chart-card dashboard-chart-modern medicine-chart-card">
        <div className="chart-heading">
          <div>
            <span className="dashboard-eyebrow">
              MEDICINE PERFORMANCE
            </span>

            <h2>Medicine-wise Tracking</h2>

            <p>
              Compare taken and missed doses for each medicine.
            </p>
          </div>

          <div className="chart-heading-icon">
            <Pill size={20} />
          </div>
        </div>

        {loadingData ? (
          <p className="empty-message">
            Loading medicine analytics...
          </p>
        ) : medicineChartData.length === 0 ? (
          <p className="empty-message">
            No medicine tracking data available yet.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={medicineChartData}>
              <CartesianGrid
                strokeDasharray="3 5"
                vertical={false}
                stroke="#e9eeee"
              />

              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
              />

              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
              />

              <Tooltip />

              <Legend />

              <Bar
                dataKey="Taken"
                fill="#168f84"
                radius={[5, 5, 0, 0]}
              />

              <Bar
                dataKey="Missed"
                fill="#e57373"
                radius={[5, 5, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </section>

      {/* Medicines and Schedules */}
      <section className="dashboard-content-grid">

        {/* Medicines */}
        <div className="dashboard-panel dashboard-list-panel">
          <div className="dashboard-panel-heading">
            <div className="dashboard-panel-title">
              <div className="dashboard-panel-heading-icon">
                <Pill size={19} />
              </div>

              <div>
                <h2>My Medicines</h2>
                <p>Your medicine list</p>
              </div>
            </div>

            <span className="dashboard-count">
              {medicines.length}
            </span>
          </div>

          {loadingData ? (
            <p>Loading medicines...</p>
          ) : medicines.length === 0 ? (
            <p className="empty-message">
              No medicines added yet.
            </p>
          ) : (
            medicines.slice(0, 5).map((medicine) => (
              <div
                className="dashboard-list-item"
                key={medicine.id}
              >
                <div className="dashboard-list-item-icon medicine-item-icon">
                  <Pill size={19} />
                </div>

                <div>
                  <strong>{medicine.name}</strong>

                  <p>
                    {medicine.dosage || "Dosage not specified"}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Schedules */}
        <div className="dashboard-panel dashboard-list-panel">
          <div className="dashboard-panel-heading">
            <div className="dashboard-panel-title">
              <div className="dashboard-panel-heading-icon">
                <CalendarDays size={19} />
              </div>

              <div>
                <h2>My Schedules</h2>
                <p>Your medication schedules</p>
              </div>
            </div>

            <span className="dashboard-count">
              {schedules.length}
            </span>
          </div>

          {loadingData ? (
            <p>Loading schedules...</p>
          ) : schedules.length === 0 ? (
            <p className="empty-message">
              No schedules available yet.
            </p>
          ) : (
            schedules.slice(0, 5).map((schedule) => (
              <div
                className="dashboard-list-item"
                key={schedule.id}
              >
                <div className="dashboard-list-item-icon schedule-item-icon">
                  <Clock size={19} />
                </div>

                <div>
                  <strong>
                    {schedule.medicine_name ||
                      "Medication Schedule"}
                  </strong>

                  <p>
                    {schedule.time ||
                      (Array.isArray(schedule.times)
                        ? schedule.times.join(", ")
                        : "Time not specified")}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Push Notifications */}
      <section className="dashboard-panel push-notification-panel push-panel-modern">
        <div className="push-notification-content">
          <div className="push-notification-icon">
            <Smartphone size={27} />
          </div>

          <div className="push-notification-text">
            <span className="dashboard-eyebrow">
              STAY UPDATED
            </span>

            <h2>Medication Push Reminders</h2>

            <p>
              Enable notifications to receive reminders about your
              scheduled medication.
            </p>

            {typeof Notification !== "undefined" &&
              Notification.permission === "granted" && (
                <p className="push-success">
                  <CheckCircle size={16} />
                  Browser notification permission is granted.
                </p>
              )}

            {pushMessage && (
              <p className={pushError ? "push-error" : "push-success"}>
                {pushError ? (
                  <AlertCircle size={16} />
                ) : (
                  <CheckCircle size={16} />
                )}

                {pushMessage}
              </p>
            )}
          </div>

          <button
            type="button"
            className="push-notification-button"
            onClick={handleEnableNotifications}
            disabled={pushLoading}
          >
            {pushLoading
              ? "Registering..."
              : pushEnabled
                ? "Notifications Enabled"
                : "Enable Notifications"}
          </button>
        </div>
      </section>

      {/* Recent Notifications */}
      <section className="dashboard-panel notification-panel dashboard-list-panel">
        <div className="dashboard-panel-heading">
          <div className="dashboard-panel-title">
            <div className="dashboard-panel-heading-icon">
              <Bell size={19} />
            </div>

            <div>
              <h2>Recent Notifications</h2>
              <p>Your latest medication updates</p>
            </div>
          </div>

          <span className="dashboard-count">
            {notifications.length}
          </span>
        </div>

        {loadingData ? (
          <p>Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <p className="empty-message">
            You have no notifications.
          </p>
        ) : (
          notifications.slice(0, 5).map((notification) => (
            <div
              className="dashboard-list-item"
              key={notification.id}
            >
              <div className="dashboard-list-item-icon notification-item-icon">
                <Bell size={19} />
              </div>

              <div>
                <strong>
                  {notification.title || "Notification"}
                </strong>

                <p>
                  {notification.message ||
                    "You have a new update."}
                </p>
              </div>
            </div>
          ))
        )}
      </section>

    </div>
  );
}

export default Dashboard;
