import { useEffect, useState } from "react";
import api from "../api";

export default function RefillsPage() {
  const [predictions, setPredictions] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get("/refills")
      .then(({ data }) => {
        if (active) setPredictions(data);
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.detail || "Refill estimates could not load.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">STOCK FORECAST</p>
          <h1>Refill predictions</h1>
          <p className="intro">Estimated from current stock, active schedules, and recorded adherence.</p>
        </div>
      </div>
      {error && <p className="error-message">{error}</p>}
      {loading ? (
        <section className="panel"><p className="loading-message">Calculating stock estimates…</p></section>
      ) : <div className="panel">
        {predictions.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr><th>Medicine</th><th>Stock</th><th>Estimated use/day</th><th>Days remaining</th><th>Estimated depletion</th><th>Status</th></tr>
              </thead>
              <tbody>
                {predictions.map((item) => (
                  <tr key={item.medicine_id}>
                    <td><strong>{item.medicine_name}</strong></td>
                    <td>{item.quantity_remaining} {item.stock_unit}</td>
                    <td>{item.estimated_daily_consumption ?? "Not enough data"}</td>
                    <td>{item.estimated_days_remaining ?? "Not estimated"}</td>
                    <td>{item.estimated_depletion_date || "Not estimated"}</td>
                    <td><span className={`status-pill ${item.low_stock ? "status-missed" : "status-taken"}`}>{item.low_stock ? "Low stock" : "Estimate"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !error ? <p className="empty-state">No medicine stock to estimate yet.</p> : null}
      </div>}
      {!loading && <p className="medical-disclaimer">
        {predictions[0]?.disclaimer || "Rule-based refill estimates, not prescriptions or medical advice."}
      </p>}
    </section>
  );
}
