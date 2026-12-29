
import { useEffect, useState } from "react";
import {
  Users,
  UserPlus,
  Check,
  X,
  Trash2,
  RefreshCw,
  Search,
  Mail,
  User,
} from "lucide-react";

import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import "./Caregivers.css";

function Caregivers() {
  const { user } = useAuth();

  const isPatient = user?.role?.toLowerCase() === "patient";

  const [requests, setRequests] = useState([]);
  const [connections, setConnections] = useState([]);

  const [email, setEmail] = useState("");
  const [patientResult, setPatientResult] = useState(null);

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [sending, setSending] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // --------------------------------
  // LOAD CONNECTIONS AND REQUESTS
  // --------------------------------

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
      setError(
        err.response?.data?.detail ||
          "Unable to load caregiver information."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isPatient]);

  // --------------------------------
  // SEARCH PATIENT BY EMAIL
  // --------------------------------

  const searchPatient = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");
    setPatientResult(null);

    const searchEmail = email.trim();

    if (!searchEmail) {
      setError("Please enter the patient's registered email.");
      return;
    }

    setSearching(true);

    try {
      const response = await api.get(
        "/caregivers/search-patients",
        {
          params: {
            email: searchEmail,
          },
        }
      );

      setPatientResult(response.data);
      setMessage("Patient found successfully.");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Patient search failed."
      );
    } finally {
      setSearching(false);
    }
  };

  // --------------------------------
  // SEND CONNECTION REQUEST
  // --------------------------------

  const sendRequest = async () => {
    if (!patientResult) {
      setError("Search and select a patient first.");
      return;
    }

    setError("");
    setMessage("");
    setSending(true);

    try {
      await api.post("/caregivers/request", {
        patient_id: Number(patientResult.patient_id),
      });

      setMessage(
        "Connection request sent successfully. The patient must approve it."
      );

      setPatientResult(null);
      setEmail("");

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to send connection request."
      );
    } finally {
      setSending(false);
    }
  };

  // --------------------------------
  // PATIENT ACCEPTS OR REJECTS
  // --------------------------------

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
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to update the request."
      );
    }
  };

  // --------------------------------
  // REMOVE CONNECTION
  // --------------------------------

  const removeConnection = async (assignmentId) => {
    const confirmed = window.confirm(
      "Are you sure you want to remove this connection?"
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      await api.delete(
        `/caregivers/assignments/${assignmentId}`
      );

      setMessage("Connection removed successfully.");

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to remove connection."
      );
    }
  };

  // --------------------------------
  // LOADING
  // --------------------------------

  if (loading) {
    return (
      <div className="caregiver-management">
        <div className="caregiver-loading">
          <RefreshCw size={20} className="spin" />
          <p>Loading caregiver information...</p>
        </div>
      </div>
    );
  }

  // --------------------------------
  // MAIN UI
  // --------------------------------

  return (
    <div className="caregiver-management">

      <div className="caregiver-page-header">
        <div>
          <h1>Caregiver Management</h1>
          <p>
            Manage patient connections and caregiver requests.
          </p>
        </div>

        <button
          className="caregiver-refresh-btn"
          onClick={loadData}
          type="button"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="caregiver-alert caregiver-error">
          {error}
        </div>
      )}

      {message && (
        <div className="caregiver-alert caregiver-success">
          {message}
        </div>
      )}

      {/* CAREGIVER SEARCH AND REQUEST */}

      {!isPatient && (
        <section className="caregiver-card">
          <div className="caregiver-section-title">
            <UserPlus size={21} />
            <div>
              <h2>Find a Patient</h2>
              <p>
                Search using the patient's registered email address.
              </p>
            </div>
          </div>

          <form
            onSubmit={searchPatient}
            className="caregiver-search-form"
          >
            <div className="caregiver-input-group">
              <label htmlFor="patient-email">
                Patient Email Address
              </label>

              <div className="caregiver-input-wrapper">
                <Mail size={18} />

                <input
                  id="patient-email"
                  type="email"
                  placeholder="Enter registered patient email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setPatientResult(null);
                  }}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="caregiver-primary-btn"
              disabled={searching}
            >
              <Search size={17} />
              {searching ? "Searching..." : "Search Patient"}
            </button>
          </form>

          {patientResult && (
            <div className="caregiver-patient-result">
              <div className="caregiver-patient-info">
                <div className="caregiver-avatar">
                  <User size={23} />
                </div>

                <div>
                  <h3>{patientResult.name || "Patient"}</h3>
                  <p>{patientResult.email}</p>
                  <small>
                    Patient ID: {patientResult.patient_id}
                  </small>
                </div>
              </div>

              <button
                type="button"
                className="caregiver-primary-btn"
                onClick={sendRequest}
                disabled={sending}
              >
                <UserPlus size={17} />
                {sending ? "Sending..." : "Send Request"}
              </button>
            </div>
          )}
        </section>
      )}

      {/* PATIENT INCOMING REQUESTS */}

      {isPatient && (
        <section className="caregiver-card">
          <div className="caregiver-section-title">
            <Users size={21} />
            <div>
              <h2>Pending Caregiver Requests</h2>
              <p>
                Review requests before connecting with a caregiver.
              </p>
            </div>
          </div>

          {requests.length === 0 ? (
            <div className="caregiver-empty">
              <Users size={30} />
              <p>No pending caregiver requests.</p>
            </div>
          ) : (
            <div className="caregiver-list">
              {requests.map((request) => (
                <div
                  className="caregiver-list-item"
                  key={request.id}
                >
                  <div>
                    <h3>Caregiver Request</h3>
                    <p>
                      Request ID: {request.id}
                    </p>
                  </div>

                  <div className="caregiver-actions">
                    <button
                      type="button"
                      className="caregiver-accept-btn"
                      onClick={() =>
                        respondToRequest(
                          request.id,
                          "accept"
                        )
                      }
                    >
                      <Check size={16} />
                      Accept
                    </button>

                    <button
                      type="button"
                      className="caregiver-reject-btn"
                      onClick={() =>
                        respondToRequest(
                          request.id,
                          "reject"
                        )
                      }
                    >
                      <X size={16} />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* EXISTING CONNECTIONS */}

      <section className="caregiver-card">
        <div className="caregiver-section-title">
          <Users size={21} />

          <div>
            <h2>
              {isPatient ? "My Caregivers" : "My Patients"}
            </h2>

            <p>
              {connections.length} connected{" "}
              {isPatient ? "caregiver(s)" : "patient(s)"}
            </p>
          </div>
        </div>

        {connections.length === 0 ? (
          <div className="caregiver-empty">
            <Users size={30} />
            <p>
              {isPatient
                ? "You do not have any connected caregivers yet."
                : "You do not have any connected patients yet."}
            </p>
          </div>
        ) : (
          <div className="caregiver-list">
            {connections.map((connection) => (
              <div
                className="caregiver-list-item"
                key={connection.assignment_id}
              >
                <div className="caregiver-patient-info">
                  <div className="caregiver-avatar">
                    <User size={23} />
                  </div>

                  <div>
                    <h3>
                      {connection.name || "User"}
                    </h3>

                    <p>{connection.email}</p>

                    <small>
                      {isPatient
                        ? `Caregiver ID: ${connection.caregiver_id}`
                        : `Patient ID: ${connection.patient_id}`}
                    </small>
                  </div>
                </div>

                <button
                  type="button"
                  className="caregiver-remove-btn"
                  onClick={() =>
                    removeConnection(
                      connection.assignment_id
                    )
                  }
                >
                  <Trash2 size={16} />
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

    </div>
  );
}

export default Caregivers;
