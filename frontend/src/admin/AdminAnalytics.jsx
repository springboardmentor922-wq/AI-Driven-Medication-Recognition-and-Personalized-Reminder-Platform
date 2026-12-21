import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Users,
  Pill,
  HeartHandshake,
  Bell,
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  TrendingUp,
  RefreshCw,
  AlertCircle,
  LoaderCircle,
  BarChart3,
} from "lucide-react";

import api from "../api/client";
import ModuleHeader from "../components/ModuleHeader";
import "./AdminAnalytics.css";

const EMPTY_ANALYTICS = {
  period: "last_30_days",
  users: { total: 0, new: 0, active: 0 },
  doses: {
    total: 0,
    taken: 0,
    skipped: 0,
    pending: 0,
    adherence_percentage: 0,
    daily: [],
  },
  medicines: { total: 0, active: 0, low_stock: 0 },
  assignments: { total: 0, active: 0 },
  notifications: { total: 0, unread: 0, breakdown: [] },
};

const safeNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const formatNumber = (value) =>
  safeNumber(value).toLocaleString("en-IN");

function MetricCard({ icon: Icon, label, value, description, tone = "teal" }) {
  return (
    <article className={`analytics-metric-card analytics-tone-${tone}`}>
      <div className="analytics-metric-top">
        <span>{label}</span>
        <div className="analytics-metric-icon">
          <Icon size={19} />
        </div>
      </div>

      <strong>{formatNumber(value)}</strong>
      <p>{description}</p>
    </article>
  );
}

