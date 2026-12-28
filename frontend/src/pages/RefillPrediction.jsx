
import { useEffect, useState } from "react";
import {
  RefreshCw,
  Package,
  CalendarDays,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from "lucide-react";

import api from "../services/api";
import "./RefillPrediction.css";

function RefillPrediction() {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadPredictions = async () => {
    try {
      setError("");
      const response = await api.get("/refill/predictions");
      setPredictions(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to load refill predictions."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPredictions();
  }, []);

  const refreshPredictions = async () => {
    try {
      setRefreshing(true);
      setError("");

      const response = await api.post("/refill/refresh-all");
      setPredictions(response.data?.predictions || []);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to refresh refill predictions."
      );
    } finally {
      setRefreshing(false);
    }
  };

  const formatDate = (date) => {
    if (!date) return "Not available";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return "Not available";

    return parsed.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const lowStockCount = predictions.filter(
    (item) =>
      item.status === "Low stock" ||
      (item.current_stock <= 5 && item.current_stock >= 0)
  ).length;

  if (loading) {
    return <div className="refill-loading">Loading refill predictions...</div>;
  }

  return (
    <div className="refill-page">
      <div className="refill-header">
        <div>
          <h1>Refill Prediction</h1>
          <p>
            View estimated stock levels and predicted refill dates.
          </p>
        </div>

        <button
          className="refill-refresh-btn"
          onClick={refreshPredictions}
          disabled={refreshing}
        >
          <RefreshCw size={17} className={refreshing ? "refill-spinning" : ""} />
          {refreshing ? "Refreshing..." : "Refresh Predictions"}
        </button>
      </div>

      {error && <div className="refill-error">{error}</div>}

      <div className="refill-summary">
        <div className="refill-summary-card">
          <Package size={23} />
          <div>
            <span>Total Medicines</span>
            <h2>{predictions.length}</h2>
          </div>
        </div>

        <div className="refill-summary-card">
          <AlertTriangle size={23} />
          <div>
            <span>Low Stock</span>
            <h2>{lowStockCount}</h2>
          </div>
        </div>

        <div className="refill-summary-card">
          <CheckCircle2 size={23} />
          <div>
            <span>Stock Available</span>
            <h2>{predictions.length - lowStockCount}</h2>
          </div>
        </div>
      </div>

      <div className="refill-section">
        <h2>Medicine Stock Predictions</h2>

        {predictions.length === 0 ? (
          <div className="refill-empty">
            <Package size={38} />
            <h3>No medicines found</h3>
            <p>Add medicines and active schedules to see refill estimates.</p>
          </div>
        ) : (
          <div className="refill-grid">
            {predictions.map((item) => {
              const isLow =
                item.status === "Low stock" ||
                (item.current_stock <= 5 && item.current_stock >= 0);

              return (
                <div className="refill-card" key={item.medicine_id}>
                  <div className="refill-card-top">
                    <div className="refill-medicine-icon">
                      <Package size={21} />
                    </div>

                    <span className={isLow ? "refill-badge low" : "refill-badge available"}>
                      {isLow ? "Low Stock" : item.status || "Stock Available"}
                    </span>
                  </div>

                  <h3>{item.medicine_name}</h3>

                  <div className="refill-details">
                    <div>
                      <span>Current Stock</span>
                      <strong>{item.current_stock ?? "N/A"}</strong>
                    </div>

                    <div>
                      <span>Daily Consumption</span>
                      <strong>{item.daily_consumption ?? "N/A"}</strong>
                    </div>

                    <div>
                      <span>Days Remaining</span>
                      <strong>
                        {item.estimated_days_remaining == null
                          ? "N/A"
                          : item.estimated_days_remaining}
                      </strong>
                    </div>
                  </div>

                  <div className="refill-date">
                    <CalendarDays size={18} />
                    <div>
                      <span>Predicted Refill Date</span>
                      <strong>{formatDate(item.predicted_refill_date)}</strong>
                    </div>
                  </div>

                  {item.daily_consumption <= 0 && (
                    <p className="refill-note">
                      <Clock size={15} />
                      {item.status || "No active schedule"}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="refill-disclaimer">
        These are rule-based estimates using recorded stock and schedules.
        They are not medical instructions. Verify all information before
        relying on an estimate.
      </p>
    </div>
  );
}

export default RefillPrediction;
