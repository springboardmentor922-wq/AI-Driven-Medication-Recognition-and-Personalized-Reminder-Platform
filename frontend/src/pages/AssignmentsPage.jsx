import { useCallback, useEffect, useState } from "react";
import api from "../api";
import { useAuth } from "../auth/AuthContext";

export default function AssignmentsPage() {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data } = await api.get("/profiles/assignments");
    setAssignments(data);
  }, []);

  useEffect(() => {
    load().catch((requestError) =>
      setError(requestError.response?.data?.detail || "Care team could not load."),
    );
  }, [load]);

  async function requestPatient(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      await api.post("/profiles/assignments", { patient_id: Number(patientId) });
      setMessage("Request sent. The patient must approve access.");
      setPatientId("");
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Assignment request failed.");
    }
  }

  async function decide(id, decision) {
    setError("");
    try {
      await api.patch(`/profiles/assignments/${id}`, { decision });
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Assignment could not be updated.");
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">CONSENT-BASED ACCESS</p>
          <h1>Care team</h1>
          <p className="intro">Caregivers can access patient information only after the patient accepts.</p>
        </div>
      </div>
      {user.role === "caregiver" && (
        <form className="panel inline-form" onSubmit={requestPatient}>
          <label>
            Patient account ID
            <input type="number" min="1" required value={patientId} onChange={(event) => setPatientId(event.target.value)} />
          </label>
          <button className="button-primary">Request access</button>
        </form>
      )}
      {error && <p className="error-message">{error}</p>}
      {message && <p className="success-message">{message}</p>}
      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">RELATIONSHIPS</p><h2>Caregiver assignments</h2></div></div>
        {assignments.length ? (
          <div className="table-scroll">
            <table>
              <thead><tr><th>Caregiver account</th><th>Patient account</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {assignments.map((item) => (
                  <tr key={item.id}>
                    <td>{item.caregiver_id}</td>
                    <td>{item.patient_id}</td>
                    <td><span className={`status-pill status-${item.status}`}>{item.status}</span></td>
                    <td>
                      {user.role === "patient" && item.status === "pending" ? (
                        <div className="form-actions">
                          <button className="text-button" onClick={() => decide(item.id, "accept")}>Accept</button>
                          <button className="text-button danger-text" onClick={() => decide(item.id, "reject")}>Reject</button>
                        </div>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="empty-state">No caregiver requests or assignments yet.</p>}
      </section>
    </section>
  );
}
