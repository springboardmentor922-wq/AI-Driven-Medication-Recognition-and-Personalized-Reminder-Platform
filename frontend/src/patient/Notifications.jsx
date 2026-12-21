import ModuleHeader from "../components/ModuleHeader";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Bell,
  Check,
  CheckCheck,
  Clock,
  AlertTriangle,
  Pill,
  RefreshCw,
  BellRing,
  Inbox,
  AlertCircle,
  Smartphone,
  ShieldCheck,
  X,
} from "lucide-react";

import api from "../api/client";

import {
  enablePushNotifications,
  disablePushNotifications,
  listenForForegroundMessages,
  isPushDeviceRegistered,
} from "../services/pushNotifications";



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
    "Your medicine"
  );
}

function formatDate(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString();
}

function getReadStorageKey() {
  try {
    const user = JSON.parse(
      localStorage.getItem("pillsync_user") || "{}"
    );

    return `pillsync_notification_reads_${user.id || "current"}`;
  } catch {
    return "pillsync_notification_reads_current";
  }
}

function getStoredReads() {
  try {
    return JSON.parse(
      localStorage.getItem(getReadStorageKey()) || "[]"
    );
  } catch {
    return [];
  }
}

function mapServerNotification(item) {
  const typeMap = {
    medicine_reminder: {
      type: "reminder",
      icon: Clock,
    },
    missed_dose: {
      type: "warning",
      icon: AlertTriangle,
    },
    snoozed_reminder: {
      type: "reminder",
      icon: Clock,
    },
    schedule_update: {
      type: "reminder",
      icon: Bell,
    },
    dose_taken: {
      type: "stock",
      icon: Check,
    },
    caregiver_alert: {
      type: "warning",
      icon: AlertTriangle,
    },
  };

  const appearance =
    typeMap[item.notification_type] || {
      type: "reminder",
      icon: Bell,
    };

  return {
    id: `server-${item.id}`,
    serverId: item.id,
    source: "server",
    type: appearance.type,
    title: item.title,
    message: item.message,
    date: item.created_at,
    displayDate: formatDate(item.created_at),
    icon: appearance.icon,
    isRead: item.is_read,
  };
}
function getCurrentUserId() {
  try {
    const user = JSON.parse(
      localStorage.getItem("pillsync_user") || "{}"
    );

    return user.id || null;
  } catch {
    return null;
  }
}
export default function Notifications() {
  const [medicines, setMedicines] = useState([]);
  const [doses, setDoses] = useState([]);
  const [serverNotifications, setServerNotifications] =
    useState([]);

  const [readIds, setReadIds] = useState(getStoredReads);

  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushStatusLoading, setPushStatusLoading] = useState(true);

  const [pushLoading, setPushLoading] = useState(false);
  const [showPushModal, setShowPushModal] = useState(false);

  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");

  const [profile, setProfile] = useState({
    email: "",
    phone_number: "",
  });

  const [pushSuccess, setPushSuccess] = useState("");

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        medicineResponse,
        doseResponse,
        notificationResponse,
      ] = await Promise.all([
        api.get("/medicines/"),
        api.get("/doses/today/"),
        api.get("/notifications/"),
      ]);

      setMedicines(extractList(medicineResponse.data));
      setDoses(extractList(doseResponse.data));

      setServerNotifications(
        Array.isArray(notificationResponse.data?.notifications)
          ? notificationResponse.data.notifications.map(
              mapServerNotification
            )
          : []
      );
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load notifications. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

useEffect(() => {
  let unsubscribe;

  listenForForegroundMessages((payload) => {
    const title =
      payload.notification?.title || "PillSync";

    const body =
      payload.notification?.body ||
      "You have a new notification.";

    // Display a native browser notification
    // when PillSync is open in the foreground.
    if (
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      const browserNotification = new Notification(title, {
        body,
        tag: `pillsync-${payload.data?.notification_id || Date.now()}`,
      });

      browserNotification.onclick = () => {
        window.focus();
        browserNotification.close();
      };
    }

    // Refresh the notification centre.
    setPushSuccess(`${title}: ${body}`);

    loadNotifications();
  })
    .then((unsubscribeFunction) => {
      unsubscribe = unsubscribeFunction;
    })
    .catch((err) => {
      console.warn(
        "Foreground notification listener unavailable:",
        err.message
      );
    });

  return () => {
    if (unsubscribe) unsubscribe();
  };
}, [loadNotifications]);

