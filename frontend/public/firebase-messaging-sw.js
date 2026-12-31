/* Receives push messages while PillSync is closed or in the background.
   The Firebase config is passed in the URL by src/firebase.js when it registers this worker. */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js')

const p = new URL(self.location).searchParams
firebase.initializeApp({
  apiKey: p.get('apiKey'),
  authDomain: p.get('authDomain'),
  projectId: p.get('projectId'),
  messagingSenderId: p.get('messagingSenderId'),
  appId: p.get('appId'),
})
// With a "notification" payload the browser shows the message itself; this only keeps the worker alive.
firebase.messaging()
