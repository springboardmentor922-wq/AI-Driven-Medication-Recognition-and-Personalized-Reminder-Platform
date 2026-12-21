
import { useCallback, useEffect, useState } from "react";
import { CheckCircle, XCircle, UserRound, X } from "lucide-react";
import api from "../api/client";

function getList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

export default function CaregiverRequestPopup() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadRequests = useCallback(async () => {
    try {
      const response = await api.get("/patient/caregiver-requests/");
      const allRequests = getList(response.data);

      setRequests(
        allRequests.filter((request) => request.status === "pending")
      );
      setError("");
    } catch (err) {
      console.error("Unable to load caregiver requests:", err);
      setError(
        err.response?.data?.detail ||
          "Unable to load caregiver requests."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Check immediately when the patient workspace opens.
    loadRequests();

    // Check periodically while the patient remains logged in.
    const interval = setInterval(loadRequests, 15000);

    return () => clearInterval(interval);
  }, [loadRequests]);

  const handleRequestAction = async (requestId, status) => {
    setProcessingId(requestId);
    setError("");
    setSuccess("");

    try {
      await api.patch(
        `/patient/caregiver-requests/${requestId}/`,
        { status }
      );

      setRequests((previous) =>
        previous.filter((request) => request.id !== requestId)
      );

      setSuccess(
        status === "active"
          ? "Caregiver access approved successfully."
          : "Caregiver request rejected."
      );

      // Refresh from the backend to keep the list synchronized.
      await loadRequests();
    } catch (err) {
      console.error("Unable to update caregiver request:", err);

      setError(
        err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to update this request. Please try again."
      );
    } finally {
      setProcessingId(null);
    }
  };

  if (loading || requests.length === 0) {
    return null;
  }

  const request = requests[0];
  const caregiverName = request.caregiver_name || "Caregiver";
  const caregiverEmail = request.caregiver_email || "Email not available";

  return (
    <div className="caregiver-request-overlay">
      <section
        className="caregiver-request-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="caregiver-request-title"
      >
        <div className="caregiver-request-header">
          <div className="caregiver-request-icon">
            <UserRound size={25} />
          </div>

          <span className="caregiver-request-badge">
            New request
          </span>
        </div>

        <h2 id="caregiver-request-title">
          Caregiver Access Request
        </h2>

        <p className="caregiver-request-description">
          A caregiver wants permission to access your PillSync
          patient information.
        </p>

        <div className="caregiver-request-details">
          <span>Caregiver name</span>
          <strong>{caregiverName}</strong>

          <span>Email address</span>
          <strong>{caregiverEmail}</strong>

          {request.relationship && (
            <>
              <span>Relationship</span>
              <strong>{request.relationship}</strong>
            </>
          )}
        </div>

        {requests.length > 1 && (
          <p className="caregiver-request-count">
            You have {requests.length} pending caregiver requests.
            Review them one at a time.
          </p>
        )}

        {error && (
          <div className="caregiver-request-error">
            {error}
          </div>
        )}

        {success && (
          <div className="caregiver-request-success">
            {success}
          </div>
        )}

        <p className="caregiver-request-note">
          Approve only if you recognize and trust this caregiver.
          You can reject the request if you do not want to share
          access.
        </p>

        <div className="caregiver-request-actions">
          <button
            type="button"
            className="caregiver-request-reject"
            disabled={processingId === request.id}
            onClick={() =>
              handleRequestAction(request.id, "rejected")
            }
          >
            <XCircle size={17} />
            Reject
          </button>

          <button
            type="button"
            className="caregiver-request-approve"
            disabled={processingId === request.id}
            onClick={() =>
              handleRequestAction(request.id, "active")
            }
          >
            <CheckCircle size={17} />
            {processingId === request.id
              ? "Processing..."
              : "Approve"}
          </button>
        </div>

        <p className="caregiver-request-footer">
          Request ID: {request.id}
        </p>
      </section>
    </div>
  );
}
