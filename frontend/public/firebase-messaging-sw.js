/* Public Firebase web configuration only; service-account credentials stay on server. */
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');
firebase.initializeApp(Object.fromEntries(new URL(self.location.href).searchParams));
firebase.messaging();
