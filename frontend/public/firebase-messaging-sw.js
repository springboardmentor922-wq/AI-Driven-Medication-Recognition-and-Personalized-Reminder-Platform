
importScripts(
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"
);
importScripts(
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js"
);

firebase.initializeApp({
  apiKey: "AIzaSyC6ZEoo2bWDHSwXyuAP9oLO-71TbiJVOu4",
  authDomain: "pillsync-d9a9d.firebaseapp.com",
  projectId: "pillsync-d9a9d",
  storageBucket: "pillsync-d9a9d.firebasestorage.app",
  messagingSenderId: "766628206019",
  appId: "1:766628206019:web:5b333b4d313a1d62a9d976"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "PillSync Reminder";

  const options = {
    body: payload.notification?.body || "You have a medication reminder.",
    icon: "/vite.svg",
    data: payload.data || {}
  };

  self.registration.showNotification(title, options);
});
