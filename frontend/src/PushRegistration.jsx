import API_BASE_URL from './apiConfig'
import { useRef, useState } from "react";
import { register, onRegistered } from "firebase/messaging";
import { getFirebaseMessaging, vapidKey } from "./firebase";

export default function PushRegistration() {
  const [message, setMessage] = useState("");
  const unsubscribe = useRef(null);

  async function enableNotifications() {
    try {
      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        setMessage("Notification permission not granted.");
        return;
      }

      const messaging = await getFirebaseMessaging();

      if (!messaging) {
        setMessage("Firebase Messaging is not supported.");
        return;
      }

      const registration =
        await navigator.serviceWorker.register("/firebase-messaging-sw.js");

      await navigator.serviceWorker.ready;

      if (unsubscribe.current) {
        unsubscribe.current();
      }

      unsubscribe.current = onRegistered(messaging, async (fid) => {
        try {
          const accessToken = localStorage.getItem("access_token");

          if (!accessToken) {
            throw new Error("Please log in again.");
          }

          const response = await fetch(
            (API_BASE_URL + "/device-tokens/"),
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ token: fid }),
            }
          );

          if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.detail || `HTTP ${response.status}`);
          }

          setMessage("Firebase registration and backend saving successful.");
        } catch (error) {
          setMessage(`Backend saving error: ${error.message}`);
        }
      });

      setMessage("Waiting for Firebase registration...");

      await register(messaging, {
        vapidKey,
        serviceWorkerRegistration: registration,
      });
    } catch (error) {
      setMessage(`Firebase error: ${error.message}`);
    }
  }

  return (
    <div>
      <button type="button" onClick={enableNotifications}>
        Enable Push Notifications
      </button>
      <p>{message}</p>
    </div>
  );
}
