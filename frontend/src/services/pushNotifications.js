
import {
  deleteToken,
  getToken,
  onMessage,
} from "firebase/messaging";

import api from "../api/client";
import {
  getFirebaseMessaging,
  firebaseVapidKey,
} from "../firebase";

const SERVICE_WORKER_PATH = "/firebase-messaging-sw.js";

async function registerFirebaseServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    throw new Error(
      "Service workers are not supported in this browser."
    );
  }

  return navigator.serviceWorker.register(
    SERVICE_WORKER_PATH
  );
}

export async function isPushDeviceRegistered() {
  if (
    typeof Notification === "undefined" ||
    Notification.permission !== "granted"
  ) {
    return false;
  }

  const registration = await registerFirebaseServiceWorker();
  const messaging = await getFirebaseMessaging();

  const token = await getToken(messaging, {
    vapidKey: firebaseVapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    return false;
  }

  const response = await api.get(
    "/notifications/devices/status/",
    {
      params: { token },
    }
  );

  return response.data?.registered === true;
}

export async function enablePushNotifications() {
  if (!("Notification" in window)) {
    throw new Error(
      "This browser does not support notifications."
    );
  }

  if (!window.isSecureContext) {
    throw new Error(
      "Push notifications require HTTPS or localhost."
    );
  }

  if (!firebaseVapidKey) {
    throw new Error(
      "Firebase VAPID key is missing. Check frontend/.env."
    );
  }

  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    throw new Error(
      "Notification permission was not granted."
    );
  }

  const registration =
    await registerFirebaseServiceWorker();

  const messaging = await getFirebaseMessaging();

  const token = await getToken(messaging, {
    vapidKey: firebaseVapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    throw new Error(
      "Firebase could not generate a device token."
    );
  }

  const response = await api.post(
    "/notifications/devices/register/",
    {
      token,
      platform: "web",
    }
  );

  return {
    token,
    device: response.data.device,
  };
}

export async function disablePushNotifications() {
  const messaging = await getFirebaseMessaging();

  const registration =
    await registerFirebaseServiceWorker();

  const token = await getToken(messaging, {
    vapidKey: firebaseVapidKey,
    serviceWorkerRegistration: registration,
  });

  if (token) {
    await api.delete(
      "/notifications/devices/unregister/",
      {
        data: { token },
      }
    );
  }

  await deleteToken(messaging);

  return true;
}

export async function listenForForegroundMessages(callback) {
  const messaging = await getFirebaseMessaging();

  return onMessage(messaging, (payload) => {
    callback(payload);
  });
}
