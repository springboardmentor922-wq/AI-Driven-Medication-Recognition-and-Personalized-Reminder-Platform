import axios from "axios";
import { useState, useEffect, useCallback, useRef } from "react";

const authCfg = (u) => ({ headers: { Authorization: `Bearer ${u.access_token}` } });
const errMsg = (e, fallback) => (typeof e?.response?.data?.detail === "string" ? e.response.data.detail : fallback);
const shortDate = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const canNotify = () => typeof Notification !== "undefined";

async function showBrowserAlert(title, body, dose) {
  if (!canNotify() || Notification.permission !== "granted") return;
  try {
    if ("serviceWorker" in navigator) {
      await navigator.serviceWorker.register("/sw.js");
      const worker = await navigator.serviceWorker.ready;
      await worker.showNotification(title, {
        body,
        data: dose,
        tag: dose?.key,
        requireInteraction: true,
        actions: dose ? [{ action: "taken", title: "Taken" }, { action: "snooze", title: "Snooze 10 min" }] : [],
      });
    } else {
      new Notification(title, { body });
    }
  } catch {
    try {
      new Notification(title, { body });
    } catch {
      /* the in-app pop-up still shows */
    }
  }
}

/* ---------- Pop-up shown when a dose is due, with Snooze ---------- */
export function ReminderCenter({ api, user, toast, onChange, refreshKey }) {
  const [due, setDue] = useState([]);
  const [snoozed, setSnoozed] = useState([]);
  const [hidden, setHidden] = useState([]);
  const alerted = useRef(new Set());
  const [phone, setPhone] = useState("");

  // number saved in notification settings; re-read whenever a new dose appears
  useEffect(() => {
    axios.get(`${api}/notifications/preferences`, authCfg(user))
      .then((r) => setPhone(r.data.phone_in_use || r.data.phone || ""))
      .catch(() => {});
  }, [api, user, due.length]);

  // opens the device's messaging app; the person still presses Send
  const smsLink = (d) =>
    `sms:${phone.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(`PillSync reminder: take ${d.name} (${d.dosage}) at ${d.scheduled_time}.`)}`;

  const poll = useCallback(async () => {
    try {
      const res = await axios.get(`${api}/reminders/due`, authCfg(user));
      setDue(res.data.due);
      setSnoozed(res.data.snoozed);
      const allowed = localStorage.getItem("pillsync_browser_alerts") !== "off";
      res.data.due.forEach((d) => {
        if (alerted.current.has(d.key)) return;
        alerted.current.add(d.key);
        // remember across page reloads so one dose does not alert twice
        const seenKey = `pillsync_alerted_${d.key}`;
        if (localStorage.getItem(seenKey)) return;
        localStorage.setItem(seenKey, "1");
        if (allowed) showBrowserAlert("PillSync reminder", `Time to take ${d.name} (${d.dosage}) · ${d.scheduled_time}`, d);
      });
    } catch {
      /* backend unreachable: try again on the next poll */
    }
  }, [api, user]);

  useEffect(() => {
    poll();
    const timer = setInterval(poll, 20000);
    return () => clearInterval(timer);
  }, [poll, refreshKey]);

  const mark = useCallback(async (dose, status) => {
    try {
      await axios.patch(`${api}/medications/${dose.medication_id}/status`, { status, schedule_id: dose.schedule_id }, authCfg(user));
      toast(status === "Taken" ? `${dose.name} marked as Taken` : `${dose.name} marked as Missed`, status === "Taken" ? "success" : "error");
      onChange();
      poll();
    } catch (e) {
      toast(errMsg(e, "Failed to update status"), "error");
    }
  }, [api, user, toast, onChange, poll]);

  const snooze = useCallback(async (dose, minutes) => {
    try {
      const res = await axios.post(`${api}/reminders/snooze`,
        { medication_id: dose.medication_id, schedule_id: dose.schedule_id, minutes }, authCfg(user));
      toast(`Snoozed. ${dose.name} again at ${res.data.until}`);
      poll();
    } catch (e) {
      toast(errMsg(e, "Could not snooze"), "error");
    }
  }, [api, user, toast, poll]);

  // Buttons pressed on the browser notification itself
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event) => {
      const { type, action, dose } = event.data || {};
      if (type !== "pillsync-reminder" || !dose) return;
      if (action === "taken") mark(dose, "Taken");
      if (action === "snooze") snooze(dose, 10);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [mark, snooze]);

  const visible = due.filter((d) => !hidden.includes(d.key));

  return (
    <>
      {visible.length > 0 && (
        <div className="reminder-overlay">
          <div className="card reminder-pop" role="alertdialog" aria-label="Medicine reminder">
            <h2>Time for your medicine</h2>
            {visible.map((d) => (
              <div key={d.key} className="reminder-pop-item">
                <strong>{d.scheduled_time} — {d.name} ({d.dosage})</strong>
                <div className="row-sub">{d.tablets_per_dose} tablet{d.tablets_per_dose === 1 ? "" : "s"} · {d.instructions}</div>
                <div className="snooze-row">
                  <button type="button" className="btn-pill-taken done" onClick={() => mark(d, "Taken")}>Taken</button>
                  <button type="button" className="btn-pill-missed" onClick={() => mark(d, "Missed")}>Skip</button>
                  <a className="chip" href={smsLink(d)}>Send SMS</a>
                </div>
                {d.snoozes_left > 0 ? (
                  <div className="snooze-row">
                    <span className="row-sub">Snooze:</span>
                    {[5, 10, 15, 30].map((m) => (
                      <button key={m} type="button" className="chip" onClick={() => snooze(d, m)}>{m} min</button>
                    ))}
                  </div>
                ) : (
                  <div className="row-sub">No snoozes left for this dose.</div>
                )}
              </div>
            ))}
            <button type="button" className="btn-pill-skip" onClick={() => setHidden([...hidden, ...visible.map((d) => d.key)])}>Close</button>
          </div>
        </div>
      )}
      {snoozed.length > 0 && (
        <div className="snoozed-strip">
          {snoozed.map((d) => <span key={d.key}>⏰ {d.name} snoozed until {d.snoozed_until}</span>)}
        </div>
      )}
    </>
  );
}

