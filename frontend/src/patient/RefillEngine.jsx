import ModuleHeader from "../components/ModuleHeader";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Package,
  RefreshCw,
  AlertTriangle,
  CalendarClock,
  TrendingDown,
  PlusCircle,
  SlidersHorizontal,
  History,
} from "lucide-react";

import api from "../api/client";

function getList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function MetricCard({ icon: Icon, label, value, description }) {
  return (
    <div className="refill-metric-card">
      <div className="refill-metric-icon">
        <Icon size={21} />
      </div>
      <p>{label}</p>
      <h2>{value}</h2>
      <span>{description}</span>
    </div>
  );
}

export default function RefillEngine() {
  const [predictions, setPredictions] = useState([]);
  const [transactions, setTransactions] = useState([]);

  const [selectedMedicineId, setSelectedMedicineId] = useState("");

  const [refillQuantity, setRefillQuantity] = useState("");
  const [refillNotes, setRefillNotes] = useState("");

  const [adjustmentStock, setAdjustmentStock] = useState("");
  const [adjustmentNotes, setAdjustmentNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingRefill, setSavingRefill] = useState(false);
  const [savingAdjustment, setSavingAdjustment] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const [predictionResponse, transactionResponse] =
        await Promise.all([
          api.get("/refills/predictions/"),
          api.get("/stock/transactions/"),
        ]);

      const predictionList = getList(predictionResponse.data);
      const transactionList = getList(transactionResponse.data);

      setPredictions(predictionList);
      setTransactions(transactionList);

      setSelectedMedicineId((current) => {
        const stillExists = predictionList.some(
          (item) => String(item.medicine_id) === String(current)
        );

        return stillExists
          ? current
          : predictionList.length
            ? String(predictionList[0].medicine_id)
            : "";
      });

      return predictionList;
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load refill and stock information. Please try again."
      );
      return [];
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedMedicine = useMemo(
    () =>
      predictions.find(
        (item) =>
          String(item.medicine_id) === String(selectedMedicineId)
      ) || null,
    [predictions, selectedMedicineId]
  );

  useEffect(() => {
    if (selectedMedicine) {
      setAdjustmentStock(String(selectedMedicine.remaining_stock ?? 0));
    } else {
      setAdjustmentStock("");
    }
  }, [selectedMedicine]);

  const lowStockCount = predictions.filter(
    (item) => item.low_stock
  ).length;

  const predictionCount = predictions.filter(
    (item) => item.prediction_available
  ).length;

  const totalStock = predictions.reduce(
    (total, item) => total + (Number(item.remaining_stock) || 0),
    0
  );

  async function handleRefill(event) {
    event.preventDefault();

    if (!selectedMedicineId) {
      setError("Please select a medicine.");
      return;
    }

    const quantity = Number(refillQuantity);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      setError("Enter a valid refill quantity greater than zero.");
      return;
    }

    setSavingRefill(true);
    setError("");
    setSuccess("");

    try {
      await api.post("/refills/record/", {
        medicine_id: Number(selectedMedicineId),
        quantity,
        notes: refillNotes.trim(),
      });

      setSuccess("Medicine refill recorded successfully.");
      setRefillQuantity("");
      setRefillNotes("");

      await loadData(true);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to record the medicine refill."
      );
    } finally {
      setSavingRefill(false);
    }
  }

  async function handleAdjustment(event) {
    event.preventDefault();

    if (!selectedMedicineId) {
      setError("Please select a medicine.");
      return;
    }

    const newStock = Number(adjustmentStock);

    if (!Number.isInteger(newStock) || newStock < 0) {
      setError("Enter a valid stock quantity. It cannot be negative.");
      return;
    }

    setSavingAdjustment(true);
    setError("");
    setSuccess("");

    try {
      await api.post("/stock/adjust/", {
        medicine_id: Number(selectedMedicineId),
        new_stock: newStock,
        notes: adjustmentNotes.trim(),
      });

      setSuccess("Medicine stock adjusted successfully.");
      setAdjustmentNotes("");

      await loadData(true);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to adjust medicine stock."
      );
    } finally {
      setSavingAdjustment(false);
    }
  }

  if (loading) {
    return (
      <section className="dashboard-content">
        <div className="loading-state">
          Loading Refill Engine...
        </div>
      </section>
    );
  }

  return (
    <section className="dashboard-content refill-engine-page">
      <ModuleHeader
  badge="MEDICATION STOCK MANAGEMENT"
  title="Refill Engine"
  description="Monitor medicine inventory, predict refill dates, record purchases and manage your available stock."
  icon={Package}
  actions={
    <button
      type="button"
      className="refresh-button"
      onClick={() => loadData(true)}
      disabled={refreshing}
    >
      <RefreshCw
        size={16}
        className={refreshing ? "refill-spin" : ""}
      />
      {refreshing ? "Refreshing..." : "Refresh"}
    </button>
  }
/>

      {error && (
        <div className="refill-message refill-error" role="alert">
          <AlertTriangle size={17} />
          {error}
        </div>
      )}

      {success && (
        <div className="refill-message refill-success" role="status">
          {success}
        </div>
      )}

      <div className="refill-metrics-grid">
        <MetricCard
          icon={Package}
          label="Active Medicines"
          value={predictions.length}
          description="Medicines being monitored"
        />

        <MetricCard
          icon={TrendingDown}
          label="Total Available Stock"
          value={totalStock}
          description="Combined units remaining"
        />

        <MetricCard
          icon={AlertTriangle}
          label="Low Stock Medicines"
          value={lowStockCount}
          description="At or below the stock threshold"
        />

        <MetricCard
          icon={CalendarClock}
          label="Available Predictions"
          value={predictionCount}
          description="Medicines with depletion estimates"
        />
      </div>

      <section className="dashboard-panel refill-predictions-panel">
        <div className="refill-section-heading">
          <div>
            <span className="eyebrow">INVENTORY OVERVIEW</span>
            <h2>Medicine Stock & Refill Predictions</h2>
            <p>
              Estimated refill dates are based on recorded consumption
              or prescribed daily usage.
            </p>
          </div>
        </div>

        {predictions.length === 0 ? (
          <div className="refill-empty-state">
            <Package size={30} />
            <h3>No medicines available</h3>
            <p>Add a medicine to start monitoring its stock.</p>
          </div>
        ) : (
          <div className="refill-table-wrapper">
            <table className="refill-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Available Stock</th>
                  <th>Daily Consumption</th>
                  <th>Days Remaining</th>
                  <th>Estimated Depletion</th>
                  <th>Recommended Refill</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {predictions.map((medicine) => (
                  <tr key={medicine.medicine_id}>
                    <td>
                      <strong>{medicine.medicine_name}</strong>
                      <small>
                        {medicine.strength || "Strength not specified"}
                      </small>
                    </td>

                    <td>{medicine.remaining_stock ?? 0}</td>

                    <td>
                      {Number(
                        medicine.average_daily_consumption || 0
                      ).toFixed(2)}
                    </td>

                    <td>
                      {medicine.prediction_available
                        ? medicine.days_remaining
                        : "—"}
                    </td>

                    <td>
                      {formatDate(medicine.estimated_depletion_date)}
                    </td>

                    <td>
                      {formatDate(medicine.recommended_refill_date)}
                    </td>

                    <td>
                      {medicine.low_stock ? (
                        <span className="refill-status refill-status-low">
                          Low stock
                        </span>
                      ) : (
                        <span className="refill-status refill-status-ok">
                          Healthy
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="refill-management-grid">
        <section className="dashboard-panel refill-form-panel">
          <div className="refill-section-heading">
            <div className="refill-form-icon">
              <PlusCircle size={20} />
            </div>
            <div>
              <h2>Record Medicine Refill</h2>
              <p>Add newly purchased medicine to your stock.</p>
            </div>
          </div>

          <form onSubmit={handleRefill} className="refill-form">
            <label htmlFor="refill-medicine">Select Medicine</label>
            <select
              id="refill-medicine"
              value={selectedMedicineId}
              onChange={(event) =>
                setSelectedMedicineId(event.target.value)
              }
              required
            >
              <option value="">Choose a medicine</option>
              {predictions.map((medicine) => (
                <option
                  key={medicine.medicine_id}
                  value={medicine.medicine_id}
                >
                  {medicine.medicine_name}
                </option>
              ))}
            </select>

            <label htmlFor="refill-quantity">Refill Quantity</label>
            <input
              id="refill-quantity"
              type="number"
              min="1"
              step="1"
              value={refillQuantity}
              onChange={(event) => setRefillQuantity(event.target.value)}
              placeholder="Enter quantity to add"
              required
            />

            <label htmlFor="refill-notes">Notes (optional)</label>
            <textarea
              id="refill-notes"
              rows="3"
              value={refillNotes}
              onChange={(event) => setRefillNotes(event.target.value)}
              placeholder="Example: Purchased from pharmacy"
            />

            <button
              type="submit"
              className="refill-primary-button"
              disabled={savingRefill || !predictions.length}
            >
              {savingRefill ? "Recording..." : "Record Refill"}
            </button>
          </form>
        </section>

        <section className="dashboard-panel refill-form-panel">
          <div className="refill-section-heading">
            <div className="refill-form-icon">
              <SlidersHorizontal size={20} />
            </div>
            <div>
              <h2>Manual Stock Adjustment</h2>
              <p>
                Correct the current stock after a physical stock check.
              </p>
            </div>
          </div>

          <form onSubmit={handleAdjustment} className="refill-form">
            <label htmlFor="adjustment-medicine">Select Medicine</label>
            <select
              id="adjustment-medicine"
              value={selectedMedicineId}
              onChange={(event) =>
                setSelectedMedicineId(event.target.value)
              }
              required
            >
              <option value="">Choose a medicine</option>
              {predictions.map((medicine) => (
                <option
                  key={medicine.medicine_id}
                  value={medicine.medicine_id}
                >
                  {medicine.medicine_name}
                </option>
              ))}
            </select>

            <label htmlFor="current-stock">Current Recorded Stock</label>
            <input
              id="current-stock"
              type="number"
              value={selectedMedicine?.remaining_stock ?? ""}
              readOnly
            />

            <label htmlFor="adjustment-stock">Correct Stock Quantity</label>
            <input
              id="adjustment-stock"
              type="number"
              min="0"
              step="1"
              value={adjustmentStock}
              onChange={(event) =>
                setAdjustmentStock(event.target.value)
              }
              placeholder="Enter verified stock quantity"
              required
            />

            <label htmlFor="adjustment-notes">Reason for Adjustment</label>
            <textarea
              id="adjustment-notes"
              rows="3"
              value={adjustmentNotes}
              onChange={(event) =>
                setAdjustmentNotes(event.target.value)
              }
              placeholder="Explain why the stock is being corrected"
            />

            <button
              type="submit"
              className="refill-secondary-button"
              disabled={savingAdjustment || !predictions.length}
            >
              {savingAdjustment ? "Updating..." : "Update Stock"}
            </button>
          </form>
        </section>
      </div>

      <section className="dashboard-panel refill-history-panel">
        <div className="refill-section-heading">
          <div className="refill-form-icon">
            <History size={20} />
          </div>
          <div>
            <h2>Stock Transaction History</h2>
            <p>
              Track initial stock, consumption, refills and adjustments.
            </p>
          </div>
        </div>

        {transactions.length === 0 ? (
          <div className="refill-empty-state">
            <History size={28} />
            <p>No stock transactions recorded yet.</p>
          </div>
        ) : (
          <div className="refill-table-wrapper">
            <table className="refill-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Medicine</th>
                  <th>Transaction</th>
                  <th>Quantity</th>
                  <th>Stock Before</th>
                  <th>Stock After</th>
                  <th>Notes</th>
                </tr>
              </thead>

              <tbody>
                {transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td>{formatDate(transaction.created_at)}</td>
                    <td>{transaction.medicine_name || "Medicine"}</td>
                    <td>
                      <span
                        className={`refill-transaction-type type-${transaction.transaction_type}`}
                      >
                        {transaction.transaction_type}
                      </span>
                    </td>
                    <td>{transaction.quantity}</td>
                    <td>{transaction.stock_before}</td>
                    <td>{transaction.stock_after}</td>
                    <td>{transaction.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
