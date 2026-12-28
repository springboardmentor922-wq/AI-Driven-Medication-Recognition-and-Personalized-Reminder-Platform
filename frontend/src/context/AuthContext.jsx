
import {
  createContext,
  useContext,
  useState,
  useEffect,
} from "react";

import api from "../services/api";
import {
  getToken,
  deleteToken,
  onMessage,
} from "firebase/messaging";

import { getFirebaseMessaging, vapidKey } from "../firebase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore existing login session
  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem("access_token");

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.get("/auth/me");
        setUser(response.data);
      } catch (error) {
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  // Login
  const login = async (email, password) => {
    setLoading(true);

    try {
      const response = await api.post("/auth/login", {
        email,
        password,
      });

      const data = response.data;

      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);

      const userResponse = await api.get("/auth/me");
      setUser(userResponse.data);

      return { success: true };
    } catch (error) {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      setUser(null);

      const detail = error.response?.data?.detail;

      return {
        success: false,
        message:
          typeof detail === "string"
            ? detail
            : "Login failed. Please try again.",
      };
    } finally {
      setLoading(false);
    }
  };

  // Enable push notifications
  const enablePushNotifications = async () => {
    try {
      if (!user) {
        return {
          success: false,
          message: "Please log in first.",
        };
      }

      if (
        !("Notification" in window) ||
        !("serviceWorker" in navigator)
      ) {
        return {
          success: false,
          message: "Your browser does not support push notifications.",
        };
      }

      if (!vapidKey) {
        return {
          success: false,
          message: "Firebase VAPID key is missing.",
        };
      }

      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        return {
          success: false,
          message: "Notification permission was not granted.",
        };
      }

      const messaging = await getFirebaseMessaging();

      if (!messaging) {
        return {
          success: false,
          message: "Firebase messaging is not supported.",
        };
      }

      const registration = await navigator.serviceWorker.register(
        "/firebase-messaging-sw.js"
      );

      await navigator.serviceWorker.ready;

      // Get a fresh Firebase token.
      const firebaseToken = await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: registration,
      });

      if (!firebaseToken) {
        return {
          success: false,
          message: "Could not generate Firebase device token.",
        };
      }

      // Register token with backend.
      await api.post("/notifications/register-device", null, {
        params: { token: firebaseToken },
      });

      // Listen for notifications while the website is open.
      onMessage(messaging, (payload) => {
        console.log("Foreground notification received:", payload);

        const title =
          payload.notification?.title || "PillSync Reminder";

        const body =
          payload.notification?.body ||
          "You have a medication reminder.";

        if (Notification.permission === "granted") {
          new Notification(title, {
            body,
            icon: "/favicon.ico",
          });
        }
      });

      return {
        success: true,
        message: "Push notifications enabled successfully!",
      };
    } catch (error) {
      console.error("Push notification setup error:", error);

      return {
        success: false,
        message:
          error.response?.data?.detail ||
          error.message ||
          "Could not enable push notifications.",
      };
    }
  };

  // Logout
  const logout = async () => {
    const refreshToken = localStorage.getItem("refresh_token");

    try {
      if (refreshToken) {
        await api.post("/auth/logout", {
          refresh_token: refreshToken,
        });
      }
    } catch (error) {
      console.error("Logout request failed:", error);
    } finally {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        login,
        logout,
        loading,
        enablePushNotifications,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