function ProgressRow({ label, value, total, color = "teal" }) {
  const percentage =
    total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;

  return (
    <div className="analytics-progress-row">
      <div className="analytics-progress-label">
        <span>{label}</span>
        <strong>{formatNumber(value)}</strong>
      </div>

      <div className="analytics-progress-track">
        <div
          className={`analytics-progress-fill analytics-fill-${color}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function DailyActivityChart({ data }) {
  const chartData = useMemo(() => {
    if (!Array.isArray(data)) return [];

    return data.map((item) => {
      const rawDay = item.day;
      const parsedDate = rawDay ? new Date(rawDay) : null;

      return {
        label:
          parsedDate && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
              })
            : String(rawDay || "—"),
        total: safeNumber(item.total),
      };
    });
  }, [data]);

  const maximum = Math.max(1, ...chartData.map((item) => item.total));

  if (!chartData.length) {
    return (
      <div className="analytics-empty-chart">
        <BarChart3 size={27} />
        <span>No daily dose activity is available for this period.</span>
      </div>
    );
  }

  return (
    <div className="analytics-daily-chart">
      {chartData.map((item, index) => {
        const height = Math.max(3, (item.total / maximum) * 100);

        return (
          <div className="analytics-chart-column" key={`${item.label}-${index}`}>
            <div className="analytics-chart-value">{item.total}</div>
            <div className="analytics-chart-bar-area">
              <div
                className="analytics-chart-bar"
                style={{ height: `${height}%` }}
                title={`${item.label}: ${item.total} doses`}
              />
            </div>
            <span className="analytics-chart-date">{item.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function NotificationBreakdown({ items }) {
  const rows = Array.isArray(items) ? items : [];
  const maximum = Math.max(
    1,
    ...rows.map((item) => safeNumber(item.total))
  );

  if (!rows.length) {
    return (
      <div className="analytics-empty-state">
        No notification breakdown is available.
      </div>
    );
  }

  return (
    <div className="analytics-notification-list">
      {rows.map((item) => {
        const total = safeNumber(item.total);
        const percentage = (total / maximum) * 100;

        return (
          <div
            className="analytics-notification-row"
            key={item.notification_type}
          >
            <div className="analytics-notification-label">
              <span>
                {String(item.notification_type || "Other")
                  .replaceAll("_", " ")
                  .replace(/\b\w/g, (letter) => letter.toUpperCase())}
              </span>
              <strong>{formatNumber(total)}</strong>
            </div>

            <div className="analytics-progress-track">
              <div
                className="analytics-progress-fill analytics-fill-purple"
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function AdminAnalytics() {
  const [analytics, setAnalytics] = useState(EMPTY_ANALYTICS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get("/admin/analytics/");
      const data = response.data?.analytics || response.data || {};

      setAnalytics({
        ...EMPTY_ANALYTICS,
        ...data,
        users: { ...EMPTY_ANALYTICS.users, ...(data.users || {}) },
        doses: { ...EMPTY_ANALYTICS.doses, ...(data.doses || {}) },
        medicines: {
          ...EMPTY_ANALYTICS.medicines,
          ...(data.medicines || {}),
        },
        assignments: {
          ...EMPTY_ANALYTICS.assignments,
          ...(data.assignments || {}),
        },
        notifications: {
          ...EMPTY_ANALYTICS.notifications,
          ...(data.notifications || {}),
        },
      });
    } catch (err) {
      console.error("Failed to load platform analytics:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load platform analytics. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const doses = analytics.doses;
  const notifications = analytics.notifications;

  const adherence = Math.min(
    100,
    Math.max(0, safeNumber(doses.adherence_percentage))
  );

  if (loading) {
    return (
      <div className="dashboard-content admin-analytics-page">
        <ModuleHeader
          badge="ADMINISTRATION"
          title="Platform Analytics"
          description="Monitor user growth, medication activity, adherence and platform notifications."
          icon={BarChart3}
        />

        <div className="analytics-state">
          <LoaderCircle className="analytics-spin" size={30} />
          <p>Loading platform analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-content admin-analytics-page">
      <ModuleHeader
        badge="ADMINISTRATION"
        title="Platform Analytics"
        description="Monitor user growth, medication activity, adherence and platform notifications."
        icon={BarChart3}
        actions={
          <button
            type="button"
            className="refresh-button"
            onClick={() => loadAnalytics(true)}
            disabled={refreshing}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "analytics-spin" : ""}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        }
      />

      {error && (
        <div className="analytics-feedback analytics-feedback-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button type="button" onClick={() => loadAnalytics(true)}>
            Retry
          </button>
        </div>
      )}

      <div className="analytics-period-note">
        <Activity size={16} />
        <span>Analytics period: Last 30 days, unless otherwise indicated.</span>
      </div>

      <section className="analytics-section">
        <div className="analytics-section-heading">
          <div>
            <span className="analytics-eyebrow">PLATFORM OVERVIEW</span>
            <h2>Key Statistics</h2>
            <p>A snapshot of the current platform database.</p>
          </div>
        </div>

        <div className="analytics-metrics-grid">
          <MetricCard
            icon={Users}
            label="Total Users"
            value={analytics.users.total}
            description={`${formatNumber(analytics.users.active)} active users`}
          />
          <MetricCard
            icon={TrendingUp}
            label="New Users"
            value={analytics.users.new}
            description="Joined in the last 30 days"
            tone="blue"
          />
          <MetricCard
            icon={Pill}
            label="Total Medicines"
            value={analytics.medicines.total}
            description={`${formatNumber(analytics.medicines.active)} active medicines`}
            tone="purple"
          />
          <MetricCard
            icon={HeartHandshake}
            label="Active Assignments"
            value={analytics.assignments.active}
            description={`${formatNumber(analytics.assignments.total)} total assignments`}
            tone="green"
          />
          <MetricCard
            icon={Bell}
            label="Notifications"
            value={notifications.total}
            description={`${formatNumber(notifications.unread)} unread notifications`}
            tone="orange"
          />
          <MetricCard
            icon={Package}
            label="Low-stock Medicines"
            value={analytics.medicines.low_stock}
            description="Active medicines at or below threshold"
            tone="red"
          />
        </div>
      </section>

      <section className="analytics-section">
        <div className="analytics-section-heading">
          <div>
            <span className="analytics-eyebrow">MEDICATION ADHERENCE</span>
            <h2>Dose Statistics</h2>
            <p>Dose records scheduled within the last 30 days.</p>
          </div>
        </div>

        <div className="analytics-dose-layout">
          <div className="analytics-adherence-card">
            <div className="analytics-adherence-icon">
              <Activity size={22} />
            </div>

            <span>Recorded-dose adherence</span>
            <strong>{adherence.toFixed(2)}%</strong>

            <div className="analytics-adherence-track">
              <div
                className="analytics-adherence-fill"
                style={{ width: `${adherence}%` }}
              />
            </div>

            <p>
              Calculated from taken doses divided by taken plus skipped doses.
              Pending doses are excluded.
            </p>
          </div>

          <div className="analytics-dose-breakdown">
            <div className="analytics-dose-total">
              <span>Total scheduled doses</span>
              <strong>{formatNumber(doses.total)}</strong>
            </div>

            <ProgressRow
              label="Taken"
              value={safeNumber(doses.taken)}
              total={safeNumber(doses.total)}
              color="green"
            />
            <ProgressRow
              label="Skipped"
              value={safeNumber(doses.skipped)}
              total={safeNumber(doses.total)}
              color="red"
            />
            <ProgressRow
              label="Pending"
              value={safeNumber(doses.pending)}
              total={safeNumber(doses.total)}
              color="orange"
            />
          </div>
        </div>

        <div className="analytics-chart-panel">
          <div className="analytics-panel-heading">
            <div>
              <h3>Daily Dose Activity</h3>
              <p>Total scheduled doses by day.</p>
            </div>
            <BarChart3 size={20} />
          </div>

          <DailyActivityChart data={doses.daily} />
        </div>
      </section>

      <div className="analytics-two-column">
        <section className="analytics-chart-panel">
          <div className="analytics-panel-heading">
            <div>
              <span className="analytics-eyebrow">NOTIFICATION ACTIVITY</span>
              <h3>Notification Breakdown</h3>
              <p>Notifications grouped by type over the last 30 days.</p>
            </div>
            <Bell size={20} />
          </div>

          <NotificationBreakdown items={notifications.breakdown} />

          <div className="analytics-notification-summary">
            <div>
              <span>Total</span>
              <strong>{formatNumber(notifications.total)}</strong>
            </div>
            <div>
              <span>Unread</span>
              <strong>{formatNumber(notifications.unread)}</strong>
            </div>
          </div>
        </section>

        <section className="analytics-chart-panel">
          <div className="analytics-panel-heading">
            <div>
              <span className="analytics-eyebrow">INVENTORY & ASSIGNMENTS</span>
              <h3>Platform Operations</h3>
              <p>Current database totals.</p>
            </div>
            <Package size={20} />
          </div>

          <div className="analytics-operation-item">
            <div className="analytics-operation-icon">
              <Pill size={18} />
            </div>
            <div>
              <span>Active medicines</span>
              <strong>{formatNumber(analytics.medicines.active)}</strong>
            </div>
            <CheckCircle2 size={18} className="analytics-operation-status" />
          </div>

          <div className="analytics-operation-item">
            <div className="analytics-operation-icon analytics-operation-warning">
              <Package size={18} />
            </div>
            <div>
              <span>Low-stock medicines</span>
              <strong>{formatNumber(analytics.medicines.low_stock)}</strong>
            </div>
            <AlertCircle size={18} className="analytics-operation-warning-text" />
          </div>

          <div className="analytics-operation-item">
            <div className="analytics-operation-icon">
              <HeartHandshake size={18} />
            </div>
            <div>
              <span>Total caregiver assignments</span>
              <strong>{formatNumber(analytics.assignments.total)}</strong>
            </div>
            <Activity size={18} className="analytics-operation-status" />
          </div>

          <div className="analytics-operation-item">
            <div className="analytics-operation-icon">
              <CheckCircle2 size={18} />
            </div>
            <div>
              <span>Active caregiver assignments</span>
              <strong>{formatNumber(analytics.assignments.active)}</strong>
            </div>
            <CheckCircle2 size={18} className="analytics-operation-status" />
          </div>
        </section>
      </div>

      <div className="analytics-footer-note">
        <Clock size={16} />
        <span>
          These figures are retrieved from the PillSync database through the
          Admin Analytics API. Refresh to retrieve the latest available data.
        </span>
      </div>
    </div>
  );
}