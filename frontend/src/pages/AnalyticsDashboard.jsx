import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Package,
  Pill,
  RefreshCw,
  TrendingUp,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import DashboardLayout from "../components/DashboardLayout";

import {
  getMedications,
  getMedicationAdherence,
  getMedicationStock,
  getMedicationRefillPrediction,
} from "../services/medicationService";

const getToday = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const formatDate = (value) => {
  if (!value) return "Not available";

  return new Date(`${value}T12:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getMedicineStatus = (medicine) => {
  const today = getToday();

  return (
    medicine.start_date <= today &&
    (!medicine.end_date || medicine.end_date >= today)
  );
};

function AnalyticsDashboard() {
  const navigate = useNavigate();

  const [medications, setMedications] = useState([]);
  const [adherence, setAdherence] = useState(null);
  const [stockRecords, setStockRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async (isRefresh = false) => {
    try {
      setError("");

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const [medicationResponse, adherenceResponse] = await Promise.all([
        getMedications(),
        getMedicationAdherence("monthly"),
      ]);

      const medicineList = Array.isArray(medicationResponse)
        ? medicationResponse
        : [];

      setMedications(medicineList);
      setAdherence(adherenceResponse);

      const activeMedicines = medicineList.filter(getMedicineStatus);

      const stockResults = await Promise.all(
        activeMedicines.map(async (medicine) => {
          try {
            const stock = await getMedicationStock(medicine.id);

            if (
              !stock ||
              stock.stock_quantity === null ||
              stock.stock_quantity === undefined
            ) {
              return {
                medicine,
                stock: null,
                prediction: null,
                stockError: false,
              };
            }

            let prediction = null;

            try {
              prediction = await getMedicationRefillPrediction(medicine.id);
            } catch (predictionError) {
              console.warn(
                `Refill prediction unavailable for ${medicine.medicine_name}:`,
                predictionError
              );
            }

            return {
              medicine,
              stock,
              prediction,
              stockError: false,
            };
          } catch (stockError) {
            console.warn(
              `Stock unavailable for ${medicine.medicine_name}:`,
              stockError
            );

            return {
              medicine,
              stock: null,
              prediction: null,
              stockError: true,
            };
          }
        })
      );

      setStockRecords(stockResults);
    } catch (err) {
      console.error("Analytics dashboard error:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load dashboard analytics. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const activeMedicines = medications.filter(getMedicineStatus);

  const lowStockMedicines = stockRecords.filter(({ stock }) => {
    if (!stock) return false;

    const quantity = Number(stock.stock_quantity);
    const threshold = stock.low_stock_threshold;

    return (
      quantity <= 0 ||
      (threshold !== null &&
        threshold !== undefined &&
        quantity <= Number(threshold))
    );
  });

  const outOfStockCount = stockRecords.filter(
    ({ stock }) => stock && Number(stock.stock_quantity) <= 0
  ).length;

  const chartData = adherence
    ? [
        { name: "Taken", doses: Number(adherence.taken_doses || 0) },
        { name: "Missed", doses: Number(adherence.missed_doses || 0) },
        { name: "Pending", doses: Number(adherence.pending_doses || 0) },
      ]
    : [];

  const predictionLabel = (prediction) => {
    if (!prediction) return "Prediction unavailable";

    switch (prediction.prediction_status) {
      case "prediction_available":
        return `${prediction.estimated_days_remaining} days remaining`;

      case "out_of_stock":
        return "Refill required immediately";

      case "insufficient_data":
        return "Not enough consumption data";

      default:
        return prediction.message || "Prediction unavailable";
    }
  };

  if (loading) {
    return (
      <DashboardLayout
        title="Analytics Dashboard"
        subtitle="Your medication and health overview"
      >
        <div className="analytics-loading">
          <RefreshCw size={22} className="analytics-spin" />
          <p>Loading your analytics...</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="Analytics Dashboard"
      subtitle="Your medication, adherence and refill overview"
    >
      <div className="analytics-dashboard">
        {error && (
          <div className="analytics-error">
            <AlertTriangle size={18} />
            <span>{error}</span>
            <button onClick={() => fetchDashboard(true)}>Retry</button>
          </div>
        )}

        <div className="analytics-toolbar">
          <div>
            <h2>Health Overview</h2>
            <p>Summary of your current medication activity</p>
          </div>

          <button
            className="analytics-refresh-button"
            onClick={() => fetchDashboard(true)}
            disabled={refreshing}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "analytics-spin" : ""}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* Summary cards */}
        <div className="analytics-summary-grid">
          <div className="analytics-summary-card">
            <div className="analytics-summary-icon blue">
              <Pill size={21} />
            </div>
            <div>
              <span>Active Medicines</span>
              <strong>{activeMedicines.length}</strong>
              <small>{medications.length} total medicines</small>
            </div>
          </div>

          <div className="analytics-summary-card">
            <div className="analytics-summary-icon green">
              <TrendingUp size={21} />
            </div>
            <div>
              <span>Monthly Adherence</span>
              <strong>
                {adherence
                  ? `${Number(adherence.adherence_percentage || 0).toFixed(1)}%`
                  : "—"}
              </strong>
              <small>Current monthly period</small>
            </div>
          </div>

          <div className="analytics-summary-card">
            <div className="analytics-summary-icon orange">
              <AlertTriangle size={21} />
            </div>
            <div>
              <span>Low Stock Medicines</span>
              <strong>{lowStockMedicines.length}</strong>
              <small>{outOfStockCount} out of stock</small>
            </div>
          </div>

          <div className="analytics-summary-card">
            <div className="analytics-summary-icon purple">
              <CalendarDays size={21} />
            </div>
            <div>
              <span>Missed Doses</span>
              <strong>{adherence?.missed_doses ?? "—"}</strong>
              <small>This monthly period</small>
            </div>
          </div>
        </div>

        {/* Adherence chart */}
        <div className="analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h3>Monthly Dose Summary</h3>
              <p>Taken, missed and pending doses</p>
            </div>
            <Activity size={21} />
          </div>

          {adherence && Number(adherence.total_doses) > 0 ? (
            <>
              <div className="analytics-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 15, right: 15, left: -15, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar
                      dataKey="doses"
                      fill="#315f9f"
                      radius={[7, 7, 0, 0]}
                      barSize={48}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="analytics-period-note">
                <span>
                  {formatDate(adherence.start_date)} –{" "}
                  {formatDate(adherence.end_date)}
                </span>
                <span>
                  {adherence.completed_doses ?? 0} completed doses
                </span>
              </div>
            </>
          ) : (
            <div className="analytics-empty">
              <Activity size={28} />
              <p>No dose analytics available for this period.</p>
            </div>
          )}

          <button
            className="analytics-text-link"
            onClick={() => navigate("/patient/adherence")}
          >
            View detailed adherence analytics →
          </button>
        </div>

        {/* Stock overview */}
        <div className="analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h3>Medication Stock Overview</h3>
              <p>Current stock levels for active medicines</p>
            </div>
            <Package size={21} />
          </div>

          {stockRecords.length === 0 ? (
            <div className="analytics-empty">
              <Package size={28} />
              <p>No active medicines to display.</p>
            </div>
          ) : (
            <div className="analytics-stock-list">
              {stockRecords.map(({ medicine, stock, stockError }) => {
                const quantity = stock
                  ? Number(stock.stock_quantity)
                  : null;

                const threshold = stock?.low_stock_threshold;

                const isLow =
                  stock &&
                  (quantity <= 0 ||
                    (threshold !== null &&
                      threshold !== undefined &&
                      quantity <= Number(threshold)));

                return (
                  <div className="analytics-stock-row" key={medicine.id}>
                    <div className="analytics-stock-medicine">
                      <div className="analytics-stock-icon">
                        <Pill size={18} />
                      </div>
                      <div>
                        <strong>{medicine.medicine_name}</strong>
                        <small>{medicine.dosage}</small>
                      </div>
                    </div>

                    <div className="analytics-stock-value">
                      {stockError ? (
                        <span className="analytics-status neutral">
                          Unavailable
                        </span>
                      ) : !stock ? (
                        <span className="analytics-status neutral">
                          Not configured
                        </span>
                      ) : (
                        <>
                          <strong>
                            {quantity} {stock.stock_unit}
                          </strong>
                          <span
                            className={`analytics-status ${
                              isLow ? "warning" : "healthy"
                            }`}
                          >
                            {quantity <= 0
                              ? "Out of stock"
                              : isLow
                              ? "Low stock"
                              : "Healthy"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Refill predictions */}
        <div className="analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h3>Refill Predictions</h3>
              <p>Estimated medicine depletion based on recorded consumption</p>
            </div>
            <Clock3 size={21} />
          </div>

          {stockRecords.length === 0 ? (
            <div className="analytics-empty">
              <Clock3 size={28} />
              <p>No refill predictions available.</p>
            </div>
          ) : (
            <div className="analytics-refill-list">
              {stockRecords.map(({ medicine, stock, prediction }) => (
                <div className="analytics-refill-row" key={medicine.id}>
                  <div>
                    <strong>{medicine.medicine_name}</strong>

                    {!stock ? (
                      <p>Configure stock to enable refill prediction.</p>
                    ) : (
                      <>
                        <p>{predictionLabel(prediction)}</p>

                        {prediction?.prediction_status ===
                          "prediction_available" && (
                          <small>
                            Expected depletion:{" "}
                            {formatDate(prediction.predicted_depletion_date)}
                            {" · "}
                            Refill by:{" "}
                            {formatDate(prediction.recommended_refill_date)}
                          </small>
                        )}

                        {prediction?.message &&
                          prediction.prediction_status !==
                            "prediction_available" && (
                            <small>{prediction.message}</small>
                          )}
                      </>
                    )}
                  </div>

                  <span
                    className={`analytics-status ${
                      !stock
                        ? "neutral"
                        : prediction?.prediction_status ===
                          "prediction_available"
                        ? "healthy"
                        : prediction?.prediction_status === "out_of_stock"
                        ? "warning"
                        : "neutral"
                    }`}
                  >
                    {!stock
                      ? "Not configured"
                      : prediction?.prediction_status ===
                        "prediction_available"
                      ? "Available"
                      : prediction?.prediction_status === "out_of_stock"
                      ? "Urgent"
                      : "Insufficient data"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick links */}
        <div className="analytics-quick-links">
          <button onClick={() => navigate("/patient/medications")}>
            <Pill size={17} />
            Manage Medicines
          </button>

          <button onClick={() => navigate("/patient/history")}>
            <CheckCircle2 size={17} />
            View Medication History
          </button>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default AnalyticsDashboard;