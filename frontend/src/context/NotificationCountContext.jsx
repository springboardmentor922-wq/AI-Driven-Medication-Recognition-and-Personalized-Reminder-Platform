
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from "react";

import { useLocation } from "react-router-dom";
import api from "../api/client";

const NotificationCountContext = createContext(null);

export function NotificationCountProvider({ children }) {
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();

  const refreshUnreadCount = useCallback(async () => {
    const accessToken = localStorage.getItem("pillsync_access");

    if (!accessToken) {
      setUnreadCount(0);
      return;
    }

    try {
      const response = await api.get("/notifications/");

      const count = Number(response.data?.unread_count);

      setUnreadCount(
        Number.isFinite(count) ? count : 0
      );

      console.log(
        "PillSync unread notification count:",
        count
      );
    } catch (error) {
      console.error(
        "Failed to load unread notification count:",
        error.response?.data || error.message
      );
    }
  }, []);

  useEffect(() => {
    // Refresh immediately after login/navigation.
    refreshUnreadCount();

    // Synchronize notifications created elsewhere.
    const interval = setInterval(
      refreshUnreadCount,
      30000
    );

    const handleNotificationUpdate = () => {
      refreshUnreadCount();
    };

    window.addEventListener(
      "pillsync:notifications-updated",
      handleNotificationUpdate
    );

    window.addEventListener(
      "pillsync:success",
      handleNotificationUpdate
    );

    window.addEventListener(
      "focus",
      handleNotificationUpdate
    );

    return () => {
      clearInterval(interval);

      window.removeEventListener(
        "pillsync:notifications-updated",
        handleNotificationUpdate
      );

      window.removeEventListener(
        "pillsync:success",
        handleNotificationUpdate
      );

      window.removeEventListener(
        "focus",
        handleNotificationUpdate
      );
    };
  }, [refreshUnreadCount, location.pathname]);

  return (
    <NotificationCountContext.Provider
      value={{
        unreadCount,
        refreshUnreadCount
      }}
    >
      {children}
    </NotificationCountContext.Provider>
  );
}

export function useNotificationCount() {
  const context = useContext(NotificationCountContext);

  if (!context) {
    throw new Error(
      "useNotificationCount must be used inside NotificationCountProvider."
    );
  }

  return context;
}
