
importScripts(
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"
);

importScripts(
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js"
);

firebase.initializeApp({
  apiKey: "AIzaSyC1U-5-6uIt6mPOaq6k8j4kiKe09eAe7UM",
  authDomain: "pillsync-975ee.firebaseapp.com",
  projectId: "pillsync-975ee",
  storageBucket: "pillsync-975ee.firebasestorage.app",
  messagingSenderId: "978695801029",
  appId: "1:978695801029:web:02305e6c7a3cc47bed08ac",
});

firebase.messaging();

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  event.waitUntil(
    clients.openWindow("/app")
  );
});
