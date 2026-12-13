
// Firebase Messaging service worker

importScripts(
  "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-compat.js"
);

importScripts(
  "https://www.gstatic.com/firebasejs/13.5.0/firebase-messaging-compat.js"
);

firebase.initializeApp({
  apiKey: "AIzaSyBy1Zk3iVByRvGFEM3xi7q_w10m9kDE50k",
  authDomain: "pillsync-a6699.firebaseapp.com",
  projectId: "pillsync-a6699",
  storageBucket: "pillsync-a6699.firebasestorage.app",
  messagingSenderId: "169064127762",
  appId: "1:169064127762:web:11c34d1ba673ae9f8467cb"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notificationTitle =
    payload.notification?.title || "PillSync Reminder";

  const notificationOptions = {
    body:
      payload.notification?.body ||
      "You have a medication reminder.",
    icon: "/favicon.ico",
    data: payload.data || {}
  };

  self.registration.showNotification(
    notificationTitle,
    notificationOptions
  );
});