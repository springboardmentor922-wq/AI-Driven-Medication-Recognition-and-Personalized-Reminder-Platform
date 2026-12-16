
import { useEffect, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  CircleAlert,
  Smartphone,
  Mail,
  CalendarDays,
  RefreshCw,
  Send,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";

import { getToken } from "firebase/messaging";
import {
  getFirebaseMessaging,
  firebaseVapidKey,
} from "../firebase";

import DashboardLayout from "../components/DashboardLayout";
import api from "../services/api";

import {
  registerDeviceToken,
  getDeviceTokenStatus,
  deactivateDeviceToken,
  listenForForegroundMessages,
} from "../services/notificationService";

export default function Notifications() {
  const [deviceStatus, setDeviceStatus] = useState({
    registered: false,
    active_devices: 0,
  });

  const [permission, setPermission] = useState(
    "Notification" in window ? Notification.permission : "unsupported"
  );

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [deviceToken, setDeviceToken] = useState(
    () => localStorage.getItem("pillsync_fcm_token") || ""
  );

  const fetchDeviceStatus = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getDeviceTokenStatus();
      setDeviceStatus(data);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load notification registration status."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeviceStatus();
  }, []);

  useEffect(() => {
  let unsubscribe = null;
  let cancelled = false;

  const startForegroundListener = async () => {
    const stopListening = await listenForForegroundMessages(
      async (payload) => {
        try {
          if (
            !("Notification" in window) ||
            Notification.permission !== "granted"
          ) {
            return;
          }

          const title =
            payload.notification?.title || "PillSync Reminder";

          const options = {
            body:
              payload.notification?.body ||
              "You have a medication reminder.",
            icon: "/favicon.ico",
            data: payload.data || {},
          };

          const registration =
            await navigator.serviceWorker.getRegistration();

          if (registration) {
            await registration.showNotification(title, options);
          } else {
            new Notification(title, options);
          }
        } catch (error) {
          console.error(
            "Unable to display foreground notification:",
            error
          );
        }
      }
    );

    if (cancelled) {
      stopListening?.();
    } else {
      unsubscribe = stopListening;
    }
  };

  startForegroundListener();

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
 }, []);

  const handleRegister = async () => {
    setActionLoading("register");
    setMessage("");
    setError("");

    try {
      const result = await registerDeviceToken();

      if (!result.success) {
        setError(result.message);
        return;
      }

      const messaging = await getFirebaseMessaging();

      const serviceWorkerRegistration =
        await navigator.serviceWorker.getRegistration(
          "/firebase-messaging-sw.js"
        );

      if (messaging && serviceWorkerRegistration) {
        const token = await getToken(messaging, {
          vapidKey: firebaseVapidKey,
          serviceWorkerRegistration,
        });

        if (token) {
          localStorage.setItem("pillsync_fcm_token", token);
          setDeviceToken(token);
        }
      }

      setPermission(
        "Notification" in window
          ? Notification.permission
          : "unsupported"
      );

      setMessage(result.message || "Device registered successfully.");

      await fetchDeviceStatus();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          err.message ||
          "Unable to register this device."
      );
    } finally {
      setActionLoading("");
    }
  };

  const handleTestNotification = async () => {
    setActionLoading("test");
    setMessage("");
    setError("");

    try {
      const response = await api.post("/notifications/test-push");

      setMessage(
        response.data.message ||
          "Test notification sent successfully."
      );
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to send test notification."
      );
    } finally {
      setActionLoading("");
    }
  };

  const handleDeactivate = async () => {
    if (!deviceToken) {
      setError(
        "This browser's device token is unavailable. Re-register the device before attempting deactivation."
      );
      return;
    }

    setActionLoading("deactivate");
    setMessage("");
    setError("");

    try {
      const response = await deactivateDeviceToken(deviceToken);

      localStorage.removeItem("pillsync_fcm_token");
      setDeviceToken("");

      setMessage(
        response.message || "Device registration deactivated."
      );

      await fetchDeviceStatus();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to deactivate this device."
      );
    } finally {
      setActionLoading("");
    }
  };

  const isBusy = actionLoading !== "";

  return (
    <DashboardLayout
      title="Notifications & Integrations"
      subtitle="Manage medication alerts and connected services."
    >
      <div className="notifications-page">
        {message && (
          <div className="notifications-alert success">
            <CheckCircle2 size={18} />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div className="notifications-alert error">
            <CircleAlert size={18} />
            <span>{error}</span>
          </div>
        )}

        <section className="notifications-section">
          <div className="notifications-section-heading">
            <div className="notifications-heading-icon">
              <BellRing size={22} />
            </div>

            <div>
              <h2>Push Notifications</h2>
              <p>
                Receive medication reminders directly in your browser.
              </p>
            </div>

            <span className="notifications-status active">
              Firebase
            </span>
          </div>

          <div className="notifications-device-card">
            <div className="notifications-device-icon">
              <Smartphone size={24} />
            </div>

            <div className="notifications-device-info">
              <h3>This Browser</h3>
              <p>
                {permission === "granted"
                  ? "Browser notification permission granted."
                  : permission === "denied"
                    ? "Browser notification permission blocked."
                    : permission === "unsupported"
                      ? "Notifications are not supported by this browser."
                      : "Browser notification permission not yet granted."}
              </p>
            </div>

            <span
              className={`notifications-status ${
                permission === "granted" ? "active" : "pending"
              }`}
            >
              {permission === "granted"
                ? "Permission granted"
                : permission === "denied"
                  ? "Blocked"
                  : permission === "unsupported"
                    ? "Unsupported"
                    : "Not enabled"}
            </span>
          </div>

          <div className="notifications-device-card">
            <div className="notifications-device-icon">
              <ShieldCheck size={24} />
            </div>

            <div className="notifications-device-info">
              <h3>Device Registration</h3>
              <p>
                {loading
                  ? "Checking registration..."
                  : `${deviceStatus.active_devices} active device(s) registered.`}
              </p>
            </div>

            <span
              className={`notifications-status ${
                deviceStatus.registered ? "active" : "pending"
              }`}
            >
              {loading
                ? "Checking"
                : deviceStatus.registered
                  ? "Registered"
                  : "Not registered"}
            </span>
          </div>

          <div className="notifications-actions">
            <button
              className="notifications-primary-button"
              onClick={handleRegister}
              disabled={
                isBusy || loading || permission === "unsupported"
              }
            >
              {actionLoading === "register" ? (
                <LoaderCircle
                  size={17}
                  className="notifications-spin"
                />
              ) : (
                <BellRing size={17} />
              )}
              Register This Device
            </button>

            <button
              className="notifications-secondary-button"
              onClick={handleTestNotification}
              disabled={
                isBusy || loading || !deviceStatus.registered
              }
            >
              {actionLoading === "test" ? (
                <LoaderCircle
                  size={17}
                  className="notifications-spin"
                />
              ) : (
                <Send size={17} />
              )}
              Send Test Notification
            </button>

            <button
              className="notifications-danger-button"
              onClick={handleDeactivate}
              disabled={isBusy || loading || !deviceToken}
            >
              {actionLoading === "deactivate" ? (
                <LoaderCircle
                  size={17}
                  className="notifications-spin"
                />
              ) : (
                <RefreshCw size={17} />
              )}
              Deactivate This Device
            </button>
          </div>

          <p className="notifications-note">
            Browser permission and Firebase device registration are
            separate settings. Blocking browser notifications may
            prevent visible alerts even when a device token is active.
          </p>
        </section>

        <section className="notifications-section">
          <div className="notifications-section-heading">
            <div className="notifications-heading-icon">
              <Mail size={22} />
            </div>

            <div>
              <h2>Gmail Integration</h2>
              <p>
                Receive medication reminders through email.
              </p>
            </div>

            <span className="notifications-status pending">
              Planned
            </span>
          </div>

          <div className="notifications-integration-content">
            <p>
              Gmail account authorization and automated medication
              reminder emails are planned for a future integration.
            </p>
          </div>
        </section>

        <section className="notifications-section">
          <div className="notifications-section-heading">
            <div className="notifications-heading-icon">
              <CalendarDays size={22} />
            </div>

            <div>
              <h2>Google Calendar</h2>
              <p>
                Synchronize medication schedules with your calendar.
              </p>
            </div>

            <span className="notifications-status pending">
              Planned
            </span>
          </div>

          <div className="notifications-integration-content">
            <p>
              Google account authorization, calendar event creation,
              and schedule synchronization are planned features.
            </p>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
