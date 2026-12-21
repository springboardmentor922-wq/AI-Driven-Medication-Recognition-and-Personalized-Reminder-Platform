
import ModuleHeader from "../components/ModuleHeader";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Link } from "react-router-dom";
import { Users, RefreshCw } from "lucide-react";
import api from "../api/client";

function getList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.patients)) return data.patients;
  return [];
}

function getPatientId(patient) {
  return (
    patient.patient_id ??
    patient.patient_profile_id ??
    patient.patient?.id ??
    patient.id
  );
}

function getPatientName(patient) {
  const user = patient.user || patient.patient?.user || {};

  return (
    patient.patient_name ||
    patient.name ||
    patient.full_name ||
    user.full_name ||
    [user.first_name, user.last_name].filter(Boolean).join(" ") ||
    patient.patient?.name ||
    user.username ||
    patient.email ||
    user.email ||
    "Unnamed patient"
  );
}

function getPatientEmail(patient) {
  return (
    patient.email ||
    patient.user?.email ||
    patient.patient?.user?.email ||
    "Email not provided"
  );
}

function getPatientPhone(patient) {
  return (
    patient.phone_number ||
    patient.user?.phone_number ||
    patient.patient?.phone_number ||
    "Not provided"
  );
}

function getAdherence(data) {
  const value =
    data?.adherence_percent ??
    data?.adherence_percentage ??
    data?.percentage;

  const number = Number(value);

  return Number.isFinite(number)
    ? Math.min(100, Math.max(0, number))
    : null;
}