/* ---------- Email / SMS / browser settings ---------- */
export function NotificationSettings({ api, user, toast }) {
  const [prefs, setPrefs] = useState(null);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState("");
  const [perm, setPerm] = useState(canNotify() ? Notification.permission : "unsupported");
  const [browserOn, setBrowserOn] = useState(localStorage.getItem("pillsync_browser_alerts") !== "off");

  const loadLog = useCallback(() => {
    axios.get(`${api}/notifications/log`, authCfg(user)).then((r) => setLog(r.data)).catch(() => {});
  }, [api, user]);

  useEffect(() => {
    axios.get(`${api}/notifications/preferences`, authCfg(user))
      .then((r) => setPrefs(r.data))
      .catch(() => toast("Could not load notification settings", "error"));
    loadLog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, user, loadLog]);

  const save = async (change) => {
    const previous = prefs;
    const next = { ...prefs, ...change };
    setPrefs(next);
    try {
      const res = await axios.put(`${api}/notifications/preferences`,
        { email_enabled: next.email_enabled, sms_enabled: next.sms_enabled, phone: next.phone }, authCfg(user));
      setPrefs(res.data);
      toast("Notification settings saved");
    } catch (e) {
      setPrefs(previous);
      toast(errMsg(e, "Could not save settings"), "error");
    }
  };

  const test = async (channel) => {
    setBusy(channel);
    try {
      const res = await axios.post(`${api}/notifications/test`, { channel }, authCfg(user));
      toast(`Test ${channel === "sms" ? "SMS" : "email"} sent to ${res.data.to}`);
    } catch (e) {
      toast(errMsg(e, "Test failed"), "error");
    }
    setBusy("");
    loadLog();
  };

  const enableBrowser = async () => setPerm(await Notification.requestPermission());
  const toggleBrowser = (on) => {
    setBrowserOn(on);
    localStorage.setItem("pillsync_browser_alerts", on ? "on" : "off");
  };

  if (!prefs) return null;
  const forCarer = user.role === "caregiver";

  return (
    <div className="card">
      <h2>Delivery channels</h2>
      <div className="row-sub">
        {forCarer ? "Alerts when a patient misses a dose or needs a refill." : "Dose reminders and refill alerts. Email and SMS arrive even when PillSync is closed."}
      </div>

      <div className="channel-row">
        <div className="channel-info">
          <strong>Email</strong>
          <div className="row-sub">{prefs.email_configured ? `Sent to ${prefs.email}` : "Not set up on the server yet (SMTP settings in .env)."}</div>
        </div>
        <div className="reminder-actions">
          <label className="check-row" style={{ margin: 0 }}>
            <input type="checkbox" checked={prefs.email_enabled} onChange={(e) => save({ email_enabled: e.target.checked })} /> On
          </label>
          <button type="button" className="btn-pill-edit" disabled={!prefs.email_configured || busy === "email"} onClick={() => test("email")}>
            {busy === "email" ? "Sending…" : "Send test"}
          </button>
        </div>
      </div>

      <div className="channel-row">
        <div className="channel-info">
          <strong>SMS</strong>
          <div className="row-sub">
            {!prefs.sms_configured ? "Not set up on the server yet (SMS settings in .env)."
              : prefs.phone_in_use ? `Sent to ${prefs.phone_in_use}` : "Add a phone number."}
          </div>
          <div className="phone-row">
            <input type="tel" value={prefs.phone} placeholder={prefs.phone_in_use || "98765 43210"} onChange={(e) => setPrefs({ ...prefs, phone: e.target.value })} />
            <button type="button" className="btn-pill-edit" onClick={() => save({})}>Save number</button>
          </div>
        </div>
        <div className="reminder-actions">
          <label className="check-row" style={{ margin: 0 }}>
            <input type="checkbox" checked={prefs.sms_enabled} onChange={(e) => save({ sms_enabled: e.target.checked })} /> On
          </label>
          <button type="button" className="btn-pill-edit" disabled={!prefs.sms_configured || busy === "sms"} onClick={() => test("sms")}>
            {busy === "sms" ? "Sending…" : "Send test"}
          </button>
        </div>
      </div>

      {!forCarer && (
        <div className="channel-row">
          <div className="channel-info">
            <strong>Browser notification</strong>
            <div className="row-sub">
              {perm === "granted" && "Pop-up with Taken and Snooze buttons (PillSync must be open in a tab)."}
              {perm === "default" && "Allow notifications so PillSync can alert you at dose time."}
              {perm === "denied" && "Blocked. Allow notifications for this site in your browser settings."}
              {perm === "unsupported" && "This browser doesn't support notifications."}
            </div>
          </div>
          <div className="reminder-actions">
            {perm === "default" && <button type="button" className="primary-btn" onClick={enableBrowser}>Enable</button>}
            {perm === "granted" && (
              <>
                <label className="check-row" style={{ margin: 0 }}>
                  <input type="checkbox" checked={browserOn} onChange={(e) => toggleBrowser(e.target.checked)} /> On
                </label>
                <button type="button" className="btn-pill-edit" onClick={() => showBrowserAlert("PillSync test", "Browser notifications are working.")}>Send test</button>
              </>
            )}
          </div>
        </div>
      )}

      {log.length > 0 && (
        <>
          <h3 className="section-title">Recent deliveries</h3>
          {log.map((l, i) => (
            <div key={i} className="reminder-row">
              <div>
                <strong>{l.subject}</strong>
                <div className="row-sub">
                  {l.channel === "sms" ? "SMS" : "Email"} · {new Date(l.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  {l.error && ` · ${l.error}`}
                </div>
              </div>
              <span className={`status-badge ${l.status === "sent" ? "taken" : l.status === "failed" ? "missed" : "pending"}`}>{l.status}</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

/* ---------- Refill prediction ---------- */
export function usePredictions(api, user, refreshKey) {
  const [byId, setById] = useState({});
  useEffect(() => {
    if (!user) return;
    axios.get(`${api}/medications/refill-predictions`, authCfg(user))
      .then((r) => setById(Object.fromEntries(r.data.predictions.map((p) => [p.medication_id, p]))))
      .catch(() => {});
  }, [api, user, refreshKey]);
  return byId;
}

export function RefillDetails({ p }) {
  if (!p || p.alert_level === "Completed") return null;
  return (
    <div className="refill-box">
      <div>{p.message}</div>
      <div className="row-sub">
        Uses {p.average_daily_consumption} tablet{p.average_daily_consumption === 1 ? "" : "s"} a day on average
        {p.recommended_refill_date && ` · buy by ${shortDate(p.recommended_refill_date)}`}
        {p.likely_runout_date && ` · at your recent pace, lasts until ${shortDate(p.likely_runout_date)}`}
      </div>
    </div>
  );
}