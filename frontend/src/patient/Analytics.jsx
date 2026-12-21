import ModuleHeader from "../components/ModuleHeader";
import { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle,
  Clock,
  XCircle,
  TrendingUp,
  RefreshCw,
  AlertCircle,
  Pill,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

const API_BASE =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

const COLORS = ["#0d9488", "#f59e0b", "#ef4444"];

export default function Analytics() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchAnalytics = async () => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("pillsync_access");

      if (!token) {
        throw new Error("Session expired. Please log in again.");
      }

      const response = await fetch(
        `${API_BASE}/analytics/adherence/`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to load medication analytics."
        );
      }

      setAnalytics(data);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  if (loading) {
    return (
      <section className="dashboard-content">
        <div className="analytics-loading">
          <RefreshCw className="analytics-spin" size={25} />
          <p>Loading your medication analytics...</p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="dashboard-content">
        <ModuleHeader
  badge="PATIENT WORKSPACE"
  title="Medication Analytics"
  description="Monitor your medication adherence and dose activity."
  icon={Activity}
/>

        <div className="analytics-error">
          <AlertCircle size={20} />
          <span>{error}</span>
          <button onClick={fetchAnalytics}>
            Retry
          </button>
        </div>
      </section>
    );
  }

  const total = Number(analytics?.eligible_doses ?? 0);
  const taken = Number(analytics?.taken ?? 0);
  const skipped = Number(analytics?.skipped ?? 0);
  const pending = Number(analytics?.pending ?? 0);

  const adherence = Math.min(
    100,
    Math.max(0, Number(analytics?.adherence_percent ?? 0))
  );

  const chartData = [
    { name: "Taken", value: taken },
    { name: "Pending", value: pending },
    { name: "Skipped", value: skipped },
  ].filter((item) => item.value > 0);

  const stats = [
    {
      title: "Total doses",
      value: total,
      description: "Eligible scheduled doses",
      icon: Pill,
      className: "analytics-blue",
    },
    {
      title: "Taken doses",
      value: taken,
      description: "Successfully logged",
      icon: CheckCircle,
      className: "analytics-green",
    },
    {
      title: "Pending doses",
      value: pending,
      description: "Awaiting your action",
      icon: Clock,
      className: "analytics-orange",
    },
    {
      title: "Skipped doses",
      value: skipped,
      description: "Marked as skipped",
      icon: XCircle,
      className: "analytics-red",
    },
  ];

  return (
    <section className="dashboard-content">
      <ModuleHeader
  badge="MEDICATION INSIGHTS"
  title="Medication Analytics"
  description="Monitor your medication adherence, review dose statistics, and understand your daily medication activity."
  icon={Activity}
  actions={
    <button
      type="button"
      className="refresh-button"
      onClick={fetchAnalytics}
    >
      <RefreshCw size={16} />
      Refresh
    </button>
  }
/>

      {/* Adherence overview */}
      <div className="dashboard-panel adherence-panel">
        <div className="adherence-top">
          <div>
            <span className="analytics-label">
              OVERALL MEDICATION ADHERENCE
            </span>
            <h2>{adherence.toFixed(1)}%</h2>
            <p>
              {taken} of {total} eligible doses marked as taken.
            </p>
          </div>

          <div className="adherence-icon">
            <TrendingUp size={27} />
          </div>
        </div>

        <div className="adherence-track">
          <div
            className="adherence-progress"
            style={{ width: `${adherence}%` }}
          />
        </div>

        <div className="adherence-footer">
          <span>0%</span>
          <span>100%</span>
        </div>
      </div>

      {/* Statistics */}
      <div className="analytics-stats-grid">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              className="dashboard-panel analytics-stat-card"
              key={stat.title}
            >
              <div className={`analytics-stat-icon ${stat.className}`}>
                <Icon size={21} />
              </div>

              <div>
                <p>{stat.title}</p>
                <h2>{stat.value}</h2>
                <span>{stat.description}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Dose distribution */}
      <div className="analytics-bottom-grid">
        <div className="dashboard-panel analytics-chart-panel">
          <div className="analytics-panel-heading">
            <div>
              <h2>Dose distribution</h2>
              <p>Breakdown of your recorded dose statuses.</p>
            </div>
            <Activity size={21} />
          </div>

          {chartData.length > 0 ? (
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={65}
                    outerRadius={100}
                    paddingAngle={4}
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          entry.name === "Taken"
                            ? COLORS[0]
                            : entry.name === "Pending"
                              ? COLORS[1]
                              : COLORS[2]
                        }
                      />
                    ))}
                  </Pie>

                  <Tooltip />
                  <Legend verticalAlign="bottom" />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="analytics-empty">
              <Activity size={35} />
              <p>No dose activity available yet.</p>
              <span>
                Your chart will appear when doses are recorded.
              </span>
            </div>
          )}
        </div>

        <div className="dashboard-panel analytics-summary-panel">
          <div className="analytics-panel-heading">
            <div>
              <h2>Dose summary</h2>
              <p>Your current recorded dose status.</p>
            </div>
          </div>

          <div className="dose-summary-list">
            <div>
              <span className="summary-dot taken-dot" />
              <span>Taken</span>
              <strong>{taken}</strong>
            </div>

            <div>
              <span className="summary-dot pending-dot" />
              <span>Pending</span>
              <strong>{pending}</strong>
            </div>

            <div>
              <span className="summary-dot skipped-dot" />
              <span>Skipped</span>
              <strong>{skipped}</strong>
            </div>

            <div className="summary-total">
              <span>Total eligible doses</span>
              <strong>{total}</strong>
            </div>
          </div>
        </div>
      </div>

      <p className="analytics-disclaimer">
        Analytics are calculated from the dose records available in your
        PillSync account. They are intended for medication tracking,
        not medical diagnosis.
      </p>
    </section>
  );
}
