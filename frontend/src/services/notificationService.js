
import {
  getToken,
  onMessage
} from "firebase/messaging";

import {
  getFirebaseMessaging,
  firebaseVapidKey
} from "../firebase";

import api from "./api";

// Register the browser's Firebase device token with FastAPI.
export const registerDeviceToken = async () => {
  try {
    if (!("Notification" in window)) {
      throw new Error("This browser does not support notifications.");
    }

    if (!firebaseVapidKey) {
      throw new Error("Firebase VAPID key is missing.");
    }

    const permission = await Notification.requestPermission();

    if (permission !== "granted") {
      return {
        success: false,
        message: "Notification permission was not granted."
      };
    }

    const messaging = await getFirebaseMessaging();

    if (!messaging) {
      throw new Error("Firebase messaging is not supported.");
    }

    const serviceWorkerRegistration =
      await navigator.serviceWorker.register(
        "/firebase-messaging-sw.js"
      );

    const currentToken = await getToken(messaging, {
      vapidKey: firebaseVapidKey,
      serviceWorkerRegistration
    });

    if (!currentToken) {
      throw new Error("Firebase did not generate a device token.");
    }

    const response = await api.post(
      "/notifications/device-token",
      { token: currentToken }
    );

    return {
      success: true,
      message: response.data.message
    };

  } catch (error) {
    console.error("FCM registration error:", error);

    return {
      success: false,
      message:
        error.response?.data?.detail ||
        error.message ||
        "Unable to register device token."
    };
  }
};

// Listen for notifications while the PillSync page is open.
export const listenForForegroundMessages = async (callback) => {
  try {
    const messaging = await getFirebaseMessaging();

    if (!messaging) {
      return null;
    }

    return onMessage(messaging, callback);

  } catch (error) {
    console.error("Foreground messaging error:", error);
    return null;
  }
};

// Deactivate the registered device token on the backend.
export const deactivateDeviceToken = async (deviceToken) => {
  try {
    const response = await api.delete(
      "/notifications/device-token",
      {
        data: { token: deviceToken }
      }
    );

    return response.data;

  } catch (error) {
    console.error("FCM token deactivation error:", error);
    throw error;
  }
};


// Get Firebase device registration status from the backend.
export const getDeviceTokenStatus = async () => {
  const response = await api.get(
    "/notifications/device-token/status"
  );

  return response.data;
};
