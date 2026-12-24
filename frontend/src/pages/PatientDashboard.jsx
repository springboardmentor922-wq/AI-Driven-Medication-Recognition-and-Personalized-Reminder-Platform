
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Pill,
  UserRound,
  Users,
  ClipboardList,
  ShieldCheck,
  ArrowUpRight,
  Bell,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Clock3,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

import DashboardLayout from "../components/DashboardLayout";
import { useAuth } from "../context/AuthContext";

import {
  registerDeviceToken,
  listenForForegroundMessages,
} from "../services/notificationService";

import {
  getMedications,
  getDoses,
} from "../services/medicationService";

// Return today's date in local YYYY-MM-DD format.
const getLocalDate = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

// Format a scheduled dose time.
const formatDoseTime = (dateTime) => {
  if (!dateTime) return "Time unavailable";

  const date = new Date(dateTime);

  if (Number.isNaN(date.getTime())) {
    return "Time unavailable";
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

function PatientDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [medications, setMedications] = useState([]);
  const [doses, setDoses] = useState([]);

  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");

  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState("");

  const [notificationEnabled, setNotificationEnabled] = useState(
    () =>
      "Notification" in window &&
      Notification.permission === "granted"
  );

  // Fetch real medication and dose data from FastAPI.
  const loadDashboardData = async () => {
    setDashboardLoading(true);
    setDashboardError("");

    try {
      const today = getLocalDate();

      const [medicationData, doseData] = await Promise.all([
        getMedications(),
        getDoses(today),
      ]);

      setMedications(
        Array.isArray(medicationData) ? medicationData : []
      );

      setDoses(
        Array.isArray(doseData) ? doseData : []
      );
    } catch (error) {
      console.error("Patient dashboard loading error:", error);

      setDashboardError(
        error.response?.data?.detail ||
        "Unable to load your medication information. Please try again."
      );
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  // Calculate dashboard statistics from actual dose records.
  const takenCount = doses.filter(
    (dose) => dose.status?.toUpperCase() === "TAKEN"
  ).length;

  const pendingCount = doses.filter(
    (dose) => dose.status?.toUpperCase() === "PENDING"
  ).length;

  const missedCount = doses.filter(
    (dose) => dose.status?.toUpperCase() === "MISSED"
  ).length;

  // Match each dose to its medicine.
  const medicationMap = new Map(
    medications.map((medication) => [
      medication.id,
      medication,
    ])
  );

  const sortedDoses = [...doses].sort(
    (a, b) =>
      new Date(a.scheduled_datetime) -
      new Date(b.scheduled_datetime)
  );

  const cards = [
    {
      title: "My Medications",
      description: "Add, view and manage your prescribed medicines.",
      icon: Pill,
      action: "Manage Medications",
      path: "/patient/medications",
      color: "teal",
    },
    {
      title: "My Profile",
      description: "View and manage your personal information.",
      icon: UserRound,
      action: "View Profile",
      path: "/patient/profile",
      color: "blue",
    },

    {
      title: "Medication History",
      description: "Review your medication doses and adherence history.",
      icon: ClipboardList,
      action: "View History",
      path: "/patient/history",
      color: "blue",
    },
    {
      title: "Adherence Analytics",
      description: "Track your medication adherence with detailed reports and statistics.",
      icon: ClipboardList,
      action: "View Analytics",
      path: "/patient/adherence",
      color: "teal",
    },
  ];

  // Listen for Firebase foreground messages.
  useEffect(() => {
    let unsubscribe;
    let isMounted = true;

    listenForForegroundMessages((payload) => {
      const title =
        payload.notification?.title || "PillSync Reminder";

      const body =
        payload.notification?.body ||
        "You have a medication reminder.";

      if (
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(title, { body });
      }
    }).then((cleanup) => {
      if (isMounted) {
        unsubscribe = cleanup;
      } else if (typeof cleanup === "function") {
        cleanup();
      }
    });

    return () => {
      isMounted = false;

      if (typeof unsubscribe === "function") {
        unsubscribe();
      }
    };
  }, []);

  // Register Firebase device token.
  const handleEnableNotifications = async () => {
    setNotificationLoading(true);
    setNotificationMessage("");

    try {
      const result = await registerDeviceToken();

      if (result.success) {
        setNotificationEnabled(true);
        setNotificationMessage(
          "Push notifications enabled successfully!"
        );
      } else {
        setNotificationMessage(result.message);
      }
    } catch (error) {
      setNotificationMessage(
        "Unable to enable notifications. Please try again."
      );
    } finally {
      setNotificationLoading(false);
    }
  };

  const getStatusClass = (status) => {
    switch (status?.toUpperCase()) {
      case "TAKEN":
        return "taken";

      case "MISSED":
        return "missed";

      default:
        return "pending";
    }
  };

  return (
    <DashboardLayout
      title="Patient Dashboard"
      subtitle="Your personal healthcare overview"
    >
      {/* Welcome section */}
      <div className="welcome-banner">
        <div>
          <span className="welcome-label">PATIENT PORTAL</span>

          <h2>Welcome, {user?.full_name || "Patient"}!</h2>

          <p>
            Manage your medications, track your daily doses,
            and stay connected with your healthcare support system.
          </p>
        </div>

        <div className="welcome-decoration">
          <Pill size={65} strokeWidth={1.2} />
        </div>
      </div>

      {/* Medication statistics */}
      <div className="patient-overview-grid">
        <div className="patient-overview-card">
          <div className="overview-icon teal">
            <Pill size={22} />
          </div>

          <div>
            <span>Total Medicines</span>
            <strong>
              {dashboardLoading ? "—" : medications.length}
            </strong>
          </div>
        </div>

        <div className="patient-overview-card">
          <div className="overview-icon blue">
            <CalendarDays size={22} />
          </div>

          <div>
            <span>Today's Doses</span>
            <strong>
              {dashboardLoading ? "—" : doses.length}
            </strong>
          </div>
        </div>

        <div className="patient-overview-card">
          <div className="overview-icon green">
            <CheckCircle2 size={22} />
          </div>

          <div>
            <span>Taken</span>
            <strong>
              {dashboardLoading ? "—" : takenCount}
            </strong>
          </div>
        </div>

        <div className="patient-overview-card">
          <div className="overview-icon orange">
            <Clock3 size={22} />
          </div>

          <div>
            <span>Pending</span>
            <strong>
              {dashboardLoading ? "—" : pendingCount}
            </strong>
          </div>
        </div>
      </div>

      {/* Missed dose information */}
      {!dashboardLoading && missedCount > 0 && (
        <div className="patient-missed-alert">
          <AlertCircle size={20} />

          <div>
            <strong>{missedCount} missed dose(s) today</strong>
            <p>
              Review your medication history for details.
            </p>
          </div>
        </div>
      )}

      {/* Firebase notifications */}
      <div className="content-card patient-notification-card">
        <div className="action-icon teal">
          {notificationEnabled ? (
            <BellRing size={23} />
          ) : (
            <Bell size={23} />
          )}
        </div>

        <div className="patient-notification-content">
          <h3>Medication Push Notifications</h3>

          <p>
            Receive browser notifications for your medication reminders.
          </p>

          {notificationMessage && (
            <p className="patient-notification-message" role="status">
              {notificationMessage}
            </p>
          )}
        </div>

        <button
          className="card-action"
          onClick={handleEnableNotifications}
          disabled={notificationLoading || notificationEnabled}
        >
          {notificationLoading
            ? "Enabling..."
            : notificationEnabled
            ? "Notifications Enabled"
            : "Enable Notifications"}

          {!notificationEnabled && <Bell size={16} />}
        </button>
      </div>

      {/* Today's medication schedule */}
      <div className="section-heading patient-schedule-heading">
        <div>
          <h2>Today's Medication Schedule</h2>
          <p>Your scheduled medicines and dosage status.</p>
        </div>

        <button
          className="patient-refresh-button"
          onClick={loadDashboardData}
          disabled={dashboardLoading}
        >
          <RefreshCw
            size={15}
            className={dashboardLoading ? "refresh-spinning" : ""}
          />
          Refresh
        </button>
      </div>

      {dashboardError && (
        <div className="patient-dashboard-error" role="alert">
          <AlertCircle size={19} />
          <span>{dashboardError}</span>

          <button onClick={loadDashboardData}>
            Try Again
          </button>
        </div>
      )}

      {dashboardLoading ? (
        <div className="content-card patient-schedule-empty">
          Loading your medication information...
        </div>
      ) : !dashboardError && sortedDoses.length === 0 ? (
        <div className="content-card patient-schedule-empty">
          <CalendarDays size={32} />

          <h3>No doses scheduled for today</h3>

          <p>
            Your scheduled medication doses will appear here.
          </p>

          <button
            className="card-action"
            onClick={() => navigate("/patient/medications")}
          >
            Manage Medications
            <ArrowUpRight size={16} />
          </button>
        </div>
      ) : !dashboardError ? (
        <div className="patient-dose-list">
          {sortedDoses.map((dose) => {
            const medication = medicationMap.get(
              dose.medication_id
            );

            const statusClass = getStatusClass(dose.status);

            return (
              <div className="patient-dose-item" key={dose.id}>
                <div className="patient-dose-icon">
                  <Pill size={21} />
                </div>

                <div className="patient-dose-details">
                  <strong>
                    {medication?.medicine_name ||
                      `Medication #${dose.medication_id}`}
                  </strong>

                  <span>
                    {medication?.dosage || "Dosage unavailable"}
                  </span>

                  <small>
                    {formatDoseTime(dose.scheduled_datetime)}
                  </small>
                </div>

                <span
                  className={`patient-dose-status ${statusClass}`}
                >
                  {dose.status}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Quick access */}
      <div className="section-heading">
        <div>
          <h2>Quick Access</h2>
          <p>Access your healthcare tools and information.</p>
        </div>
      </div>

      <div className="dashboard-grid">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              className="content-card patient-action-card"
              key={card.title}
            >
              <div className={`action-icon ${card.color}`}>
                <Icon size={23} />
              </div>

              {card.upcoming && (
                <span className="feature-status">
                  Coming Soon
                </span>
              )}

              <h3>{card.title}</h3>
              <p>{card.description}</p>

              {card.path && (
                <button
                  className="card-action"
                  onClick={() => navigate(card.path)}
                >
                  {card.action}
                  <ArrowUpRight size={16} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </DashboardLayout>
  );
}

export default PatientDashboard;
