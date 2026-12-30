import { getApps, initializeApp } from "@firebase/app";
import { deleteToken, getMessaging, getToken, isSupported } from "@firebase/messaging";
import api from "./api.js";

const viteEnv = import.meta.env || {};
const firebaseConfig = {
  apiKey: viteEnv.VITE_FIREBASE_API_KEY,
  authDomain: viteEnv.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: viteEnv.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: viteEnv.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: viteEnv.VITE_FIREBASE_APP_ID,
};
const vapidKey = viteEnv.VITE_FIREBASE_VAPID_KEY;

export function isFirebaseClientConfigured() {
  return Boolean(
    firebaseConfig.apiKey
    && firebaseConfig.projectId
    && firebaseConfig.messagingSenderId
    && firebaseConfig.appId
    && vapidKey,
  );
}

function getFirebaseMessaging() {
  const app = getApps().find((item) => item.name === "pillsync-messaging")
    || initializeApp(firebaseConfig, "pillsync-messaging");
  return getMessaging(app);
}

export async function registerFirebaseDevice() {
  if (!isFirebaseClientConfigured() || !("Notification" in window) || Notification.permission !== "granted") {
    return false;
  }
  if (!("serviceWorker" in navigator) || !(await isSupported())) return false;

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  const token = await getToken(getFirebaseMessaging(), {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) return false;
  await api.post("/notifications/devices", { token });
  return true;
}

export async function unregisterFirebaseDevice() {
  if (!isFirebaseClientConfigured() || !("Notification" in window) || !(await isSupported())) return;

  const messaging = getFirebaseMessaging();
  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (token) await api.delete("/notifications/devices", { data: { token } });
  await deleteToken(messaging);
}
