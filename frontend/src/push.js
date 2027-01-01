import {initializeApp,getApps} from 'firebase/app';
import {getMessaging,getToken,deleteToken,isSupported} from 'firebase/messaging';
import {api} from './api';
const config={apiKey:import.meta.env.VITE_FIREBASE_API_KEY,authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID,messagingSenderId:import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,appId:import.meta.env.VITE_FIREBASE_APP_ID};
export async function enablePush(){
 if(!config.apiKey||!import.meta.env.VITE_FIREBASE_VAPID_KEY)throw new Error('Firebase web config is missing. See README.');
 if(!(await isSupported()))throw new Error('Push is unavailable on this browser.');
 if(await Notification.requestPermission()!=='granted')throw new Error('Notification permission not granted.');
 const app=getApps()[0]||initializeApp(config);
 const registration=await navigator.serviceWorker.register('/firebase-messaging-sw.js?'+new URLSearchParams(config));
 await navigator.serviceWorker.ready;
 const token=await getToken(getMessaging(app),{vapidKey:import.meta.env.VITE_FIREBASE_VAPID_KEY,serviceWorkerRegistration:registration});
 await api('/devices',{method:'POST',body:{token}}); sessionStorage.setItem('pillsync_device',token);
}
export async function disablePush(){
 const token=sessionStorage.getItem('pillsync_device');
 if(token){await api('/devices',{method:'DELETE',body:{token}});sessionStorage.removeItem('pillsync_device')}
 if(getApps().length && await isSupported()) await deleteToken(getMessaging(getApps()[0]));
}