export default function Patients() {
  const [patients, setPatients] = useState([]);
  const [adherence, setAdherence] = useState({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [discoverySearch, setDiscoverySearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [requestingIds, setRequestingIds] = useState([]);
  const [requestStatus, setRequestStatus] = useState({});

  // Search registered PillSync patients
  const searchRegisteredPatients = useCallback(async (query) => {
    if (query.trim().length < 2) {
      setSearchResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }

    setSearching(true);
    setSearchError("");

    try {
      const response = await api.get("/caregiver/search-patients/", {
        params: { q: query.trim() },
      });

      setSearchResults(getList(response.data));
    } catch (err) {
      console.error("Patient search failed:", err);

      setSearchResults([]);
      setSearchError(
        err.response?.data?.detail ||
          "Unable to search patients. Please try again."
      );
    } finally {
      setSearching(false);
    }
  }, []);

  // Debounced patient search
  useEffect(() => {
    const query = discoverySearch.trim();

    if (query.length < 2) {
      setSearchResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }

    const timer = setTimeout(() => {
      searchRegisteredPatients(query);
    }, 350);

    return () => clearTimeout(timer);
  }, [discoverySearch, searchRegisteredPatients]);

  // Send caregiver access request
  const handleRequestAccess = async (patient) => {
    const patientId = patient.patient_id;

    if (!patient.email || !patientId) {
      setSearchError("Patient information is incomplete.");
      return;
    }

    setRequestingIds((previous) => [...previous, patientId]);
    setSearchError("");

    try {
      await api.post("/caregiver/request/", {
        patient_email: patient.email,
      });

      setRequestStatus((previous) => ({
        ...previous,
        [patientId]: "pending",
      }));
    } catch (err) {
      console.error("Caregiver request failed:", err);

      const data = err.response?.data;

      const message =
        data?.detail ||
        data?.message ||
        data?.patient_email?.[0] ||
        "Unable to send caregiver request.";

      setSearchError(message);
    } finally {
      setRequestingIds((previous) =>
        previous.filter((id) => id !== patientId)
      );
    }
  };

  // Load assigned patients and adherence
  const loadPatients = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/caregiver/patients/");
      const patientList = getList(response.data);

      setPatients(patientList);

      const results = await Promise.allSettled(
        patientList.map(async (patient) => {
          const patientId = getPatientId(patient);

          if (!patientId) {
            throw new Error(
              "Patient ID is missing in the API response."
            );
          }

          const result = await api.get(
            `/caregiver/patients/${patientId}/adherence/`
          );

          return {
            id: patientId,
            value: getAdherence(result.data),
          };
        })
      );

      const adherenceMap = {};

      results.forEach((result) => {
        if (result.status === "fulfilled") {
          adherenceMap[result.value.id] = result.value.value;
        }
      });

      setAdherence(adherenceMap);
    } catch (err) {
      console.error("Unable to load patients:", err);

      setError(
        err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to load your patients. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  // Filter assigned patients
  const filteredPatients = useMemo(() => {
    return patients.filter((patient) => {
      const name = getPatientName(patient).toLowerCase();
      const email = getPatientEmail(patient).toLowerCase();
      const query = search.trim().toLowerCase();

      const matchesSearch =
        !query || name.includes(query) || email.includes(query);

      const patientId = getPatientId(patient);
      const percentage = adherence[patientId];

      const matchesFilter =
        filter === "all" ||
        (filter === "good" &&
          percentage !== null &&
          percentage !== undefined &&
          percentage >= 80) ||
        (filter === "attention" &&
          (percentage === null ||
            percentage === undefined ||
            percentage < 80));

      return matchesSearch && matchesFilter;
    });
  }, [patients, search, filter, adherence]);

  // Calculate average adherence
  const averageAdherence = useMemo(() => {
    const values = Object.values(adherence).filter(
      (value) => value !== null && value !== undefined
    );

    if (!values.length) return null;

    return Math.round(
      values.reduce((total, value) => total + value, 0) /
        values.length
    );
  }, [adherence]);

  // Loading state
  if (loading) {
    return (
      <div className="dashboard-content caregiver-patients">
        <ModuleHeader
          badge="CAREGIVER WORKSPACE"
          title="My Patients"
          description="Loading your assigned patients and medication adherence records."
          icon={Users}
        />

        <div className="patients-loading">
          Loading patient records...
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-content caregiver-patients">
      <ModuleHeader
        badge="CAREGIVER WORKSPACE"
        title="My Patients"
        description="View assigned patients, monitor medication adherence, and manage caregiver access requests."
        icon={Users}
        actions={
          <button
            type="button"
            className="refresh-button caregiver-refresh-button"
            onClick={loadPatients}
            disabled={loading}
          >
            <RefreshCw
              size={16}
              className={loading ? "caregiver-spin" : ""}
            />
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        }
      />

      {error && (
        <div className="patients-error">
          <p>{error}</p>
          <button
            onClick={loadPatients}
            className="primary-button"
            type="button"
          >
            Retry
          </button>
        </div>
      )}

      {!error && (
        <>
          {/* Patient summary */}
          <div className="patients-summary">
            <div className="patients-summary-card">
              <span>Total assigned patients</span>
              <strong>{patients.length}</strong>
            </div>

            <div className="patients-summary-card">
              <span>Average adherence</span>
              <strong>
                {averageAdherence === null
                  ? "—"
                  : `${averageAdherence}%`}
              </strong>
            </div>

            <div className="patients-summary-card">
              <span>Need attention</span>
              <strong>
                {
                  patients.filter((patient) => {
                    const value = adherence[getPatientId(patient)];

                    return (
                      value === null ||
                      value === undefined ||
                      value < 80
                    );
                  }).length
                }
              </strong>
            </div>
          </div>

          {/* Find registered patients */}
          <section className="patients-panel">
            <div className="patients-toolbar">
              <div>
                <h2>Find Patients</h2>
                <p>
                  Search registered PillSync patients and request
                  caregiver access.
                </p>
              </div>
            </div>

            <div className="patients-filters">
              <input
                type="search"
                placeholder="Search registered patients by name or email..."
                value={discoverySearch}
                onChange={(event) =>
                  setDiscoverySearch(event.target.value)
                }
                aria-label="Search registered patients"
              />
            </div>

            {discoverySearch.trim().length < 2 && (
              <div className="patients-empty">
                <p>
                  Enter at least two characters to find registered
                  patients.
                </p>
              </div>
            )}

            {searching && (
              <div className="patients-loading">
                Searching registered patients...
              </div>
            )}

            {searchError && (
              <div className="patients-error">
                <p>{searchError}</p>
              </div>
            )}

            {!searching &&
              !searchError &&
              discoverySearch.trim().length >= 2 &&
              searchResults.length === 0 && (
                <div className="patients-empty">
                  <h3>No patients found</h3>
                  <p>
                    No matching registered patients were found.
                    Check the name or email.
                  </p>
                </div>
              )}

            {!searching && searchResults.length > 0 && (
              <div className="patients-grid">
                {searchResults.map((patient) => {
                  const patientId = patient.patient_id;
                  const name = patient.name || "Unnamed patient";
                  const status = requestStatus[patientId];
                  const isRequesting =
                    requestingIds.includes(patientId);

                  return (
                    <article
                      className="patient-card"
                      key={patientId}
                    >
                      <div className="patient-card-top">
                        <div className="patient-avatar">
                          {name.charAt(0).toUpperCase()}
                        </div>

                        <div className="patient-identity">
                          <h3>{name}</h3>
                          <p>{patient.email}</p>
                        </div>
                      </div>

                      <div className="patient-contact">
                        <span>Patient ID</span>
                        <strong>{patientId}</strong>
                      </div>

                      {status === "pending" ? (
                        <button
                          type="button"
                          className="secondary-button"
                          disabled
                        >
                          Request Sent — Awaiting Approval
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="primary-button"
                          disabled={isRequesting}
                          onClick={() =>
                            handleRequestAccess(patient)
                          }
                        >
                          {isRequesting
                            ? "Sending Request..."
                            : "Send Request"}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Assigned patients */}
          <section className="patients-panel">
            <div className="patients-toolbar">
              <div>
                <h2>Assigned patients</h2>
                <p>
                  Patients with an active caregiver assignment.
                </p>
              </div>
            </div>

            <div className="patients-filters">
              <input
                type="search"
                placeholder="Search by patient name or email..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search patients"
              />

              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                aria-label="Filter patients by adherence"
              >
                <option value="all">All patients</option>
                <option value="good">
                  Good adherence (80%+)
                </option>
                <option value="attention">
                  Needs attention (below 80%)
                </option>
              </select>
            </div>

            {filteredPatients.length === 0 ? (
              <div className="patients-empty">
                <h3>
                  {patients.length === 0
                    ? "No assigned patients yet"
                    : "No matching patients"}
                </h3>

                <p>
                  {patients.length === 0
                    ? "Patients will appear here after they approve your caregiver request."
                    : "Try changing your search or adherence filter."}
                </p>
              </div>
            ) : (
              <div className="patients-grid">
                {filteredPatients.map((patient) => {
                  const patientId = getPatientId(patient);
                  const percentage = adherence[patientId];
                  const name = getPatientName(patient);
                  const initial = name.charAt(0).toUpperCase();

                  return (
                    <article
                      className="patient-card"
                      key={patientId}
                    >
                      <div className="patient-card-top">
                        <div className="patient-avatar">
                          {initial}
                        </div>

                        <div className="patient-identity">
                          <h3>{name}</h3>
                          <p>{getPatientEmail(patient)}</p>
                        </div>
                      </div>

                      <div className="patient-contact">
                        <span>Phone</span>
                        <strong>{getPatientPhone(patient)}</strong>
                      </div>

                      <div className="patient-adherence">
                        <div className="patient-adherence-heading">
                          <span>Medication adherence</span>

                          <strong>
                            {percentage === null ||
                            percentage === undefined
                              ? "Not available"
                              : `${percentage}%`}
                          </strong>
                        </div>

                        <div className="patient-progress-track">
                          <div
                            className="patient-progress-fill"
                            style={{
                              width: `${
                                percentage === null ||
                                percentage === undefined
                                  ? 0
                                  : percentage
                              }%`,
                            }}
                          />
                        </div>

                        <span className="patient-adherence-caption">
                          {percentage === null ||
                          percentage === undefined
                            ? "Adherence data unavailable"
                            : percentage >= 80
                              ? "Good adherence"
                              : "May need attention"}
                        </span>
                      </div>

                      <Link
                        to={`/app/patients/${patientId}`}
                        className="patient-details-link"
                      >
                        View patient details
                        <span aria-hidden="true"> →</span>
                      </Link>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
