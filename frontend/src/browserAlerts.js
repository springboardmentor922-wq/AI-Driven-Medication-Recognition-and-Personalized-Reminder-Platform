// Browser alerts: work without Firebase. They show a system notification and play a short beep
// whenever a dose becomes due while PillSync is open in a tab (even in the background).
const KEY = 'pillsync_browser_alerts'

export const browserSupported = () => 'Notification' in window
export const browserEnabled = () => {
  try { return browserSupported() && Notification.permission === 'granted' && localStorage.getItem(KEY) !== 'off' } catch { return false }
}

export async function enableBrowserAlerts() {
  if (!browserSupported()) throw new Error('This browser does not support notifications.')
  const p = await Notification.requestPermission()
  if (p !== 'granted') throw new Error('Permission was not granted. Allow notifications for this site in the browser address bar.')
  try { localStorage.setItem(KEY, 'on') } catch { /* ignore */ }
  showAlert('PillSync alerts are on', 'You will see a pop-up like this when a dose is due.')
}

export function disableBrowserAlerts() {
  try { localStorage.setItem(KEY, 'off') } catch { /* ignore */ }
}

export function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    const ctx = new Ctx()
    ;[0, 0.28].forEach((t) => {
      const o = ctx.createOscillator(); const g = ctx.createGain()
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination)
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.22)
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.25)
    })
  } catch { /* sound is optional */ }
}

export function showAlert(title, body) {
  if (!browserEnabled() && Notification.permission !== 'granted') return
  try { new Notification(title, { body, tag: title }) } catch { /* some mobile browsers need a service worker */ }
}
