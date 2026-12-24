
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  CircleAlert,
  Clock3,
  RefreshCw,
  Target,
  ClipboardList,
} from "lucide-react";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";

import DashboardLayout from "../components/DashboardLayout";
import {
  getMedicationAdherence,
  getDoses,
} from "../services/medicationService";

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatDate = (dateString) => {
  return new Date(`${dateString}T12:00:00`).toLocaleDateString(
    "en-IN",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    }
  );
};

const periodOptions = [
  { label: "Daily", value: "daily" },
  { label: "Weekly", value: "weekly" },
  { label: "Monthly", value: "monthly" },
];

function MedicationAdherence() {
  const [selectedDate, setSelectedDate] = useState(getLocalDate());
  const [period, setPeriod] = useState("monthly");
  const [analytics, setAnalytics] = useState(null);
  const [previousAnalytics, setPreviousAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [weeklyDoses, setWeeklyDoses] = useState([]);
  const [weeklyLoading, setWeeklyLoading] = useState(true);
  const [medicineBreakdown, setMedicineBreakdown] = useState([]);
  const [medicineLoading, setMedicineLoading] = useState(true);


    const getPreviousPeriodDate = () => {
    const date = new Date(`${selectedDate}T12:00:00`);

    if (period === "daily") {
      date.setDate(date.getDate() - 1);
    } else if (period === "weekly") {
      date.setDate(date.getDate() - 7);
    } else {
      date.setDate(1);
      date.setMonth(date.getMonth() - 1);
    }

    return getLocalDate(date);
  };
    const fetchAnalytics = useCallback(async (showRefresh = false) => {
    try {
      setError("");

      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const previousDate = getPreviousPeriodDate();

      const [currentResponse, previousResponse] = await Promise.all([
        getMedicationAdherence(period, selectedDate),
        getMedicationAdherence(period, previousDate),
      ]);

      setAnalytics(currentResponse);
      setPreviousAnalytics(previousResponse);
    } catch (err) {
      console.error("Adherence analytics error:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load adherence analytics. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period, selectedDate]);

  const fetchWeeklyDoses = useCallback(async () => {
    try {
      setWeeklyLoading(true);

      const response = await getDoses(selectedDate, "weekly");

      const startDate = new Date(`${selectedDate}T12:00:00`);
      const mondayOffset = (startDate.getDay() + 6) % 7;

      startDate.setDate(startDate.getDate() - mondayOffset);

      const weekData = Array.from({ length: 7 }, (_, index) => {
        const day = new Date(startDate);
        day.setDate(startDate.getDate() + index);

        return {
          date: getLocalDate(day),
          day: day.toLocaleDateString("en-IN", {
            weekday: "short",
          }),
          taken: 0,
          missed: 0,
        };
      });

      const dateMap = new Map(
        weekData.map((item) => [item.date, item])
      );

      response.forEach((dose) => {
        const doseDate = dose.scheduled_datetime.slice(0, 10);
        const dayData = dateMap.get(doseDate);

        if (!dayData) return;

        const status = dose.status.toLowerCase();

        if (status === "taken") {
          dayData.taken += 1;
        } else if (status === "missed") {
          dayData.missed += 1;
        }
      });

      setWeeklyDoses(weekData);
    } catch (err) {
      console.error("Weekly adherence error:", err);
      setWeeklyDoses([]);
    } finally {
      setWeeklyLoading(false);
    }
  }, [selectedDate]);

    const fetchMedicineBreakdown = useCallback(async () => {
    try {
      setMedicineLoading(true);

      const response = await getDoses(selectedDate, period);

      const medicineMap = {};

      response.forEach((dose) => {
        const name = dose.medicine_name || "Unknown Medicine";

        if (!medicineMap[name]) {
          medicineMap[name] = {
            medicine_name: name,
            taken: 0,
            missed: 0,
          };
        }

        const status = dose.status.toLowerCase();

        if (status === "taken") {
          medicineMap[name].taken += 1;
        } else if (status === "missed") {
          medicineMap[name].missed += 1;
        }
      });

      const breakdown = Object.values(medicineMap)
        .filter((medicine) => medicine.taken + medicine.missed > 0)
        .map((medicine) => {
          const completed = medicine.taken + medicine.missed;

          return {
            ...medicine,
            completed,
            adherence: Number(
              ((medicine.taken / completed) * 100).toFixed(2)
            ),
          };
        })
        .sort((a, b) => b.adherence - a.adherence);

      setMedicineBreakdown(breakdown);
    } catch (err) {
      console.error("Medicine-wise adherence error:", err);
      setMedicineBreakdown([]);
    } finally {
      setMedicineLoading(false);
    }
  }, [selectedDate, period]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    fetchWeeklyDoses();
  }, [fetchWeeklyDoses]);

  useEffect(() => {
    fetchMedicineBreakdown();
  }, [fetchMedicineBreakdown]);

  const changeDate = (direction) => {
    const date = new Date(`${selectedDate}T12:00:00`);

    if (period === "daily") {
      date.setDate(date.getDate() + direction);
    } else if (period === "weekly") {
      date.setDate(date.getDate() + direction * 7);
    } else {
      date.setMonth(date.getMonth() + direction);
    }

    setSelectedDate(getLocalDate(date));
  };

  const getPeriodLabel = () => {
    const date = new Date(`${selectedDate}T12:00:00`);

    if (period === "daily") {
      return date.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    }

    if (period === "weekly") {
      const start = new Date(date);
      const daysSinceMonday = (date.getDay() + 6) % 7;

      start.setDate(date.getDate() - daysSinceMonday);

      const end = new Date(start);
      end.setDate(start.getDate() + 6);

      return `${formatDate(getLocalDate(start))} – ${formatDate(
        getLocalDate(end)
      )}`;
    }

    return date.toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });
  };

  const stats = [
    {
      label: "Total Doses",
      value: analytics?.total_doses ?? 0,
      icon: ClipboardList,
      color: "blue",
    },
    {
      label: "Taken",
      value: analytics?.taken_doses ?? 0,
      icon: CheckCircle2,
      color: "green",
    },
    {
      label: "Missed",
      value: analytics?.missed_doses ?? 0,
      icon: CircleAlert,
      color: "red",
    },
    {
      label: "Pending",
      value: analytics?.pending_doses ?? 0,
      icon: Clock3,
      color: "orange",
    },
  ];

  const adherence = analytics?.adherence_percentage ?? 0;

  const hasCompletedDoses =
    (analytics?.completed_doses ?? 0) > 0;

  const adherenceChartData = hasCompletedDoses
    ? [
        {
          name: "Taken",
          value: analytics.taken_doses,
          color: "#0d9488",
        },
        {
          name: "Missed",
          value: analytics.missed_doses,
          color: "#ef6464",
        },
      ]
    : [
        {
          name: "No completed doses",
          value: 1,
          color: "#e2e8f0",
        },
      ];

        const currentAdherence = analytics?.adherence_percentage ?? 0;
  const previousAdherence =
    previousAnalytics?.adherence_percentage ?? 0;

  const adherenceDifference = Number(
    (currentAdherence - previousAdherence).toFixed(2)
  );

  const comparisonLabel =
    adherenceDifference > 0
      ? "Improved"
      : adherenceDifference < 0
      ? "Declined"
      : "No Change";

  return (
    <DashboardLayout>
      <div className="adherence-page">
        {/* Page Heading */}
        <div className="adherence-heading">
          <div>
            <span className="adherence-eyebrow">
              MEDICATION INSIGHTS
            </span>

            <h1>Adherence Analytics</h1>

            <p>
              Monitor your medication routine and track your
              adherence performance.
            </p>
          </div>

          <button
            className="adherence-refresh-button"
            onClick={() => fetchAnalytics(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "adherence-spinning" : ""}
            />
            Refresh
          </button>
        </div>

        {/* Period Filter */}
        <section className="adherence-filter-card">
          <div className="adherence-filter-top">
            <div className="adherence-filter-title">
              <CalendarDays size={21} />

              <div>
                <h2>Analytics Period</h2>
                <p>Select a period to view your adherence.</p>
              </div>
            </div>

            <div className="adherence-period-options">
              {periodOptions.map((option) => (
                <button
                  key={option.value}
                  className={
                    period === option.value
                      ? "adherence-period-button active"
                      : "adherence-period-button"
                  }
                  onClick={() => setPeriod(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date Navigation */}
          <div className="adherence-date-navigation">
            <button
              className="adherence-nav-button"
              onClick={() => changeDate(-1)}
              aria-label="Previous period"
            >
              <ChevronLeft size={19} />
            </button>

            <div className="adherence-selected-period">
              <strong>{getPeriodLabel()}</strong>
              <span>Selected reporting period</span>
            </div>

            <button
              className="adherence-nav-button"
              onClick={() => changeDate(1)}
              aria-label="Next period"
            >
              <ChevronRight size={19} />
            </button>

            <input
              type="date"
              className="adherence-date-input"
              value={selectedDate}
              onChange={(event) =>
                setSelectedDate(event.target.value)
              }
            />

            <button
              className="adherence-today-button"
              onClick={() => setSelectedDate(getLocalDate())}
            >
              Today
            </button>
          </div>
        </section>

        {/* Loading State */}
        {loading ? (
          <div className="adherence-state-card">
            <RefreshCw
              size={25}
              className="adherence-spinning"
            />
            <p>Loading adherence analytics...</p>
          </div>
        ) : error ? (
          /* Error State */
          <div className="adherence-state-card adherence-error">
            <CircleAlert size={25} />
            <p>{error}</p>

            <button onClick={() => fetchAnalytics(true)}>
              Try Again
            </button>
          </div>
        ) : analytics ? (
          <>
            {/* Overall Adherence */}
            <section className="adherence-overview-card">
              <div className="adherence-overview-top">
                <div className="adherence-overview-icon">
                  <Target size={23} />
                </div>

                <div>
                  <span>OVERALL ADHERENCE</span>
                  <h2>Your medication performance</h2>
                </div>
              </div>

              <div className="adherence-overview-layout">
                {/* Left: Percentage and Progress */}
                <div className="adherence-overview-details">
                  <div className="adherence-percentage">
                    {adherence.toFixed(2)}%
                  </div>

                  <p className="adherence-chart-description">
                    Percentage of completed doses that were taken
                    successfully.
                  </p>

                  <div className="adherence-progress-track">
                    <div
                      className="adherence-progress-fill"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(0, adherence)
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="adherence-overview-footer">
                    <span>
                      {analytics.taken_doses} taken out of{" "}
                      {analytics.completed_doses} completed doses
                    </span>

                    <span>
                      {analytics.completed_doses} completed
                    </span>
                  </div>

                  <p className="adherence-message">
                    {analytics.message}
                  </p>
                </div>

                {/* Right: Donut Chart */}
                <div className="adherence-chart-section">
                  <h3>Dose Distribution</h3>

                  <div className="adherence-donut-wrapper">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={adherenceChartData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={68}
                          outerRadius={91}
                          paddingAngle={
                            hasCompletedDoses ? 4 : 0
                          }
                          stroke="none"
                          startAngle={90}
                          endAngle={-270}
                        >
                          {adherenceChartData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={entry.color}
                            />
                          ))}
                        </Pie>

                        <Tooltip
                          formatter={(value, name) => [
                            value,
                            name,
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>

                    <div className="adherence-donut-center">
                      <strong>
                        {adherence.toFixed(1)}%
                      </strong>
                      <span>Adherence</span>
                    </div>
                  </div>

                  <div className="adherence-chart-legend">
                    <div>
                      <span className="adherence-legend-dot taken" />
                      <span>Taken</span>
                      <strong>
                        {analytics.taken_doses}
                      </strong>
                    </div>

                    <div>
                      <span className="adherence-legend-dot missed" />
                      <span>Missed</span>
                      <strong>
                        {analytics.missed_doses}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Statistics Cards */}
            <section className="adherence-stat-grid">
              {stats.map((stat) => {
                const Icon = stat.icon;

                return (
                  <div
                    className="adherence-stat-card"
                    key={stat.label}
                  >
                    <div
                      className={`adherence-stat-icon ${stat.color}`}
                    >
                      <Icon size={21} />
                    </div>

                    <div>
                      <span>{stat.label}</span>
                      <strong>{stat.value}</strong>
                    </div>
                  </div>
                );
              })}
            </section>

                        {/* Weekly Adherence Trend */}
            <section className="adherence-trend-card">
              <div className="adherence-trend-heading">
                <div>
                  <h2>Weekly Adherence Trend</h2>
                  <p>
                    Daily comparison of taken and missed medication doses.
                  </p>
                </div>

                <Activity size={22} />
              </div>

              {weeklyLoading ? (
                <div className="adherence-trend-empty">
                  <RefreshCw
                    size={22}
                    className="adherence-spinning"
                  />
                  <p>Loading weekly trend...</p>
                </div>
              ) : (
                <div className="adherence-trend-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={weeklyDoses}
                      margin={{
                        top: 15,
                        right: 15,
                        left: 0,
                        bottom: 5,
                      }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />

                      <XAxis
                        dataKey="day"
                        tick={{ fill: "#64748b", fontSize: 12 }}
                      />

                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: "#64748b", fontSize: 12 }}
                      />

                      <Tooltip />

                      <Legend />

                      <Bar
                        dataKey="taken"
                        name="Taken"
                        fill="#0d9488"
                        radius={[5, 5, 0, 0]}
                      />

                      <Bar
                        dataKey="missed"
                        name="Missed"
                        fill="#ef6464"
                        radius={[5, 5, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

                  {/* Medicine-wise Adherence Breakdown */}
      <section className="adherence-medicine-card">
        <div className="adherence-trend-heading">
          <div>
            <h3>Medicine-wise Adherence</h3>
            <p>Track adherence separately for each medicine.</p>
          </div>
        </div>

        {medicineLoading ? (
          <div className="adherence-trend-empty">
            Loading medicine breakdown...
          </div>
        ) : medicineBreakdown.length === 0 ? (
          <div className="adherence-trend-empty">
            No completed doses found for this period.
          </div>
        ) : (
          <div className="adherence-medicine-list">
            {medicineBreakdown.map((medicine) => (
              <div
                className="adherence-medicine-item"
                key={medicine.medicine_name}
              >
                <div className="adherence-medicine-info">
                  <strong>{medicine.medicine_name}</strong>
                  <span>
                    {medicine.taken} taken · {medicine.missed} missed
                  </span>
                </div>

                <div className="adherence-medicine-progress">
                  <div className="adherence-medicine-progress-track">
                    <div
                      className="adherence-medicine-progress-fill"
                      style={{ width: `${medicine.adherence}%` }}
                    />
                  </div>
                  <strong>{medicine.adherence}%</strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

                  {/* Previous Period Comparison */}
            <section className="adherence-comparison-card">
              <div className="adherence-comparison-heading">
                <div>
                  <h2>Previous Period Comparison</h2>
                  <p>Compare your adherence with the previous period.</p>
                </div>
                <Activity size={22} />
              </div>

              <div className="adherence-comparison-content">
                <div className="adherence-comparison-item">
                  <span>Current Period</span>
                  <strong>{currentAdherence.toFixed(2)}%</strong>
                </div>

                <div className="adherence-comparison-item">
                  <span>Previous Period</span>
                  <strong>{previousAdherence.toFixed(2)}%</strong>
                </div>

                <div
                  className={`adherence-comparison-result ${
                    adherenceDifference > 0
                      ? "improved"
                      : adherenceDifference < 0
                      ? "declined"
                      : "unchanged"
                  }`}
                >
                  <strong>
                    {adherenceDifference > 0 ? "+" : ""}
                    {adherenceDifference.toFixed(2)} percentage points
                  </strong>
                  <span>{comparisonLabel} compared with previous period</span>
                </div>
              </div>
            </section>

            {/* Adherence Summary */}
            <section className="adherence-summary-card">
              <div className="adherence-summary-heading">
                <Activity size={20} />
                <h2>Adherence Summary</h2>
              </div>

              <div className="adherence-summary-row">
                <span>Completed doses</span>
                <strong>{analytics.completed_doses}</strong>
              </div>

              <div className="adherence-summary-row">
                <span>Total scheduled doses</span>
                <strong>{analytics.total_doses}</strong>
              </div>

              <div className="adherence-summary-row">
                <span>Reporting period</span>
                <strong>
                  {formatDate(analytics.start_date)} –{" "}
                  {formatDate(analytics.end_date)}
                </strong>
              </div>

              <div className="adherence-summary-row">
                <span>Pending doses</span>
                <strong>{analytics.pending_doses}</strong>
              </div>

              <p className="adherence-note">
                Adherence percentage is calculated from taken and
                missed doses. Pending doses are not included in
                the percentage.
              </p>
            </section>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}

export default MedicationAdherence;
