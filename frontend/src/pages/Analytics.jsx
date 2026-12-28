
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import {
  Activity,
  CheckCircle2,
  XCircle,
  Clock3,
  RefreshCw,
  TrendingUp,
  Pill,
  CalendarDays,
  AlertCircle,
  ChartColumnIncreasing,
} from "lucide-react";

import api from "../services/api";
import "./Analytics.css";

function Analytics() {
  const [period, setPeriod] = useState("daily");
  const [summary, setSummary] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [missed, setMissed] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    setError("");

    try {
      const [summaryResponse, medicineResponse, missedResponse] =
        await Promise.all([
          api.get(`/analytics/${period}`),
          api.get("/analytics/by-medicine"),
          api.get("/analytics/missed"),
        ]);

      setSummary(summaryResponse.data);

      setMedicines(
        Array.isArray(medicineResponse.data)
          ? medicineResponse.data
          : []
      );

      setMissed(missedResponse.data);
    } catch (err) {
      console.error("Analytics loading error:", err);

      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to load analytics. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period]);

  useEffect(() => {
    setLoading(true);
    loadAnalytics();
  }, [loadAnalytics]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadAnalytics();
  };

  const adherence = Math.min(
    100,
    Math.max(0, Number(summary?.adherence_percentage) || 0)
  );

  const chartData = useMemo(() => {
    return medicines.map((medicine) => ({
      name: medicine.medicine_name || "Medicine",
      Taken: Number(medicine.taken) || 0,
      Missed: Number(medicine.missed) || 0,
    }));
  }, [medicines]);

  const stats = [
    {
      title: "Total Doses",
      value: summary?.total_doses ?? 0,
      subtitle: "Recorded doses",
      icon: Activity,
      color: "teal",
    },
    {
      title: "Taken",
      value: summary?.taken ?? 0,
      subtitle: "Completed doses",
      icon: CheckCircle2,
      color: "green",
    },
    {
      title: "Missed",
      value: summary?.missed ?? 0,
      subtitle: "Missed records",
      icon: XCircle,
      color: "red",
    },
    {
      title: "Pending",
      value: summary?.pending ?? 0,
      subtitle: "Awaiting action",
      icon: Clock3,
      color: "orange",
    },
  ];

  return (
    <div className="analytics-page">
      <div className="analytics-container">

        {/* HEADER */}
        <header className="analytics-header">
          <div>
            <div className="analytics-eyebrow">
              <Activity size={15} />
              HEALTH INSIGHTS
            </div>

            <h1>Medication Analytics</h1>

            <p>
              Understand your medication activity and track your
              adherence progress.
            </p>
          </div>

          <button
            className="analytics-refresh"
            onClick={handleRefresh}
            disabled={loading || refreshing}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "analytics-spin" : ""}
            />
            Refresh
          </button>
        </header>

        {/* PERIOD FILTER */}
        <section className="analytics-toolbar">
          <div className="analytics-period-label">
            <CalendarDays size={17} />
            <span>Overview period</span>
          </div>

          <div className="analytics-periods">
            {["daily", "weekly", "monthly"].map((item) => (
              <button
                key={item}
                className={
                  period === item ? "active-period" : ""
                }
                onClick={() => setPeriod(item)}
                disabled={loading}
              >
                {item.charAt(0).toUpperCase() + item.slice(1)}
              </button>
            ))}
          </div>
        </section>

        {/* ERROR */}
        {error && (
          <div className="analytics-error">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {/* LOADING */}
        {loading ? (
          <div className="analytics-loading">
            <RefreshCw size={25} className="analytics-spin" />
            <p>Preparing your analytics...</p>
          </div>
        ) : summary ? (
          <>

            {/* SUMMARY CARDS */}
            <section className="analytics-stats">
              {stats.map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    className="analytics-stat-card"
                    key={item.title}
                  >
                    <div
                      className={`analytics-stat-icon ${item.color}`}
                    >
                      <Icon size={21} />
                    </div>

                    <div className="analytics-stat-info">
                      <p>{item.title}</p>
                      <h2>{item.value}</h2>
                      <small>{item.subtitle}</small>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* ADHERENCE OVERVIEW */}
            <section className="analytics-adherence-card">
              <div className="analytics-adherence-left">
                <div className="analytics-adherence-icon">
                  <TrendingUp size={22} />
                </div>

                <div>
                  <span className="analytics-section-label">
                    ADHERENCE OVERVIEW
                  </span>

                  <h2>Your medication progress</h2>

                  <p>
                    A summary of doses recorded as taken compared
                    with completed doses.
                  </p>
                </div>
              </div>

              <div className="analytics-gauge">
                <div
                  className="analytics-gauge-circle"
                  style={{
                    background: `conic-gradient(#168f84 ${adherence * 3.6}deg, #e8efee 0deg)`,
                  }}
                >
                  <div className="analytics-gauge-inner">
                    <strong>{adherence}%</strong>
                    <span>Adherence</span>
                  </div>
                </div>
              </div>

              <div className="analytics-adherence-details">
                <div>
                  <span className="analytics-detail-dot taken-dot" />
                  <span>Taken</span>
                  <strong>{summary.taken ?? 0}</strong>
                </div>

                <div>
                  <span className="analytics-detail-dot missed-dot" />
                  <span>Missed</span>
                  <strong>{summary.missed ?? 0}</strong>
                </div>
              </div>
            </section>

            {/* CHART */}
            <section className="analytics-chart-card">
              <div className="analytics-card-header">
                <div>
                  <div className="analytics-heading-icon">
                    <ChartColumnIncreasing size={19} />
                  </div>

                  <div>
                    <h2>Medicine-wise Adherence</h2>
                    <p>
                      Compare taken and missed dose records.
                    </p>
                  </div>
                </div>

                <span className="analytics-chart-tag">
                  <Pill size={13} />
                  By Medicine
                </span>
              </div>

              {chartData.length === 0 ? (
                <div className="analytics-empty">
                  <ChartColumnIncreasing size={35} />
                  <h3>No medicine analytics yet</h3>
                  <p>
                    Medicine comparisons will appear when dose
                    records are available.
                  </p>
                </div>
              ) : (
                <div className="analytics-chart">
                  <ResponsiveContainer width="100%" height={340}>
                    <BarChart
                      data={chartData}
                      margin={{
                        top: 15,
                        right: 15,
                        left: -15,
                        bottom: 55,
                      }}
                      barGap={8}
                    >
                      <CartesianGrid
                        strokeDasharray="3 5"
                        vertical={false}
                        stroke="#edf1ef"
                      />

                      <XAxis
                        dataKey="name"
                        tick={{
                          fill: "#849395",
                          fontSize: 11,
                        }}
                        angle={-25}
                        textAnchor="end"
                        interval={0}
                        axisLine={false}
                        tickLine={false}
                      />

                      <YAxis
                        allowDecimals={false}
                        tick={{
                          fill: "#849395",
                          fontSize: 11,
                        }}
                        axisLine={false}
                        tickLine={false}
                      />

                      <Tooltip
                        cursor={{ fill: "#f5f9f7" }}
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid #e8efec",
                          boxShadow:
                            "0 6px 20px rgba(24,50,56,0.08)",
                          fontSize: "12px",
                        }}
                      />

                      <Bar
                        dataKey="Taken"
                        fill="#168f84"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={32}
                      />

                      <Bar
                        dataKey="Missed"
                        fill="#e57373"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={32}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="analytics-chart-legend">
                <span>
                  <i className="legend-taken" />
                  Taken
                </span>

                <span>
                  <i className="legend-missed" />
                  Missed
                </span>
              </div>
            </section>

            {/* MISSED DOSES */}
            <section className="analytics-missed-card">
              <div className="analytics-card-header">
                <div>
                  <div className="analytics-heading-icon missed-icon">
                    <AlertCircle size={19} />
                  </div>

                  <div>
                    <h2>Missed Dose Summary</h2>
                    <p>
                      Review your recorded missed doses.
                    </p>
                  </div>
                </div>

                <span className="analytics-missed-count">
                  {missed?.total_missed || 0} missed
                </span>
              </div>

              {missed?.missed_doses?.length > 0 ? (
                <div className="analytics-missed-list">
                  {missed.missed_doses.map((dose) => (
                    <div
                      className="missed-dose-item"
                      key={dose.dose_id}
                    >
                      <div className="missed-dose-info">
                        <div className="missed-dose-icon">
                          <Pill size={17} />
                        </div>

                        <div>
                          <strong>Dose #{dose.dose_id}</strong>
                          <small>Missed medication record</small>
                        </div>
                      </div>

                      <span className="missed-dose-date">
                        {dose.scheduled_at
                          ? new Date(
                              dose.scheduled_at
                            ).toLocaleString("en-IN")
                          : "Date unavailable"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="analytics-no-missed">
                  <CheckCircle2 size={28} />
                  <div>
                    <strong>No missed doses recorded</strong>
                    <p>Your missed-dose list is currently empty.</p>
                  </div>
                </div>
              )}
            </section>

          </>
        ) : null}

      </div>
    </div>
  );
}

export default Analytics;
