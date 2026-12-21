import ModuleHeader from "../components/ModuleHeader";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileText,
  Pill,
  CheckCircle,
  Clock,
  XCircle,
  TrendingUp,
  RefreshCw,
  Download,
  Printer,
  AlertCircle,
} from "lucide-react";
import api from "../api/client";

function extractList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.doses)) return data.doses;
  if (Array.isArray(data?.medicines)) return data.medicines;
  return [];
}

function getMedicineName(dose) {
  return (
    dose?.medicine_name ||
    dose?.schedule?.medicine_name ||
    dose?.schedule?.medicine?.name ||
    dose?.medicine?.name ||
    dose?.schedule?.medicine ||
    "Medicine"
  );
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString();
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export default function Reports() {
  const [medicines, setMedicines] = useState([]);
  const [doses, setDoses] = useState([]);
  const [adherence, setAdherence] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      // api/client.js automatically attaches pillsync_access.
      const [medicineResponse, doseResponse, adherenceResponse] =
        await Promise.all([
          api.get("/medicines/"),
          api.get("/doses/today/"),
          api.get("/analytics/adherence/"),
        ]);

      setMedicines(extractList(medicineResponse.data));
      setDoses(extractList(doseResponse.data));
      setAdherence(adherenceResponse.data);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load your report. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const summary = useMemo(() => {
    const totalMedicines = medicines.length;

    const activeMedicines = medicines.filter(
      (medicine) => medicine.is_active !== false
    ).length;

    const taken = doses.filter(
      (dose) => dose.status === "taken"
    ).length;

    const skipped = doses.filter(
      (dose) => dose.status === "skipped"
    ).length;

    const pending = doses.filter(
      (dose) => dose.status === "pending"
    ).length;

    return {
      totalMedicines,
      activeMedicines,
      taken,
      skipped,
      pending,
      totalDoses: doses.length,
      adherencePercent: Number(
        adherence?.adherence_percent ?? 0
      ),
    };
  }, [medicines, doses, adherence]);

  const downloadCSV = async () => {
  const rows = [
    ["PillSync Medication Report"],
    ["Generated At", new Date().toLocaleString()],
    [],
    ["SUMMARY"],
    ["Total medicines", summary.totalMedicines],
    ["Active medicines", summary.activeMedicines],
    ["Today's scheduled doses", summary.totalDoses],
    ["Taken doses today", summary.taken],
    ["Pending doses today", summary.pending],
    ["Skipped doses today", summary.skipped],
    ["Overall adherence (%)", summary.adherencePercent],
    [],
    ["MEDICINE INVENTORY"],
    ["Medicine", "Strength", "Form", "Stock", "Status"],
    ...medicines.map((medicine) => [
      medicine.name,
      medicine.strength,
      medicine.form,
      medicine.stock_quantity,
      medicine.is_active === false ? "Inactive" : "Active",
    ]),
    [],
    ["TODAY'S DOSE ACTIVITY"],
    ["Medicine", "Due At", "Status"],
    ...doses.map((dose) => [
      getMedicineName(dose),
      formatDate(dose.due_at),
      dose.status,
    ]),
  ];

  const csv = rows
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `pillsync-report-${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  // Record the successful CSV download.
  try {
    await api.post("/activity/report-download/", {
      report_type: "patient_medication",
      format: "csv",
    });
  } catch (err) {
    console.error("Patient report download audit failed:", err);
  }
};

  return (
    <section className="dashboard-content">
      <ModuleHeader
  badge="PATIENT REPORTS"
  title="Medication Reports"
  description="Review your medication inventory, monitor dose activity, and export your medication reports."
  icon={FileText}
  actions={
    <div className="reports-actions">
      <button
        type="button"
        className="refresh-button"
        onClick={loadReport}
      >
        <RefreshCw size={16} />
        Refresh
      </button>

      <button
        type="button"
        className="refresh-button"
        onClick={() => window.print()}
      >
        <Printer size={16} />
        Print
      </button>

      <button
        type="button"
        className="refresh-button"
        onClick={downloadCSV}
      >
        <Download size={16} />
        Download CSV
      </button>
    </div>
  }
/>

      {error && (
        <div className="reports-error">
          <AlertCircle size={19} />
          <span>{error}</span>
          <button onClick={loadReport}>Retry</button>
        </div>
      )}

      {!error && (
        <>
          <div className="reports-period">
            <FileText size={18} />
            <span>
              Daily activity:{" "}
              {new Date().toLocaleDateString(undefined, {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
          </div>

          <div className="reports-stats-grid">
            <div className="dashboard-panel reports-stat">
              <div className="reports-stat-icon reports-blue">
                <Pill size={21} />
              </div>
              <div>
                <span>Total medicines</span>
                <h2>{summary.totalMedicines}</h2>
                <small>
                  {summary.activeMedicines} currently active
                </small>
              </div>
            </div>

            <div className="dashboard-panel reports-stat">
              <div className="reports-stat-icon reports-green">
                <CheckCircle size={21} />
              </div>
              <div>
                <span>Taken today</span>
                <h2>{summary.taken}</h2>
                <small>Logged as taken</small>
              </div>
            </div>

            <div className="dashboard-panel reports-stat">
              <div className="reports-stat-icon reports-orange">
                <Clock size={21} />
              </div>
              <div>
                <span>Pending today</span>
                <h2>{summary.pending}</h2>
                <small>Awaiting an action</small>
              </div>
            </div>

            <div className="dashboard-panel reports-stat">
              <div className="reports-stat-icon reports-red">
                <XCircle size={21} />
              </div>
              <div>
                <span>Skipped today</span>
                <h2>{summary.skipped}</h2>
                <small>Marked as skipped</small>
              </div>
            </div>
          </div>

          <div className="dashboard-panel reports-adherence">
            <div>
              <div className="reports-section-title">
                <TrendingUp size={20} />
                <h2>Overall adherence</h2>
              </div>
              <p>
                Based on the adherence statistics returned by
                your PillSync account.
              </p>
            </div>

            <strong>
              {summary.adherencePercent.toFixed(1)}%
            </strong>
          </div>

          <div className="dashboard-panel reports-table-panel">
            <div className="reports-table-heading">
              <div>
                <h2>Medication inventory</h2>
                <p>Your medicines currently saved in PillSync.</p>
              </div>
              <span>{medicines.length} medicines</span>
            </div>

            <div className="reports-table-scroll">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Strength</th>
                    <th>Form</th>
                    <th>Stock</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {medicines.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="reports-empty-cell">
                        No medicines found.
                      </td>
                    </tr>
                  ) : (
                    medicines.map((medicine) => (
                      <tr key={medicine.id}>
                        <td>{medicine.name}</td>
                        <td>{medicine.strength || "—"}</td>
                        <td>{medicine.form || "—"}</td>
                        <td>{medicine.stock_quantity ?? 0}</td>
                        <td>
                          <span
                            className={
                              medicine.is_active === false
                                ? "reports-status inactive"
                                : "reports-status active"
                            }
                          >
                            {medicine.is_active === false
                              ? "Inactive"
                              : "Active"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="dashboard-panel reports-table-panel">
            <div className="reports-table-heading">
              <div>
                <h2>Today's dose activity</h2>
                <p>
                  Scheduled doses and their latest recorded status.
                </p>
              </div>
              <span>{doses.length} doses</span>
            </div>

            <div className="reports-table-scroll">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Scheduled time</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {doses.length === 0 ? (
                    <tr>
                      <td colSpan="3" className="reports-empty-cell">
                        No dose records available for today.
                      </td>
                    </tr>
                  ) : (
                    doses.map((dose) => (
                      <tr key={dose.id}>
                        <td>{getMedicineName(dose)}</td>
                        <td>{formatDate(dose.due_at)}</td>
                        <td>
                          <span
                            className={`reports-status ${dose.status || "pending"}`}
                          >
                            {dose.status || "Unknown"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <p className="reports-disclaimer">
            This report reflects the data currently available in
            your PillSync account. Overall adherence is supplied
            by the backend; today's dose activity is shown
            separately. This report is for tracking purposes
            and is not medical advice.
          </p>
        </>
      )}
    </section>
  );
}