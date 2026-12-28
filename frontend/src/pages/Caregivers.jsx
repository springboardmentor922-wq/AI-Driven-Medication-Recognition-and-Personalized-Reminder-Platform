
import { useEffect, useState } from "react";
import {
  Users,
  UserPlus,
  Check,
  X,
  Trash2,
  RefreshCw,
} from "lucide-react";

import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import "./Caregivers.css";

function Caregivers() {
  const { user } = useAuth();

  const isPatient = user?.role?.toLowerCase() === "patient";

  const [requests, setRequests] = useState([]);
  const [connections, setConnections] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      if (isPatient) {
        const [requestResponse, connectionResponse] =
          await Promise.all([
            api.get("/caregivers/requests"),
            api.get("/caregivers/my-caregivers"),
          ]);

        setRequests(
          Array.isArray(requestResponse.data)
            ? requestResponse.data
            : requestResponse.data.items || []
        );

        setConnections(
          Array.isArray(connectionResponse.data)
            ? connectionResponse.data
            : connectionResponse.data.items || []
        );
      } else {
        const response = await api.get("/caregivers/patients");

        setConnections(
          Array.isArray(response.data)
            ? response.data
            : response.data.items || []
        );
      }
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : "Unable to load caregiver information."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isPatient]);

  const sendRequest = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    try {
      await api.post("/caregivers/request", {
        patient_id: Number(patientId),
      });

      setMessage("Caregiver request sent successfully.");
      setPatientId("");
      await loadData();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : "Unable to send request. Check the patient ID."
      );
    }
  };

  const respondToRequest = async (requestId, action) => {
    setError("");
    setMessage("");

    try {
      await api.post(
        `/caregivers/requests/${requestId}/${action}`
      );

      setMessage(
        action === "accept"
          ? "Caregiver request accepted."
          : "Caregiver request rejected."
      );

      await loadData();
    } catch {
      setError("Unable to update caregiver request.");
    }
  };

  const removeConnection = async (assignmentId) => {
    if (!window.confirm("Remove this caregiver connection?")) {
      return;
    }

    try {
      await api.delete(
        `/caregivers/assignments/${assignmentId}`
      );

      setMessage("Connection removed successfully.");
      await loadData();
    } catch {
      setError("Unable to remove connection.");
    }
  };

  return (
    <div className="caregivers-page">
      <header className="caregivers-header">
        <div>
          <h1>Caregiver Management</h1>
          <p>Manage patient and caregiver connections.</p>
        </div>
        <Users size={36} />
      </header>

      {error && <div className="caregiver-error">{error}</div>}
      {message && <div className="caregiver-success">{message}</div>}

      {!isPatient && (
        <section className="caregiver-card">
          <h2>
            <UserPlus size={21} />
            Send Patient Connection Request
          </h2>

          <form onSubmit={sendRequest} className="caregiver-form">
            <label>
              Patient User ID
              <input
                type="number"
                min="1"
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                placeholder="Enter patient user ID"
                required
              />
            </label>

            <button type="submit">
              <UserPlus size={18} />
              Send Request
            </button>
          </form>
        </section>
      )}

      {isPatient && (
        <section className="caregiver-card">
          <h2>Pending Caregiver Requests ({requests.length})</h2>

          {loading ? (
            <p>Loading requests...</p>
          ) : requests.length === 0 ? (
            <p className="caregiver-empty">
              No pending caregiver requests.
            </p>
          ) : (
            requests.map((request) => (
              <div className="caregiver-item" key={request.id}>
                <div className="caregiver-avatar">
                  <Users size={22} />
                </div>

                <div className="caregiver-info">
                  <strong>
                    {request.name || request.caregiver_name || "Caregiver"}
                  </strong>
                  <p>{request.email || "Email not available"}</p>
                  <span>Status: {request.status || "Pending"}</span>
                </div>

                <div className="caregiver-actions">
                  <button
                    className="accept-button"
                    onClick={() =>
                      respondToRequest(request.id, "accept")
                    }
                    title="Accept"
                  >
                    <Check size={17} />
                  </button>

                  <button
                    className="reject-button"
                    onClick={() =>
                      respondToRequest(request.id, "reject")
                    }
                    title="Reject"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      <section className="caregiver-card">
        <div className="caregiver-section-header">
          <h2>
            {isPatient ? "My Caregivers" : "My Patients"}
            {" "}({connections.length})
          </h2>

          <button
            className="refresh-button"
            onClick={loadData}
            title="Refresh"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        {loading ? (
          <p>Loading connections...</p>
        ) : connections.length === 0 ? (
          <p className="caregiver-empty">
            No accepted connections yet.
          </p>
        ) : (
          connections.map((connection) => (
            <div
              className="caregiver-item"
              key={connection.assignment_id}
            >
              <div className="caregiver-avatar">
                <Users size={22} />
              </div>

              <div className="caregiver-info">
                <strong>{connection.name || "User"}</strong>
                <p>{connection.email || "Email not available"}</p>
                <span>Connected</span>
              </div>

              <button
                className="remove-button"
                onClick={() =>
                  removeConnection(connection.assignment_id)
                }
                title="Remove connection"
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export default Caregivers;