const currentUserId = getCurrentUserId();

const refreshPushStatus = useCallback(async () => {
  setPushStatusLoading(true);

  try {
    const registered = await isPushDeviceRegistered();
    setPushEnabled(registered);
  } catch (err) {
    console.error(
      "Unable to check push registration:",
      err
    );

    setPushEnabled(false);
  } finally {
    setPushStatusLoading(false);
  }
}, [currentUserId]);

useEffect(() => {
  refreshPushStatus();
}, [refreshPushStatus]);
  const localNotifications = useMemo(() => {
    const items = [];

    doses.forEach((dose) => {
      const medicineName = getMedicineName(dose);
      const dueTime = formatDate(dose.due_at);

      if (dose.status === "pending") {
        items.push({
          id: `dose-pending-${dose.id}`,
          source: "local",
          type: "reminder",
          title: "Medication dose pending",
          message: `${medicineName} is awaiting your dose confirmation.`,
          date: dose.due_at,
          displayDate: dueTime,
          icon: Clock,
          priority: 1,
        });
      }

      if (dose.status === "skipped") {
        items.push({
          id: `dose-skipped-${dose.id}`,
          source: "local",
          type: "warning",
          title: "Dose marked as skipped",
          message: `${medicineName} was marked as skipped.`,
          date: dose.logged_at || dose.due_at,
          displayDate: formatDate(
            dose.logged_at || dose.due_at
          ),
          icon: AlertTriangle,
          priority: 2,
        });
      }
    });

    medicines.forEach((medicine) => {
      const stock = Number(medicine.stock_quantity ?? 0);

      if (
        medicine.is_active !== false &&
        stock <= 5
      ) {
        items.push({
          id: `medicine-stock-${medicine.id}`,
          source: "local",
          type: "stock",
          title:
            stock === 0
              ? "Medicine out of stock"
              : "Low medicine stock",
          message:
            stock === 0
              ? `${medicine.name} has no remaining stock.`
              : `${medicine.name} has only ${stock} unit(s) remaining.`,
          date: medicine.created_at,
          displayDate:
            stock === 0
              ? "Stock quantity: 0"
              : `Remaining stock: ${stock}`,
          icon: Pill,
          priority: 0,
        });
      }
    });

    return items;
  }, [medicines, doses]);

  const notifications = useMemo(() => {
    const localItems = localNotifications.map((item) => ({
      ...item,
      isRead: readIds.includes(item.id),
    }));

    return [
      ...serverNotifications,
      ...localItems,
    ].sort(
      (a, b) =>
        new Date(b.date || 0).getTime() -
        new Date(a.date || 0).getTime()
    );
  }, [serverNotifications, localNotifications, readIds]);

  const isNotificationRead = (item) =>
    item.source === "server"
      ? item.isRead
      : readIds.includes(item.id);

  const unreadCount = notifications.filter(
    (item) => !isNotificationRead(item)
  ).length;

  const visibleNotifications = notifications.filter((item) => {
    const isRead = isNotificationRead(item);

    if (filter === "unread") return !isRead;
    if (filter === "read") return isRead;

    return true;
  });

  const saveReadIds = (nextIds) => {
    setReadIds(nextIds);

    try {
      localStorage.setItem(
        getReadStorageKey(),
        JSON.stringify(nextIds)
      );
    } catch {
      setError(
        "Unable to save notification read status in this browser."
      );
    }
  };

  const markAsRead = async (item) => {
    if (isNotificationRead(item)) return;

    if (item.source === "server") {
      try {
        await api.patch(
          `/notifications/${item.serverId}/read/`
        );

        setServerNotifications((previous) =>
          previous.map((notification) =>
            notification.serverId === item.serverId
              ? { ...notification, isRead: true }
              : notification
          )
        );
      } catch {
        setError("Unable to update notification read status.");
      }

      return;
    }

    saveReadIds([...readIds, item.id]);
  };

  const markAllAsRead = async () => {
    try {
      await api.post("/notifications/read-all/");

      setServerNotifications((previous) =>
        previous.map((item) => ({
          ...item,
          isRead: true,
        }))
      );

      saveReadIds([
        ...new Set([
          ...readIds,
          ...localNotifications.map((item) => item.id),
        ]),
      ]);
    } catch {
      setError("Unable to mark all notifications as read.");
    }
  };

  const openPushModal = async () => {
    setProfileError("");
    setPushSuccess("");
    setShowPushModal(true);
    setProfileLoading(true);

    try {
      const response = await api.get("/profile/me/");

      const profileData =
        response.data?.profile || response.data || {};

      setProfile({
        email: profileData.email || "",
        phone_number: profileData.phone_number || "",
      });
    } catch (err) {
      setProfileError(
        err.response?.data?.detail ||
          "Unable to load your profile details."
      );
    } finally {
      setProfileLoading(false);
    }
  };

  const handleEnablePush = async () => {
    setPushLoading(true);
    setProfileError("");
    setPushSuccess("");

    try {
      if (profile.phone_number.trim()) {
        await api.patch("/profile/me/", {
          phone_number: profile.phone_number.trim(),
        });
      }

      await enablePushNotifications();

      await refreshPushStatus();
      setShowPushModal(false);
      setPushSuccess(
        "Push notifications have been enabled successfully!"
      );

      await loadNotifications();
    } catch (err) {
      setProfileError(
        err.response?.data?.detail ||
          err.message ||
          "Unable to enable push notifications."
      );
    } finally {
      setPushLoading(false);
    }
  };

  const handleDisablePush = async () => {
  setPushLoading(true);
  setError("");

  try {
    await disablePushNotifications();

    setPushEnabled(false);

    setPushSuccess(
      "Push notifications have been disabled on this device."
    );
  } catch (err) {
    console.error("Push disable failed:", err);

    setError(
      err.response?.data?.detail ||
        err.message ||
        "Unable to disable push notifications."
    );

    await refreshPushStatus();
  } finally {
    setPushLoading(false);
  }
};

  if (loading) {
    return (
      <section className="dashboard-content">
        <div className="notifications-loading">
          <RefreshCw
            className="notifications-spin"
            size={25}
          />
          <p>Loading your notifications...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="dashboard-content">
      <ModuleHeader
  badge="PATIENT WORKSPACE"
  title="Notifications"
  description="Stay updated about your medication activity, dose reminders, and medicine stock alerts."
  icon={BellRing}
  actions={
    <button
      type="button"
      className="refresh-button"
      onClick={loadNotifications}
      disabled={loading}
    >
      <RefreshCw size={16} />
      Refresh
    </button>
  }
/>

      {error && (
        <div className="notifications-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={loadNotifications}>
            Retry
          </button>
        </div>
      )}

      {pushSuccess && (
        <div className="notifications-success">
          <ShieldCheck size={18} />
          <span>{pushSuccess}</span>
          <button
            type="button"
            onClick={() => setPushSuccess("")}
            aria-label="Dismiss message"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="dashboard-panel notifications-push-panel">
        <div className="notifications-push-icon">
          <Smartphone size={23} />
        </div>

        <div className="notifications-push-content">
          <h3>
            {pushEnabled
              ? "Push notifications enabled"
              : "Enable push notifications"}
          </h3>

          <p>
            {pushStatusLoading
  ? "Checking your account's device registration..."
  : pushEnabled
    ? "This browser is registered to your PillSync account. You can disable push notifications below."
    : "This browser is not registered to your PillSync account. Enable push notifications to receive medication reminders and alerts."}
          </p>
        </div>

        
{pushStatusLoading ? (
  <button
    type="button"
    className="secondary-button"
    disabled
  >
    Checking...
  </button>
) : pushEnabled ? (
  <button
    type="button"
    className="secondary-button"
    onClick={handleDisablePush}
    disabled={pushLoading}
  >
    {pushLoading ? "Please wait..." : "Disable"}
  </button>
) : (
  <button
    type="button"
    className="primary-button"
    onClick={openPushModal}
  >
    <BellRing size={16} />
    Enable Push Notifications
  </button>
)}
      </div>

      <div className="dashboard-panel notifications-overview">
        <div className="notifications-overview-icon">
          <BellRing size={25} />
        </div>

        <div>
          <span>Unread notifications</span>
          <h2>{unreadCount}</h2>
          <p>
            You have {notifications.length} notification(s)
            in your notification centre.
          </p>
        </div>

        <button
          className="secondary-button"
          onClick={markAllAsRead}
          disabled={unreadCount === 0}
        >
          <CheckCheck size={16} />
          Mark all as read
        </button>
      </div>

      <div className="notifications-toolbar">
        <div className="notifications-filters">
          {[
            { value: "all", label: "All" },
            { value: "unread", label: "Unread" },
            { value: "read", label: "Read" },
          ].map((item) => (
            <button
              key={item.value}
              className={
                filter === item.value
                  ? "notification-filter active"
                  : "notification-filter"
              }
              onClick={() => setFilter(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="notifications-list">
        {visibleNotifications.length === 0 ? (
          <div className="dashboard-panel notifications-empty">
            <Inbox size={42} />

            <h3>
              {filter === "unread"
                ? "You're all caught up!"
                : filter === "read"
                  ? "No read notifications"
                  : "No notifications yet"}
            </h3>

            <p>
              {filter === "unread"
                ? "There are no unread notifications."
                : "Medication reminders and stock alerts will appear here when applicable."}
            </p>
          </div>
        ) : (
          visibleNotifications.map((item) => {
            const Icon = item.icon;
            const isRead = isNotificationRead(item);

            return (
              <article
                className={`dashboard-panel notification-card ${
                  isRead ? "is-read" : "is-unread"
                }`}
                key={item.id}
              >
                <div
                  className={`notification-icon ${item.type}`}
                >
                  <Icon size={21} />
                </div>

                <div className="notification-content">
                  <div className="notification-title-row">
                    <h3>{item.title}</h3>

                    {!isRead && (
                      <span className="notification-unread-dot" />
                    )}
                  </div>

                  <p>{item.message}</p>

                  <span className="notification-date">
                    {item.displayDate ||
                      "Current medication record"}
                  </span>
                </div>

                <button
                  className="notification-read-button"
                  onClick={() => markAsRead(item)}
                  title={
                    isRead
                      ? "Already read"
                      : "Mark as read"
                  }
                  disabled={isRead}
                >
                  {isRead ? (
                    <CheckCheck size={17} />
                  ) : (
                    <Check size={18} />
                  )}

                  <span>
                    {isRead ? "Read" : "Mark read"}
                  </span>
                </button>
              </article>
            );
          })
        )}
      </div>

      <p className="notifications-disclaimer">
        Push notifications require browser permission. Medication
        alerts and notification history are managed through your
        PillSync account. Browser notification permission is
        specific to this device and browser.
      </p>

      {showPushModal && (
        <div
          className="push-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowPushModal(false);
            }
          }}
        >
          <div
            className="push-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="push-modal-title"
          >
            <div className="push-modal-header">
              <div className="push-modal-icon">
                <BellRing size={23} />
              </div>

              <button
                type="button"
                className="push-modal-close"
                onClick={() => setShowPushModal(false)}
                aria-label="Close popup"
              >
                <X size={19} />
              </button>
            </div>

            <h2 id="push-modal-title">
              Enable PillSync Notifications
            </h2>

            <p className="push-modal-description">
              Confirm your account details before enabling
              notifications on this device.
            </p>

            {profileLoading ? (
              <div className="push-modal-loading">
                <RefreshCw
                  size={20}
                  className="notifications-spin"
                />
                Loading profile details...
              </div>
            ) : (
              <>
                <div className="push-form-group">
                  <label htmlFor="push-email">
                    Email address
                  </label>

                  <input
                    id="push-email"
                    type="email"
                    value={profile.email}
                    readOnly
                    disabled
                  />

                  <small>
                    This is your PillSync account email.
                  </small>
                </div>

                <div className="push-form-group">
                  <label htmlFor="push-phone">
                    Mobile number
                  </label>

                  <input
                    id="push-phone"
                    type="tel"
                    value={profile.phone_number}
                    onChange={(event) =>
                      setProfile((previous) => ({
                        ...previous,
                        phone_number: event.target.value,
                      }))
                    }
                    placeholder="Enter your mobile number"
                  />
                </div>

                <div className="push-modal-note">
                  <ShieldCheck size={17} />

                  <span>
                    Your browser will ask permission to show
                    notifications. Your FCM device token will
                    be registered with your PillSync account.
                  </span>
                </div>

                {profileError && (
                  <div className="push-modal-error">
                    <AlertCircle size={16} />
                    {profileError}
                  </div>
                )}

                <div className="push-modal-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setShowPushModal(false)}
                    disabled={pushLoading}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="primary-button"
                    onClick={handleEnablePush}
                    disabled={pushLoading}
                  >
                    {pushLoading
                      ? "Enabling..."
                      : "Confirm & Enable"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
