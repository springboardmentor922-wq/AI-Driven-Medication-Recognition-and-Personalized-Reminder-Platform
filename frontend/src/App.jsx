import { CaregiverDashboard, AdminDashboard } from "./Dashboards";
import "./App.css";
import { ReminderCenter, NotificationSettings, RefillDetails, usePredictions } from "./Reminders";
import axios from "axios";
import { useState, useEffect } from "react";

const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const ICONS = {
  home: "M3 11l9-8 9 8M5 10v10h14V10",
  bell: "M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0",
  pill: "M10.5 20.5l10-10a4.95 4.95 0 00-7-7l-10 10a4.95 4.95 0 007 7zM8.5 8.5l7 7",
  clock: "M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  chat: "M4 4h16v12H8l-4 4z",
  scan: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
};
const Icon = ({ n }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={ICONS[n]} />
  </svg>
);
const NAV = [
  ["home", "Dashboard", "home"],
  ["reminders", "Active", "bell"],
  ["medicines", "My Medicines", "pill"],
  ["schedule", "Medicine Schedule", "clock"],
  ["scanner", "Prescription Scanner", "scan"],
  ["calendar", "Adherence & Reports", "calendar"],
  ["refill", "Refill Prediction", "pill"],
  ["notifications", "Notifications", "chat"],
];

const SLOTS = ["Morning", "Noon", "Night"];
const DEFAULT_SLOT_TIMES = {
  Morning: "08:00 AM",
  Noon: "12:30 PM",
  Night: "08:00 PM",
};

const FORMS = ["Tablet", "Capsule", "Syrup", "Drops", "Injection", "Inhaler", "Ointment"];
const unitOf = (f) => ({ Syrup: "ml", Drops: "drops", Injection: "units", Inhaler: "puffs", Capsule: "cap", Ointment: "application" }[f] || "tab");

const parseMins = (t) => {
  const m = /(\d+):(\d+)\s*(AM|PM)/i.exec(t || "");
  if (!m) return 0;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === "PM") h += 12;
  return h * 60 + Number(m[2]);
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const fmtISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayISO = () => fmtISO(new Date());
const addDays = (iso, n) => {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return fmtISO(d);
};
const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);

const parseFreq = (f) => {
  if (f === "alternate") return { type: "alternate", days: [] };
  if (f && f.startsWith("days:")) return { type: "days", days: f.slice(5).split(",").filter(Boolean).map(Number) };
  return { type: "daily", days: [] };
};
const buildFreq = (type, days) => (type === "days" ? `days:${[...days].sort((x, y) => x - y).join(",")}` : type);
const freqLabel = (m) => {
  const f = parseFreq(m.frequency);
  if (f.type === "alternate") return "Alternate days";
  if (f.type === "days") return f.days.length === 1 ? `Every ${WEEKDAYS_FULL[f.days[0]]}` : f.days.map((d) => WEEKDAYS[d]).join(", ");
  return "Every day";
};

const medSlots = (m) => {
  if (Array.isArray(m.schedules) && m.schedules.length > 0) {
    return m.schedules.map((s) => ({
      id: s.id,
      timeSlot: s.timeSlot || "Morning",
      scheduledTime: s.scheduledTime || DEFAULT_SLOT_TIMES[s.timeSlot] || "08:00 AM",
      tablets_per_dose: Math.max(1, Number(s.tablets_per_dose ?? m.tablets_per_dose ?? 1)),
    }));
  }
  return [
    {
      id: null,
      timeSlot: m.timeSlot || "Morning",
      scheduledTime: m.scheduledTime || "08:00 AM",
      tablets_per_dose: Math.max(1, Number(m.tablets_per_dose ?? 1)),
    },
  ];
};

const slotsSummary = (m) =>
  medSlots(m)
    .map((s) => `${s.timeSlot} (${s.scheduledTime}, ${s.tablets_per_dose} tab)`)
    .join(" · ");

const courseInfo = (m) => {
  if (!m.durationDays || !m.startDate) return { ongoing: true, completed: false };
  const day = daysBetween(m.startDate, todayISO()) + 1;
  const total = m.durationDays;
  return { ongoing: false, completed: day > total, day, total, left: total - day };
};
const endDateOf = (m) => {
  const d = new Date(m.startDate + "T00:00:00");
  d.setDate(d.getDate() + m.durationDays - 1);
  return d;
};

const isDueOn = (m, iso) => {
  if (m.startDate) {
    const day = daysBetween(m.startDate, iso) + 1;
    if (day < 1) return false;
    if (m.durationDays && day > m.durationDays) return false;
  }
  const f = parseFreq(m.frequency);
  if (f.type === "alternate") return m.startDate ? daysBetween(m.startDate, iso) % 2 === 0 : true;
  if (f.type === "days") return f.days.includes(new Date(iso + "T00:00:00").getDay());
  return true;
};

const countDoses = (m, fromISO, toISO) => {
  let n = 0;
  const slotsCount = Math.max(1, medSlots(m).length);
  const span = Math.min(daysBetween(fromISO, toISO), 4000);
  for (let i = 0; i <= span; i++) if (isDueOn(m, addDays(fromISO, i))) n += slotsCount;
  return n;
};

const effStatus = (m) => (m.statusDate === todayISO() ? m.status : "Pending");

const courseDays = (v, startISO) => {
  const n = Number(v.duration) || 0;
  if (n <= 0) return 0;
  if (v.unit === "weeks") return n * 7;
  if (v.unit === "months" || v.unit === "years") {
    const d = new Date(startISO + "T00:00:00");
    d.setMonth(d.getMonth() + (v.unit === "years" ? n * 12 : n));
    return Math.max(1, daysBetween(startISO, fmtISO(d)));
  }
  return n;
};

const activeSlotsFromForm = (v) => {
  const selected = v.selectedSlots && v.selectedSlots.length > 0 ? v.selectedSlots : ["Morning"];
  return SLOTS.filter((slot) => selected.includes(slot)).map((slot) => {
    const cfg = v.slotConfigs?.[slot] || {};
    return {
      id: cfg.id ?? null,
      timeSlot: slot,
      scheduledTime: cfg.scheduledTime || DEFAULT_SLOT_TIMES[slot],
      tablets_per_dose: Math.max(1, Number(cfg.tablets_per_dose || v.tabletsPerDose || 1)),
    };
  });
};

const suggestStock = (v) => {
  const today = todayISO();
  const days = v.ongoing ? 30 : courseDays(v, today);
  const tmp = { frequency: buildFreq(v.freqType, v.weekdays), startDate: today, durationDays: v.ongoing ? null : days };
  const perDay = activeSlotsFromForm(v).reduce((acc, s) => acc + Math.max(1, Number(s.tablets_per_dose || 1)), 0);
  let n = 0;
  for (let i = 0; i < days; i++) if (isDueOn(tmp, addDays(today, i))) n += perDay;
  return n;
};

const nextDoseLabel = (m) => {
  const today = todayISO();
  if (isDueOn(m, today) && effStatus(m) !== "Taken") return "Today";
  for (let i = 1; i <= 400; i++) {
    const d = addDays(today, i);
    if (isDueOn(m, d)) {
      return i === 1 ? "Tomorrow" : new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
    }
  }
  return "no more doses";
};

const histKey = (uid) => `pillsync_history_${uid}`;
const loadHistory = (uid) => {
  let h = {};
  try {
    h = JSON.parse(localStorage.getItem(histKey(uid)) || "{}") || {};
  } catch {
    h = {};
  }
  if (!h._since) {
    h._since = todayISO();
    localStorage.setItem(histKey(uid), JSON.stringify(h));
  }
  return h;
};

const doseKeyFor = (medId, scheduleId) => (scheduleId ? `${medId}:${scheduleId}` : `${medId}`);

const doseStatusOn = (m, iso, history, scheduleId = null) => {
  const today = todayISO();
  if (iso > today) return null;
  const dayRec = history[iso] || {};
  const specific = scheduleId ? dayRec[`${m.id}:${scheduleId}`] : null;
  if (specific) return specific;
  if (iso === today) return effStatus(m);
  if (dayRec[m.id]) return dayRec[m.id];
  return iso < (history._since || iso) ? null : "Missed";
};

const dayStats = (meds, iso, history) => {
  let taken = 0, missed = 0, pending = 0;
  meds.forEach((m) => {
    if (!isDueOn(m, iso)) return;
    medSlots(m).forEach((slot) => {
      const s = doseStatusOn(m, iso, history, slot.id);
      if (s === "Taken") taken++;
      else if (s === "Missed") missed++;
      else if (s === "Pending") pending++;
    });
  });
  return { taken, missed, pending, total: taken + missed + pending };
};

const rangeStats = (meds, fromISO, toISO, history) => {
  let taken = 0, missed = 0;
  const span = daysBetween(fromISO, toISO);
  for (let i = 0; i <= span; i++) {
    const s = dayStats(meds, addDays(fromISO, i), history);
    taken += s.taken;
    missed += s.missed;
  }
  return { taken, missed, pct: taken + missed > 0 ? Math.round((taken / (taken + missed)) * 100) : null };
};

const streakOf = (meds, history) => {
  let n = 0;
  const today = todayISO();
  for (let i = 0; i < 365; i++) {
    const s = dayStats(meds, addDays(today, -i), history);
    if (s.total === 0) continue;
    if (s.missed > 0) break;
    if (s.taken > 0) n++;
    else if (i > 0) break;
  }
  return n;
};

const pad2 = (n) => String(n).padStart(2, "0");
const stamp = (iso, mins) => `${iso.replace(/-/g, "")}T${pad2(Math.floor(mins / 60))}${pad2(mins % 60)}00`;
const firstDoseDate = (m) => {
  const start = m.startDate || todayISO();
  for (let i = 0; i < 400; i++) {
    const d = addDays(start, i);
    if (isDueOn(m, d)) return d;
  }
  return start;
};
const rruleFor = (m) => {
  const f = parseFreq(m.frequency);
  const doses = m.durationDays && m.startDate ? countDoses(m, m.startDate, fmtISO(endDateOf(m))) : 0;
  const count = doses ? `;COUNT=${doses}` : "";
  if (f.type === "alternate") return `FREQ=DAILY;INTERVAL=2${count}`;
  if (f.type === "days") return `FREQ=WEEKLY;BYDAY=${f.days.map((d) => ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][d]).join(",")}${count}`;
  return `FREQ=DAILY${count}`;
};
const gcalLink = (m) => {
  const d = firstDoseDate(m);
  const firstSlot = medSlots(m)[0];
  const s = parseMins(firstSlot?.scheduledTime || m.scheduledTime);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `💊 ${m.name} (${m.dosage})`,
    dates: `${stamp(d, s)}/${stamp(d, Math.min(s + 15, 1439))}`,
    details: `${m.instructions || ""}\nSlots: ${slotsSummary(m)}\nCategory: ${m.category}\nAdded from PillSync`,
    recur: `RRULE:${rruleFor(m)}`,
    ctz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};
const buildICS = (meds) => {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PillSync//EN", "CALSCALE:GREGORIAN"];
  const now = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  meds.forEach((m) => {
    const d = firstDoseDate(m);
    medSlots(m).forEach((slot, idx) => {
      const s = parseMins(slot.scheduledTime);
      lines.push(
        "BEGIN:VEVENT",
        `UID:pillsync-${m.id}-${slot.id || idx}@pillsync.local`,
        `DTSTAMP:${now}`,
        `DTSTART:${stamp(d, s)}`,
        `DTEND:${stamp(d, Math.min(s + 15, 1439))}`,
        `RRULE:${rruleFor(m)}`,
        `SUMMARY:💊 ${m.name} (${m.dosage}) · ${slot.timeSlot}`,
        `DESCRIPTION:${(m.instructions || "").replace(/[\n,;]/g, " ")} (${slot.tablets_per_dose} {unitOf(m.form)})`,
        "BEGIN:VALARM",
        "TRIGGER:PT0M",
        "ACTION:DISPLAY",
        "DESCRIPTION:Time to take your medicine",
        "END:VALARM",
        "END:VEVENT"
      );
    });
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
};
const downloadFile = (name, text, type) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

function AdherenceMeter({ percent, label, sub, size = 140 }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const p = percent == null ? 0 : Math.max(0, Math.min(100, percent));
  const color = percent == null ? "#b8c7cb" : p >= 80 ? "#2fb59b" : p >= 50 ? "#e0a526" : "#e5574e";
  return (
    <div className="meter">
      <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`${label}: ${percent == null ? "no data" : p + " percent"}`}>
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(42,143,148,0.15)" strokeWidth="12" />
        <circle
          cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)}
          transform="rotate(-90 60 60)" style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
        <text x="60" y="68" textAnchor="middle" fontSize="24" fontWeight="600" fill="#155a63">{percent == null ? "–" : `${p}%`}</text>
      </svg>
      <div className="meter-label">{label}</div>
      {sub && <div className="row-sub">{sub}</div>}
    </div>
  );
}

function TimeField({ value, onChange }) {
  const match = /(\d+):(\d+)\s*(AM|PM)/i.exec(value || "");
  const hour = match ? String(((Number(match[1]) + 11) % 12) + 1) : "8";
  const minute = match ? String(match[2]).padStart(2, "0").slice(0, 2) : "00";
  const period = match ? match[3].toUpperCase() : "AM";
  const emit = (h, m, p) => onChange(`${String(h).padStart(2, "0")}:${m} ${p}`);
  return (
    <div className="time-row">
      <select value={hour} onChange={(e) => emit(e.target.value, minute, period)}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
          <option key={h} value={String(h)}>{String(h).padStart(2, "0")}</option>
        ))}
      </select>
      <span className="time-colon">:</span>
      <select value={minute} onChange={(e) => emit(hour, e.target.value, period)}>
        {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0")).map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
      <select value={period} onChange={(e) => emit(hour, minute, e.target.value)}>
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

function buildSlotStateFromMed(m) {
  const existing = medSlots(m);
  const selectedSlots = existing.map((s) => s.timeSlot);
  const slotConfigs = {
    Morning: { id: null, scheduledTime: DEFAULT_SLOT_TIMES.Morning, tablets_per_dose: "1" },
    Noon: { id: null, scheduledTime: DEFAULT_SLOT_TIMES.Noon, tablets_per_dose: "1" },
    Night: { id: null, scheduledTime: DEFAULT_SLOT_TIMES.Night, tablets_per_dose: "1" },
  };
  existing.forEach((s) => {
    const slot = SLOTS.includes(s.timeSlot) ? s.timeSlot : "Morning";
    slotConfigs[slot] = {
      id: s.id ?? null,
      scheduledTime: s.scheduledTime || DEFAULT_SLOT_TIMES[slot],
      tablets_per_dose: String(Math.max(1, Number(s.tablets_per_dose || 1))),
    };
  });
  return { selectedSlots: selectedSlots.length ? selectedSlots : ["Morning"], slotConfigs };
}

function MultiSlotSelector({ v, set, toast }) {
  const selected = v.selectedSlots || ["Morning"];
  const configs = v.slotConfigs || {};

  const toggleSlot = (slot) => {
    const exists = selected.includes(slot);
    if (exists) {
      if (selected.length === 1) {
        if (toast) toast("Keep at least one time slot selected", "error");
        return;
      }
      set({ selectedSlots: selected.filter((s) => s !== slot) });
    } else {
      const nextSelected = SLOTS.filter((s) => selected.includes(s) || s === slot);
      const nextConfigs = {
        ...configs,
        [slot]: {
          id: configs[slot]?.id ?? null,
          scheduledTime: configs[slot]?.scheduledTime || DEFAULT_SLOT_TIMES[slot],
          tablets_per_dose: configs[slot]?.tablets_per_dose || v.tabletsPerDose || "1",
        },
      };
      set({ selectedSlots: nextSelected, slotConfigs: nextConfigs });
    }
  };

  const updateSlotCfg = (slot, patch) => {
    const cur = configs[slot] || {
      id: null,
      scheduledTime: DEFAULT_SLOT_TIMES[slot],
      tablets_per_dose: v.tabletsPerDose || "1",
    };
    const nextConfigs = { ...configs, [slot]: { ...cur, ...patch } };
    const firstSlot = SLOTS.find((s) => selected.includes(s)) || "Morning";
    const primaryTabs = nextConfigs[firstSlot]?.tablets_per_dose || v.tabletsPerDose || "1";
    set({ slotConfigs: nextConfigs, tabletsPerDose: String(primaryTabs) });
  };

  return (
    <div style={{ gridColumn: "1 / -1" }}>
      <label>Time Slots (pick Morning, Noon, Night in any combination):</label>
      <div className="chip-row" style={{ marginBottom: "10px" }}>
        {SLOTS.map((slot) => {
          const active = selected.includes(slot);
          return (
            <button
              key={slot}
              type="button"
              className={`chip ${active ? "active" : ""}`}
              onClick={() => toggleSlot(slot)}
            >
              {active ? `✓ ${slot}` : slot}
            </button>
          );
        })}
      </div>

      <div className="form-grid">
        {SLOTS.filter((slot) => selected.includes(slot)).map((slot) => {
          const cfg = configs[slot] || {
            scheduledTime: DEFAULT_SLOT_TIMES[slot],
            tablets_per_dose: v.tabletsPerDose || "1",
          };
          return (
            <div key={slot} className="card" style={{ padding: "14px 16px", marginBottom: "14px" }}>
              <strong>{slot} Schedule</strong>
              <div style={{ marginTop: "8px" }}>
                <label style={{ marginTop: 0 }}>Time:</label>
                <TimeField
                  value={cfg.scheduledTime}
                  onChange={(t) => updateSlotCfg(slot, { scheduledTime: t })}
                />
              </div>
              <div style={{ marginTop: "8px" }}>
                <label style={{ marginTop: 0 }}>Dose for {slot} ({unitOf(v.form)}):</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={cfg.tablets_per_dose}
                  onChange={(e) => updateSlotCfg(slot, { tablets_per_dose: e.target.value })}
                  required
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ScheduleFields({ v, set }) {
  const suggestion = suggestStock(v);
  const perDay = activeSlotsFromForm(v).reduce((acc, s) => acc + Math.max(1, Number(s.tablets_per_dose || 1)), 0);
  return (
    <>
      <div>
        <label>How often:</label>
        <select value={v.freqType} onChange={(e) => set({ freqType: e.target.value })}>
          <option value="daily">Every day</option>
          <option value="alternate">Alternate days</option>
          <option value="days">Specific days of the week</option>
        </select>
        {v.freqType === "days" && (
          <div className="chip-row">
            {WEEKDAYS.map((d, i) => (
              <button
                key={d}
                type="button"
                className={`chip ${v.weekdays.includes(i) ? "active" : ""}`}
                onClick={() => set({ weekdays: v.weekdays.includes(i) ? v.weekdays.filter((x) => x !== i) : [...v.weekdays, i] })}
              >
                {d}
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        <label>Course length:</label>
        <div className="duration-row">
          <input
            type="number"
            min="1"
            value={v.ongoing ? "" : v.duration}
            placeholder={v.ongoing ? "No end date" : ""}
            disabled={v.ongoing}
            onChange={(e) => set({ duration: e.target.value })}
            required={!v.ongoing}
          />
          {!v.ongoing && (
            <select value={v.unit} onChange={(e) => set({ unit: e.target.value })}>
              <option value="days">Days</option>
              <option value="weeks">Weeks</option>
              <option value="months">Months</option>
              <option value="years">Years</option>
            </select>
          )}
        </div>
        {!v.ongoing && v.unit !== "days" && <div className="row-sub" style={{ marginTop: "6px" }}>≈ {courseDays(v, v.startDate || todayISO())} days</div>}
        <label className="check-row"><input type="checkbox" checked={v.ongoing} onChange={(e) => set({ ongoing: e.target.checked })} /> Ongoing (no end date)</label>
      </div>
      <div>
        <label>Medicine type:</label>
        <select value={v.form || "Tablet"} onChange={(e) => set({ form: e.target.value })}>
          {FORMS.map((f) => <option key={f}>{f}</option>)}
        </select>
      </div>
      {v.form !== "Ointment" && <div>
        <label>Stock in hand ({unitOf(v.form)}):</label>
        <input type="number" min="0" value={v.stock} onChange={(e) => set({ stock: e.target.value })} required />
        <div className="row-sub" style={{ marginTop: "6px" }}>
          Total per scheduled day: {perDay} {unitOf(v.form)} · Suggested: {suggestion} {unitOf(v.form)}{" "}
          {v.ongoing ? "for about a month" : "for the full course"}
          {String(suggestion) !== String(v.stock) && (
            <button type="button" className="chip" style={{ marginLeft: "8px" }} onClick={() => set({ stock: String(suggestion) })}>Use</button>
          )}
        </div>
      </div>}
    </>
  );
}

function CourseInfo({ m }) {
  const c = courseInfo(m);
  if (c.ongoing) {
    return (
      <>
        <div className="stock-line"><span>Course</span><span>Ongoing</span></div>
        <div className="row-sub">Long-term medicine · no end date</div>
      </>
    );
  }
  const endLabel = endDateOf(m).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const shownDay = Math.min(c.day, c.total);
  return (
    <>
      <div className="stock-line">
        <span>Course</span>
        <span>
          {c.completed ? `Completed (${c.total} days)` : `Day ${c.day} of ${c.total}`}{" "}
          {!c.completed && c.left <= 1 && <span className="low-stock">{c.left === 0 ? "Last day" : "Ends tomorrow"}</span>}
        </span>
      </div>
      <div className="stock-bar"><div style={{ width: `${(shownDay / c.total) * 100}%` }} /></div>
      <div className="row-sub" style={{ marginTop: "8px" }}>
        {c.completed ? `Finished on ${endLabel}` : c.left === 0 ? `Ends today (${endLabel})` : `${c.left} day${c.left === 1 ? "" : "s"} left · ends ${endLabel}`}
      </div>
    </>
  );
}

const fmtIn = (d) => (d <= 0 ? "Due" : d < 60 ? `in ${d} min` : `in ${Math.floor(d / 60)}h ${d % 60}m`);

function Logo() {
  return (
    <span className="nav-brand">
      <svg className="logo-mark" viewBox="0 0 40 40" aria-hidden="true">
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5fd3b3" />
            <stop offset="1" stopColor="#4a8fe0" />
          </linearGradient>
        </defs>
        <g transform="rotate(-40 20 20)">
          <rect x="4" y="12" width="32" height="16" rx="8" fill="url(#lg)" />
          <rect x="20" y="12" width="16" height="16" rx="8" fill="#ffffff" fillOpacity="0.35" />
          <path d="M20 12v16" stroke="#ffffff" strokeWidth="1.5" />
        </g>
      </svg>
      <span className="logo-text">
        Pill<em>Sync</em>
      </span>
    </span>
  );
}

function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem("pillsync_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      localStorage.removeItem("pillsync_user");
      return null;
    }
  });

  const [toast, setToast] = useState(null);
  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("patient");

  const [activeNav, setActiveNav] = useState("home");

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("patient");
  const [editDOB, setEditDOB] = useState("");
  const [editContact, setEditContact] = useState("");
  const [editMedicalConditions, setEditMedicalConditions] = useState("");
  const [patientProfile, setPatientProfile] = useState(null);

  const [medications, setMedications] = useState([]);
  const [selectedPrescription, setSelectedPrescription] = useState(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrMedicines, setOcrMedicines] = useState([]);
  const [ocrText, setOcrText] = useState("");

  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("");
  const [medCategory, setMedCategory] = useState("General");
  const [medSched, setMedSched] = useState({
    selectedSlots: ["Morning"],
    slotConfigs: {
      Morning: { id: null, scheduledTime: DEFAULT_SLOT_TIMES.Morning, tablets_per_dose: "1" },
      Noon: { id: null, scheduledTime: DEFAULT_SLOT_TIMES.Noon, tablets_per_dose: "1" },
      Night: { id: null, scheduledTime: DEFAULT_SLOT_TIMES.Night, tablets_per_dose: "1" },
    },
    tabletsPerDose: "1",
    freqType: "daily",
    weekdays: [],
    duration: "7",
    unit: "days",
    ongoing: false,
    stock: "7",
    form: "Tablet",
  });

  const setSched = (p) => {
    setMedSched((cur) => {
      const n = { ...cur, ...p };
      if (!("stock" in p)) n.stock = String(suggestStock(n));
      return n;
    });
  };

  const [medInstructions, setMedInstructions] = useState("");
  const [medGcal, setMedGcal] = useState(false);

  const [history, setHistory] = useState(() => (currentUser ? loadHistory(currentUser.id) : {}));
  useEffect(() => {
    if (currentUser) setHistory(loadHistory(currentUser.id));
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    setHistory((prev) => {
      const next = { ...prev };
      let changed = false;
      medications.forEach((m) => {
        if (!m.statusDate) return;
        const day = { ...(next[m.statusDate] || {}) };
        if (m.status === "Taken" || m.status === "Missed") {
          if (day[m.id] !== m.status) {
            day[m.id] = m.status;
            next[m.statusDate] = day;
            changed = true;
          }
        } else if (day[m.id]) {
          delete day[m.id];
          next[m.statusDate] = day;
          changed = true;
        }
      });
      if (changed) localStorage.setItem(histKey(currentUser.id), JSON.stringify(next));
      return changed ? next : prev;
    });
  }, [medications, currentUser]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== "patient") {
      setPatientProfile(null);
      return;
    }
    axios
      .get(`${API_URL}/profile`, { headers: { Authorization: `Bearer ${currentUser.access_token}` } })
      .then((response) => {
        setPatientProfile(response.data);
        setEditDOB(response.data.date_of_birth || "");
        setEditContact(response.data.contact_number || "");
        setEditMedicalConditions(response.data.medical_conditions || "");
      })
      .catch((error) => console.error("Failed to load patient profile:", error));
  }, [currentUser]);

  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selDay, setSelDay] = useState(todayISO());

  useEffect(() => {
    if (!currentUser) return;
    axios
      .get(`${API_URL}/users/${currentUser.id}/medications`, {
        headers: { Authorization: `Bearer ${currentUser.access_token}` },
      })
      .then((res) => setMedications(res.data))
      .catch((error) => {
        console.error("Medication loading error:", error.response?.data || error);
        showToast("Could not load medications", "error");
      });
  }, [currentUser]);

  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const predictions = usePredictions(API_URL, currentUser?.role === "patient" ? currentUser : null, medications);
  const refillInfo = (m) => (predictions[m.id]?.refill_needed ? predictions[m.id].message : null);

  const reloadMedications = () => {
    if (!currentUser) return;
    axios
      .get(`${API_URL}/users/${currentUser.id}/medications`, {
        headers: { Authorization: `Bearer ${currentUser.access_token}` },
      })
      .then((res) => setMedications(res.data))
      .catch(() => {});
  };

  const buildUpdatePayload = (m, overrides = {}) => {
    const slots = overrides.schedules || medSlots(m).map((s) => ({
      id: s.id,
      timeSlot: s.timeSlot,
      scheduledTime: s.scheduledTime,
      tablets_per_dose: s.tablets_per_dose,
    }));
    return {
      user_id: currentUser.id,
      name: m.name,
      dosage: m.dosage,
      category: m.category,
      timeSlot: slots[0]?.timeSlot || m.timeSlot || "Morning",
      scheduledTime: slots[0]?.scheduledTime || m.scheduledTime || "08:00 AM",
      tablets_per_dose: slots[0]?.tablets_per_dose || m.tablets_per_dose || 1,
      schedules: slots,
      instructions: m.instructions,
      frequency: m.frequency || "daily",
      stock: m.stock,
      form: m.form,
      durationDays: m.durationDays,
      startDate: m.startDate,
      ...overrides,
    };
  };

  const handleRestartCourse = async (m) => {
    try {
      const res = await axios.put(
        `${API_URL}/medications/${m.id}`,
        buildUpdatePayload(m, { startDate: todayISO() }),
        { headers: { Authorization: `Bearer ${currentUser.access_token}` } }
      );
      setMedications(medications.map((x) => (x.id === m.id ? res.data : x)));
      showToast(`${res.data.name} course restarted!`);
    } catch {
      showToast("Failed to restart course", "error");
    }
  };

  const handleRefill = async (m) => {
    const input = window.prompt(`How much did you add for ${m.name} (${unitOf(m.form)})?`, "10");
    if (input === null) return;
    const n = parseInt(input, 10);
    if (!n || n < 1) {
      showToast("Enter a valid number of tablets", "error");
      return;
    }
    try {
      const res = await axios.put(
        `${API_URL}/medications/${m.id}`,
        buildUpdatePayload(m, { stock: m.stock + n }),
        { headers: { Authorization: `Bearer ${currentUser.access_token}` } }
      );
      setMedications(medications.map((x) => (x.id === m.id ? res.data : x)));
      showToast(`Refilled! ${res.data.name} now has ${res.data.stock} ${unitOf(res.data.form)}.`);
    } catch {
      showToast("Failed to refill", "error");
    }
  };

  const handleAddMedication = async (e) => {
    let popup = null;
    e.preventDefault();
    const chosenSlots = activeSlotsFromForm(medSched);
    if (chosenSlots.length === 0) {
      showToast("Select at least one time slot (Morning, Noon, or Night)", "error");
      return;
    }
    if (medSched.freqType === "days" && medSched.weekdays.length === 0) {
      showToast("Pick at least one day of the week", "error");
      return;
    }
    try {
      popup = medGcal ? window.open("", "_blank") : null;
      const res = await axios.post(
        `${API_URL}/medications`,
        {
          user_id: currentUser.id,
          name: medName,
          dosage: medDosage,
          category: medCategory,
          timeSlot: chosenSlots[0].timeSlot,
          scheduledTime: chosenSlots[0].scheduledTime,
          tablets_per_dose: chosenSlots[0].tablets_per_dose,
          schedules: chosenSlots.map(({ timeSlot, scheduledTime, tablets_per_dose }) => ({
            timeSlot,
            scheduledTime,
            tablets_per_dose,
          })),
          instructions: medInstructions || "As prescribed",
          frequency: buildFreq(medSched.freqType, medSched.weekdays),
          stock: Number(medSched.stock),
          form: medSched.form,
          durationDays: medSched.ongoing ? null : courseDays(medSched, todayISO()),
          startDate: todayISO(),
        },
        { headers: { Authorization: `Bearer ${currentUser.access_token}` } }
      );

      setMedications([res.data, ...medications]);
      setMedName("");
      setMedDosage("");
      setMedInstructions("");
      if (popup) popup.location.href = gcalLink(res.data);
      showToast(`${res.data.name} saved to your schedule!`);
    } catch {
      if (popup) popup.close();
      showToast("Failed to save medication", "error");
    }
  };

  const handleAnalyzePrescription = async () => {
    if (!selectedPrescription) {
      showToast("Please choose a prescription image first.", "error");
      return;
    }
    if (selectedPrescription.size > 10 * 1024 * 1024) {
      showToast("Image must be smaller than 10 MB.", "error");
      return;
    }
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(selectedPrescription.type)) {
      showToast("Please upload a JPG, PNG or WEBP image.", "error");
      return;
    }

    const formData = new FormData();
    formData.append("file", selectedPrescription);

    setOcrLoading(true);
    setOcrMedicines([]);
    setOcrText("");

    try {
      const response = await axios.post(`${API_URL}/prescriptions/analyze`, formData, {
        headers: { Authorization: `Bearer ${currentUser.access_token}` },
      });

      setOcrMedicines(
        (response.data.medicines || []).map((medicine) => ({
          ...medicine,
          medicine_name: medicine.medicine_name || "",
          strength: medicine.strength || "",
          form: medicine.form || "",
          instructions: Array.isArray(medicine.instructions)
            ? medicine.instructions.join(", ")
            : medicine.instructions || "",
        }))
      );
      setOcrText(response.data.ocr_text || "");

      if (!response.data.medicines?.length) {
        showToast("Text was extracted, but no medicine entries were detected.", "error");
      } else {
        showToast("Prescription analyzed! Please review the extracted details.");
      }
    } catch (error) {
      console.error("OCR error:", error);
      showToast(error.response?.data?.detail || "Could not analyze the prescription.", "error");
    } finally {
      setOcrLoading(false);
    }
  };

  const updateOcrMedicine = (index, field, value) => {
    setOcrMedicines((previous) =>
      previous.map((medicine, i) => (i === index ? { ...medicine, [field]: value } : medicine))
    );
  };

  const useOcrMedicine = (medicine) => {
    setMedName(medicine.medicine_name);
    setMedDosage(medicine.strength || medicine.form || "");
    setMedInstructions(medicine.instructions || "");
    setMedCategory("General");
    setSched({
      form: FORMS.includes(medicine.form) ? medicine.form : "Tablet",
      ...(medicine.slots?.length && { selectedSlots: medicine.slots }),
      ...(medicine.duration_days && { duration: String(medicine.duration_days), unit: "days", ongoing: false }),
    });
    setActiveNav("schedule");
    showToast("Details added to the schedule form. Review and complete it.");
  };

  const handleDoseStatus = async (id, newStatus, scheduleId = null) => {
    try {
      const body = scheduleId ? { status: newStatus, schedule_id: scheduleId } : { status: newStatus };
      const res = await axios.patch(`${API_URL}/medications/${id}/status`, body, {
        headers: { Authorization: `Bearer ${currentUser.access_token}` },
      });
      setMedications(medications.map((m) => (m.id === id ? res.data : m)));
      if (scheduleId) {
        const t = todayISO();
        setHistory((prev) => {
          const day = { ...(prev[t] || {}) };
          const k = doseKeyFor(id, scheduleId);
          if (newStatus === "Pending") delete day[k];
          else day[k] = newStatus;
          const next = { ...prev, [t]: day };
          localStorage.setItem(histKey(currentUser.id), JSON.stringify(next));
          return next;
        });
      }
      showToast(
        newStatus === "Taken"
          ? "Dose marked as Taken!"
          : newStatus === "Missed"
          ? "Dose marked as Missed"
          : "Status cleared",
        newStatus === "Missed" ? "error" : "success"
      );
    } catch {
      showToast("Failed to update status", "error");
    }
  };

  const handleClearStatus = async (id, scheduleId = null) => {
    await handleDoseStatus(id, "Pending", scheduleId);
  };

  const handleDeleteMedication = async (id) => {
    try {
      await axios.delete(`${API_URL}/medications/${id}`, {
        headers: { Authorization: `Bearer ${currentUser.access_token}` },
      });
      setMedications(medications.filter((m) => m.id !== id));
      showToast("Medication removed", "error");
    } catch (error) {
      console.error("Delete medication error:", error.response?.data || error);
      showToast("Failed to delete medication", "error");
    }
  };

  const [editingMedId, setEditingMedId] = useState(null);
  const [editMed, setEditMed] = useState({});

  const handleStartEditMed = (m) => {
    const slotState = buildSlotStateFromMed(m);
    setEditingMedId(m.id);
    setEditMed({
      name: m.name,
      dosage: m.dosage,
      category: m.category,
      ...slotState,
      freqType: parseFreq(m.frequency).type,
      weekdays: parseFreq(m.frequency).days,
      stock: String(m.stock),
      form: m.form || "Tablet",
      tabletsPerDose: String(slotState.slotConfigs[slotState.selectedSlots[0]]?.tablets_per_dose || m.tablets_per_dose || 1),
      duration: m.durationDays ? String(m.durationDays % 7 === 0 ? m.durationDays / 7 : m.durationDays) : "7",
      unit: m.durationDays && m.durationDays % 7 === 0 ? "weeks" : "days",
      ongoing: courseInfo(m).ongoing,
      startDate: m.startDate || todayISO(),
      instructions: m.instructions,
    });
  };

  const handleCancelEditMed = () => {
    setEditingMedId(null);
    setEditMed({});
  };

  const handleSaveEditMed = async (e, id) => {
    e.preventDefault();
    const chosenSlots = activeSlotsFromForm(editMed);
    if (chosenSlots.length === 0) {
      showToast("Select at least one time slot (Morning, Noon, or Night)", "error");
      return;
    }
    if (editMed.freqType === "days" && editMed.weekdays.length === 0) {
      showToast("Pick at least one day of the week", "error");
      return;
    }
    try {
      const res = await axios.put(
        `${API_URL}/medications/${id}`,
        {
          user_id: currentUser.id,
          name: editMed.name,
          dosage: editMed.dosage,
          category: editMed.category,
          timeSlot: chosenSlots[0].timeSlot,
          scheduledTime: chosenSlots[0].scheduledTime,
          tablets_per_dose: chosenSlots[0].tablets_per_dose,
          schedules: chosenSlots,
          instructions: editMed.instructions || "As prescribed",
          frequency: buildFreq(editMed.freqType, editMed.weekdays),
          stock: Number(editMed.stock),
          form: editMed.form,
          durationDays: editMed.ongoing ? null : courseDays(editMed, editMed.startDate),
          startDate: editMed.startDate,
        },
        { headers: { Authorization: `Bearer ${currentUser.access_token}` } }
      );
      setMedications(medications.map((m) => (m.id === id ? res.data : m)));
      handleCancelEditMed();
      showToast(`${res.data.name} updated!`);
    } catch {
      showToast("Failed to update medication", "error");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isRegistering) {
        await axios.post(`${API_URL}/register`, {
          full_name: fullName,
          email,
          password,
          role,
        });
        showToast("Account created! Please log in.");
        setIsRegistering(false);
        setPassword("");
      } else {
        const response = await axios.post(`${API_URL}/login`, { email, password });
        localStorage.setItem("pillsync_user", JSON.stringify(response.data));
        setCurrentUser(response.data);
        setPassword("");
      }
    } catch (error) {
      console.error(error);
      showToast(
        isRegistering ? "Registration failed! Email may already exist." : "Invalid email or password!",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    try {
      const response = await axios.put(
        `${API_URL}/users/${currentUser.id}`,
        { full_name: editName, role: currentUser.role },
        { headers: { Authorization: `Bearer ${currentUser.access_token}` } }
      );
      const profileResponse = await axios.put(
        `${API_URL}/profile`,
        {
          date_of_birth: editDOB || null,
          contact_number: editContact || null,
          medical_conditions: editMedicalConditions || null,
        },
        { headers: { Authorization: `Bearer ${currentUser.access_token}` } }
      );
      const updatedUser = { ...currentUser, ...response.data };
      localStorage.setItem("pillsync_user", JSON.stringify(updatedUser));
      setCurrentUser(updatedUser);
      setPatientProfile(profileResponse.data);
      setIsEditing(false);
      showToast("Profile updated!");
    } catch (error) {
      console.error(error);
      showToast("Failed to update profile!", "error");
    }
  };

  const activeMeds = medications.filter((m) => !courseInfo(m).completed);
  const completedMeds = medications.filter((m) => courseInfo(m).completed);
  const todayMeds = activeMeds.filter((m) => isDueOn(m, todayISO()));

  const todayDoseItems = todayMeds.flatMap((m) =>
    medSlots(m).map((slot, idx) => {
      const st = doseStatusOn(m, todayISO(), history, slot.id);
      return {
        key: `${m.id}-${slot.id || slot.timeSlot}-${idx}`,
        med: m,
        slot,
        status: st,
        mins: parseMins(slot.scheduledTime),
      };
    })
  );

  const takenCount = todayDoseItems.filter((d) => d.status === "Taken").length;
  const adherencePercent =
    todayDoseItems.length > 0 ? Math.round((takenCount / todayDoseItems.length) * 100) : 0;

  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
  const pendingDoses = todayDoseItems
    .filter((d) => d.status === "Pending")
    .sort((a, b) => a.mins - b.mins);
  const upcomingDoses = [
    ...pendingDoses.filter((d) => d.mins >= nowMins),
    ...pendingDoses.filter((d) => d.mins < nowMins),
  ];
  const nextDose = upcomingDoses[0];
  const missedToday = todayDoseItems.filter((d) => d.status === "Missed").length;

  const last7 = rangeStats(medications, addDays(todayISO(), -6), todayISO(), history);
  const last30 = rangeStats(medications, addDays(todayISO(), -29), todayISO(), history);
  const streak = streakOf(medications, history);

  const exportHistoryCSV = () => {
    const rows = [["Date", "Medicine", "Dosage", "Slot", "Time", "Tablets", "Status"]];
    for (let i = 89; i >= 0; i--) {
      const d = addDays(todayISO(), -i);
      medications.forEach((m) => {
        if (!isDueOn(m, d)) return;
        medSlots(m).forEach((slot) => {
          const s = doseStatusOn(m, d, history, slot.id);
          if (s) rows.push([d, m.name, m.dosage, slot.timeSlot, slot.scheduledTime, slot.tablets_per_dose, s]);
        });
      });
    }
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    downloadFile("pillsync-history.csv", csv, "text/csv");
  };

  const notifications = [
    ...todayDoseItems
      .filter((d) => d.status === "Missed")
      .map((d) => ({
        type: "error",
        title: `Missed dose: ${d.med.name} (${d.slot.timeSlot})`,
        text: `${d.slot.scheduledTime} · ${d.med.dosage} · ${d.slot.tablets_per_dose} ${unitOf(d.med?.form)}`,
      })),
    ...activeMeds.flatMap((m) => {
      const r = refillInfo(m);
      return r ? [{ type: "warn", title: `Refill needed: ${m.name}`, text: r }] : [];
    }),
    ...medications.flatMap((m) => {
      const c = courseInfo(m);
      if (c.ongoing) return [];
      if (c.completed) {
        return c.day === c.total + 1
          ? [{ type: "info", title: `Course completed: ${m.name}`, text: `You finished your ${c.total}-day course. Well done!` }]
          : [];
      }
      if (c.left <= 2) {
        return [{ type: "warn", title: `Course ending: ${m.name}`, text: c.left === 0 ? "Last day of your course today." : `${c.left} day${c.left === 1 ? "" : "s"} left in your course.` }];
      }
      return [];
    }),
    ...upcomingDoses.map((d, i) => ({
      type: "info",
      title: `${i === 0 ? "Next dose" : "Upcoming dose"}: ${d.med.name} (${d.slot.timeSlot})`,
      text: `${d.slot.scheduledTime} · ${d.slot.tablets_per_dose} ${unitOf(d.med?.form)} · ${fmtIn(d.mins - nowMins)}`,
    })),
  ];

  const toastView = toast && <div className={`toast ${toast.type}`}>{toast.message}</div>;
  const logout = () => {
    localStorage.removeItem("pillsync_user");
    setCurrentUser(null);
    setIsEditing(false);
    setActiveNav("home");
  };

  if (currentUser && currentUser.role === "caregiver") {
    return (
      <>
        <CaregiverDashboard user={currentUser} api={API_URL} logo={<Logo />} onLogout={logout} toast={showToast} />
        {toastView}
      </>
    );
  }
  if (currentUser && currentUser.role === "admin") {
    return (
      <>
        <AdminDashboard user={currentUser} api={API_URL} logo={<Logo />} onLogout={logout} toast={showToast} />
        {toastView}
      </>
    );
  }

  if (currentUser) {
    const firstName = (currentUser.full_name || "").split(" ")[0];
    const titles = {
      home: [`Welcome back, ${firstName}`, "Here's your day at a glance."],
      reminders: ["Daily Reminders", "Mark each dose as you take it."],
      medicines: ["Medicines", "Everything you take, how long each course runs, and what is left."],
      schedule: ["Schedule Medicine", "Add a medicine and pick Morning, Noon, or Night slots."],
      calendar: ["History", "Your taken and missed doses, day by day."],
      notifications: ["Notifications", "Alerts about doses, refills and course end dates."],
      scanner: ["Prescription Scanner", "Upload a printed prescription and review extracted medicine details."],
      refill: ["Refill Prediction", "Medicine stock levels, predicted refill dates, and 7-day consumption trend."],
      profile: ["My Profile", "Manage your account details."],
    };
    const [pageTitle, pageSub] = titles[activeNav];
    const statusBadge = (st) => <span className={`status-badge ${st.toLowerCase()}`}>{st}</span>;

    return (
      <div>
        <nav className="navbar wide">
          <Logo />
          <div className="nav-right">
            <span className="role-badge">{currentUser.role}</span>
            <button className="logout-btn" onClick={logout}>Logout</button>
          </div>
        </nav>

        <div className="app-shell">
          <aside className="sidebar">
            <div className="sidebar-section-label">Menu</div>
            {NAV.map(([key, label, icon]) => (
              <button
                key={key}
                type="button"
                className={`sidebar-btn ${activeNav === key ? "active" : ""}`}
                onClick={() => setActiveNav(key)}
              >
                <Icon n={icon} />
                <span>{label}</span>
                {key === "notifications" && notifications.length > 0 && (
                  <span className="nav-badge">{notifications.length}</span>
                )}
              </button>
            ))}

            <div className="sidebar-section-label" style={{ marginTop: "18px" }}>Account</div>
            <button
              type="button"
              className={`sidebar-btn ${activeNav === "profile" ? "active" : ""}`}
              onClick={() => setActiveNav("profile")}
            >
              <Icon n="user" />
              <span>My Profile</span>
            </button>

            <div className="sidebar-footer">
              <div className="avatar">{firstName.charAt(0).toUpperCase()}</div>
              <div>
                <strong>{currentUser.full_name}</strong>
                <span>{currentUser.role}</span>
              </div>
            </div>
          </aside>

          <main className="main-workspace">
            <div className="page-head">
              <h1>{pageTitle}</h1>
              <p>{pageSub}</p>
            </div>

            {activeNav === "home" && (
              <>
                <div className="stats-grid">
                  <div className="stat-card"><div className="stat-label">Active Medications</div><div className="stat-value">{activeMeds.length}</div></div>
                  <div className="stat-card"><div className="stat-label">Today's Adherence</div><div className="stat-value">{adherencePercent}%</div></div>
                  <div className="stat-card"><div className="stat-label">Doses Taken</div><div className="stat-value">{takenCount} / {todayDoseItems.length}</div></div>
                  <div className="stat-card"><div className="stat-label">Missed Today</div><div className="stat-value" style={{ color: missedToday ? "#c0362c" : undefined }}>{missedToday}</div></div>
                </div>

                <div className="home-top">
                  <div className="card meter-card">
                    <h2>Adherence</h2>
                    <div className="meters">
                      <AdherenceMeter
                        percent={todayDoseItems.length > 0 ? adherencePercent : null}
                        label="Today"
                        sub={todayDoseItems.length > 0 ? `${takenCount} of ${todayDoseItems.length} doses taken` : "No doses due"}
                      />
                      <AdherenceMeter
                        percent={last7.pct}
                        label="Last 7 days"
                        sub={last7.pct == null ? "No history yet" : `${last7.taken} taken · ${last7.missed} missed`}
                      />
                    </div>
                  </div>
                  <div className="card next-card">
                    <div className="next-label">Next medicine</div>
                    {nextDose ? (
                      <>
                        <div className="next-time">{nextDose.slot.scheduledTime}</div>
                        <div className="next-name">{nextDose.med.name} · {nextDose.med.dosage} ({nextDose.slot.timeSlot})</div>
                        <div className="next-sub">{nextDose.slot.tablets_per_dose} {unitOf(nextDose.med.form)} · {nextDose.med.instructions} · {fmtIn(nextDose.mins - nowMins)}</div>
                        <button type="button" className="next-btn" onClick={() => handleDoseStatus(nextDose.med.id, "Taken", nextDose.slot.id)}>
                          Mark as taken
                        </button>
                      </>
                    ) : (
                      <div className="next-name">
                        {activeMeds.length === 0 ? "No active medicines." : todayDoseItems.length === 0 ? "No doses due today." : "All doses for today are done."}
                      </div>
                    )}
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h2>Today's schedule</h2>
                    <button type="button" className="primary-btn" onClick={() => setActiveNav("schedule")}>+ Schedule medicine</button>
                  </div>
                  {todayDoseItems.length === 0 && <p className="empty-note">No doses due today.</p>}
                  {[...todayDoseItems].sort((a, b) => a.mins - b.mins).map((d) => (
                    <div key={d.key} className="reminder-row">
                      <div>
                        <strong>{d.slot.scheduledTime} — {d.med.name} ({d.med.dosage})</strong>{" "}
                        <span className="category-tag">{d.med.category}</span>
                        <div className="row-sub">{d.slot.timeSlot} · {d.slot.tablets_per_dose} tablet{d.slot.tablets_per_dose === 1 ? "" : "s"} · {d.med.instructions}</div>
                      </div>
                      {statusBadge(d.status || "Pending")}
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeNav === "reminders" && (
              <div className="card">
                <div className="alert-bar">
                  <div>
                    <strong>Dose-time alerts</strong>
                    <div className="row-sub">A pop-up with Snooze appears when a dose is due. Set up email, SMS and browser alerts under Notifications.</div>
                  </div>
                  <button type="button" className="btn-pill-edit" onClick={() => setActiveNav("notifications")}>Alert settings</button>
                </div>
                {SLOTS.map((slot) => {
                  const list = todayDoseItems.filter((d) => d.slot.timeSlot === slot);
                  return (
                    <div key={slot} className="slot-group">
                      <div className="slot-title">{slot}</div>
                      {list.length === 0 && <p className="empty-note">No medicines scheduled.</p>}
                      {list.map((d) => {
                        const st = d.status || "Pending";
                        return (
                          <div key={d.key} className="reminder-row">
                            <div>
                              <strong>{d.slot.scheduledTime} — {d.med.name} ({d.med.dosage})</strong>
                              <div className="row-sub">{d.slot.tablets_per_dose} tablet{d.slot.tablets_per_dose === 1 ? "" : "s"} · {d.med.instructions}</div>
                            </div>
                            <div className="reminder-actions">
                              <button
                                type="button"
                                className={`btn-pill-taken ${st === "Taken" ? "done" : ""}`}
                                onClick={() => handleDoseStatus(d.med.id, "Taken", d.slot.id)}
                              >
                                {st === "Taken" ? "✓ Taken" : "Mark Taken"}
                              </button>
                              <button
                                type="button"
                                className={`btn-pill-missed ${st === "Missed" ? "done" : ""}`}
                                onClick={() => handleDoseStatus(d.med.id, "Missed", d.slot.id)}
                              >
                                {st === "Missed" ? "✗ Missed" : "Missed"}
                              </button>
                              {st !== "Pending" && (
                                <button
                                  type="button"
                                  className="btn-pill-skip"
                                  onClick={() => handleClearStatus(d.med.id, d.slot.id)}
                                >
                                  Clear
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            {activeNav === "medicines" && (
              <div className="med-grid">
                {activeMeds.length === 0 && <p className="empty-note">No active medicines. Use “Schedule Medicine” to add one.</p>}
                {activeMeds.map((m) =>
                  editingMedId === m.id ? (
                    <div key={m.id} className="card med-card editing">
                      <form onSubmit={(e) => handleSaveEditMed(e, m.id)}>
                        <h2>Edit medicine</h2>
                        <div className="form-grid">
                          <div><label>Medicine Name:</label><input type="text" value={editMed.name} onChange={(e) => setEditMed({ ...editMed, name: e.target.value })} required /></div>
                          <div><label>Dosage:</label><input type="text" value={editMed.dosage} onChange={(e) => setEditMed({ ...editMed, dosage: e.target.value })} required /></div>
                          <div>
                            <label>Category:</label>
                            <select value={editMed.category} onChange={(e) => setEditMed({ ...editMed, category: e.target.value })}>
                              {["General", "Diabetes", "BP", "Thyroid", "Heart", "Vitamins"].map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </div>
                          <MultiSlotSelector v={editMed} set={(p) => setEditMed({ ...editMed, ...p })} toast={showToast} />
                          <ScheduleFields v={editMed} set={(p) => setEditMed({ ...editMed, ...p })} />
                        </div>
                        <label>Instructions:</label>
                        <input type="text" value={editMed.instructions} onChange={(e) => setEditMed({ ...editMed, instructions: e.target.value })} />
                        <button type="submit">Save Changes</button>
                        <button type="button" className="secondary-btn" onClick={handleCancelEditMed}>Cancel</button>
                      </form>
                    </div>
                  ) : (
                    <div key={m.id} className="card med-card">
                      <div className="card-header">
                        <h2>{m.name}</h2>
                        <span className="category-tag">{m.category}</span>
                      </div>
                      <div className="row-sub">{m.dosage} · {slotsSummary(m)}</div>
                      <div className="row-sub">{freqLabel(m)} · Next dose: {nextDoseLabel(m)}</div>
                      <CourseInfo m={m} />
                      <div className="stock-line">
                        <span>Tablets in hand</span>
                        <span>{m.stock} {refillInfo(m) && <span className="low-stock">Refill</span>}</span>
                      </div>
                      <RefillDetails p={predictions[m.id]} />
                      <div className="reminder-actions" style={{ marginTop: "16px" }}>
                        <button type="button" className="btn-pill-edit" onClick={() => handleStartEditMed(m)}>Edit</button>
                        <button type="button" className="btn-pill-edit" onClick={() => handleRefill(m)}>+ Refill</button>
                        <a className="btn-pill-edit" href={gcalLink(m)} target="_blank" rel="noreferrer">Add to Google Calendar</a>
                        <button type="button" className="btn-pill-missed" onClick={() => handleDeleteMedication(m.id)}>Remove</button>
                      </div>
                    </div>
                  )
                )}

                {completedMeds.length > 0 && <h3 className="completed-title">Completed courses</h3>}
                {completedMeds.map((m) => (
                  <div key={m.id} className="card med-card done">
                    <div className="card-header">
                      <h2>{m.name}</h2>
                      <span className="category-tag">{m.category}</span>
                    </div>
                    <div className="row-sub">{m.dosage} · {slotsSummary(m)}</div>
                    <CourseInfo m={m} />
                    <div className="reminder-actions" style={{ marginTop: "16px" }}>
                      <button type="button" className="btn-pill-edit" onClick={() => handleRestartCourse(m)}>Restart course</button>
                      <button type="button" className="btn-pill-missed" onClick={() => handleDeleteMedication(m.id)}>Remove</button>
                    </div>
                  </div>
                ))}

                <div style={{ gridColumn: "1 / -1" }}>
                  <StockRefillTrendCard meds={activeMeds} predictions={predictions} history={history} />
                </div>
              </div>
            )}

            {activeNav === "refill" && (
              <StockRefillTrendCard meds={activeMeds} predictions={predictions} history={history} />
            )}

            {activeNav === "schedule" && (
              <div className="grid-2">
                <div className="card">
                  <h2>New medicine</h2>
                  <form onSubmit={handleAddMedication}>
                    <div className="form-grid">
                      <div><label>Medicine Name:</label><input type="text" value={medName} onChange={(e) => setMedName(e.target.value)} placeholder="e.g. Metformin" required /></div>
                      <div><label>Dosage:</label><input type="text" value={medDosage} onChange={(e) => setMedDosage(e.target.value)} placeholder="e.g. 500mg" required /></div>
                      <div>
                        <label>Category:</label>
                        <select value={medCategory} onChange={(e) => setMedCategory(e.target.value)}>
                          {["General", "Diabetes", "BP", "Thyroid", "Heart", "Vitamins"].map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <MultiSlotSelector v={medSched} set={setSched} toast={showToast} />
                      <ScheduleFields v={medSched} set={setSched} />
                    </div>
                    <label>Instructions:</label>
                    <input type="text" value={medInstructions} onChange={(e) => setMedInstructions(e.target.value)} placeholder="e.g. After breakfast" />
                    <label className="check-row"><input type="checkbox" checked={medGcal} onChange={(e) => setMedGcal(e.target.checked)} /> Also add to Google Calendar after saving</label>
                    <button type="submit">Add to schedule</button>
                  </form>
                </div>

                <div className="card">
                  <h2>Daily timeline</h2>
                  {activeMeds
                    .flatMap((m) => medSlots(m).map((slot, i) => ({ m, slot, mins: parseMins(slot.scheduledTime), key: `${m.id}-${slot.id || slot.timeSlot}-${i}` })))
                    .sort((a, b) => a.mins - b.mins)
                    .map(({ m, slot, key }) => (
                      <div key={key} className="reminder-row">
                        <div>
                          <strong>{m.name} ({m.dosage})</strong>
                          <div className="row-sub">{freqLabel(m)} · {slot.timeSlot} · {slot.tablets_per_dose} {unitOf(m.form)} · {m.instructions}</div>
                        </div>
                        <span className="time-chip">{slot.scheduledTime}</span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {activeNav === "calendar" && (() => {
              const y = calMonth.getFullYear();
              const mo = calMonth.getMonth();
              const offset = new Date(y, mo, 1).getDay();
              const dim = new Date(y, mo + 1, 0).getDate();
              const todayStr = todayISO();
              const cells = [];
              for (let i = 0; i < offset; i++) cells.push(<div key={`b${i}`} />);
              for (let d = 1; d <= dim; d++) {
                const iso = fmtISO(new Date(y, mo, d));
                const s = iso <= todayStr ? dayStats(medications, iso, history) : null;
                let cls = "";
                if (s && s.total > 0) {
                  if (s.missed === 0 && s.taken > 0) cls = "taken";
                  else if (s.missed > 0 && s.taken === 0) cls = "missed";
                  else if (s.missed > 0) cls = "partial";
                }
                cells.push(
                  <button key={iso} type="button" className={`cal-cell ${cls} ${iso === todayStr ? "today" : ""} ${iso === selDay ? "sel" : ""}`} onClick={() => setSelDay(iso)}>
                    {d}
                  </button>
                );
              }
              const selList = medications
                .filter((m) => isDueOn(m, selDay))
                .flatMap((m) =>
                  medSlots(m).map((slot, idx) => ({
                    key: `${m.id}-${slot.id || slot.timeSlot}-${idx}`,
                    m,
                    slot,
                    mins: parseMins(slot.scheduledTime),
                  }))
                )
                .sort((a, b) => a.mins - b.mins);

              const selLabel = new Date(selDay + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
              const perMed = medications
                .map((m) => {
                  let t = 0;
                  let mi = 0;
                  for (let i = 0; i < 30; i++) {
                    const d = addDays(todayStr, -i);
                    if (!isDueOn(m, d)) continue;
                    medSlots(m).forEach((slot) => {
                      const s = doseStatusOn(m, d, history, slot.id);
                      if (s === "Taken") t++;
                      else if (s === "Missed") mi++;
                    });
                  }
                  return { m, t, mi, pct: t + mi > 0 ? Math.round((t / (t + mi)) * 100) : null };
                })
                .filter((x) => x.t + x.mi > 0);

              return (
                <>
                  <div className="stats-grid">
                    <div className="stat-card"><div className="stat-label">Last 7 days</div><div className="stat-value">{last7.pct == null ? "–" : `${last7.pct}%`}</div></div>
                    <div className="stat-card"><div className="stat-label">Last 30 days</div><div className="stat-value">{last30.pct == null ? "–" : `${last30.pct}%`}</div></div>
                    <div className="stat-card"><div className="stat-label">Day streak (no misses)</div><div className="stat-value">{streak}</div></div>
                    <div className="stat-card"><div className="stat-label">Taken / Missed (30 days)</div><div className="stat-value">{last30.taken} / <span style={{ color: last30.missed ? "#c0362c" : undefined }}>{last30.missed}</span></div></div>
                  </div>

                  <div className="grid-2">
                    <div className="card cal-small">
                      <div className="cal-nav-row">
                        <button type="button" className="cal-nav" aria-label="Previous month" onClick={() => setCalMonth(new Date(y, mo - 1, 1))}>‹</button>
                        <strong>{calMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</strong>
                        <button type="button" className="cal-nav" aria-label="Next month" onClick={() => setCalMonth(new Date(y, mo + 1, 1))}>›</button>
                      </div>
                      <div className="cal-grid">
                        {WEEKDAYS.map((d) => <div key={d} className="cal-dow">{d.charAt(0)}</div>)}
                        {cells}
                      </div>
                      <div className="legend">
                        <span><span className="dot green" />All taken</span>
                        <span><span className="dot amber" />Some missed</span>
                        <span><span className="dot red" />Missed</span>
                        <span><span className="dot ring" />Today</span>
                      </div>
                    </div>

                    <div className="card">
                      <h2>{selLabel}</h2>
                      {selList.length === 0 && <p className="empty-note">No doses scheduled this day.</p>}
                      {selList.map(({ key, m, slot }) => {
                        const s = doseStatusOn(m, selDay, history, slot.id);
                        return (
                          <div key={key} className="reminder-row">
                            <div>
                              <strong>{slot.scheduledTime} — {m.name} ({m.dosage})</strong>
                              <div className="row-sub">{slot.timeSlot} · {slot.tablets_per_dose} {unitOf(m.form)} · {m.instructions}</div>
                            </div>
                            {s ? statusBadge(s) : <span className="category-tag">{selDay > todayStr ? "Upcoming" : "No record"}</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-header">
                      <h2>History report · last 30 days</h2>
                      <button type="button" className="primary-btn" onClick={exportHistoryCSV}>Download CSV</button>
                    </div>
                    <div className="meters" style={{ marginBottom: "10px" }}>
                      <AdherenceMeter percent={last7.pct} label="Last 7 days" sub={`${last7.taken} taken · ${last7.missed} missed`} />
                      <AdherenceMeter percent={last30.pct} label="Last 30 days" sub={`${last30.taken} taken · ${last30.missed} missed`} />
                    </div>
                    {perMed.length === 0 && <p className="empty-note">No history yet. Doses you mark as taken or missed will show up here. Days before tracking started are not counted.</p>}
                    {perMed.map(({ m, t, mi, pct }) => (
                      <div key={m.id} className="reminder-row report-row">
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <strong>{m.name} ({m.dosage})</strong>
                          <div className="row-sub">{t} taken · {mi} missed</div>
                          <div className="stock-bar" style={{ marginTop: "8px" }}><div style={{ width: `${pct}%` }} /></div>
                        </div>
                        <span className="time-chip">{pct}%</span>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}

            {activeNav === "notifications" && (
              <>
                <div className="card">
                  {notifications.length === 0 && <p className="empty-note">You're all caught up.</p>}
                  {notifications.map((n, i) => (
                    <div key={i} className={`notif ${n.type}`}>
                      <strong>{n.title}</strong>
                      <span>{n.text}</span>
                    </div>
                  ))}
                </div>
                <NotificationSettings api={API_URL} user={currentUser} toast={showToast} />
                <div className="card">
                  <h2>Calendar</h2>
                  <div className="channel-row">
                    <div className="channel-info">
                      <strong>Google Calendar</strong>
                      <div className="row-sub">
                        Each medicine becomes a repeating event, so your phone reminds you even when PillSync is closed.
                      </div>
                    </div>
                    <div className="reminder-actions">
                      <button
                        type="button"
                        className="btn-pill-edit"
                        disabled={activeMeds.length === 0}
                        onClick={() => downloadFile("pillsync-medicines.ics", buildICS(activeMeds), "text/calendar")}
                      >
                        Download .ics
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeNav === "scanner" && (
              <div className="scanner-page">
                <div className="card scanner-upload-card">
                  <div className="scanner-heading">
                    <h2>Prescription Scanner</h2>
                    <p>Upload a printed prescription and let PillSync extract the medicine details using OCR.</p>
                  </div>
                  <div className="scanner-upload-area">
                    <div className="scanner-icon">📄</div>
                    <h3>Upload your prescription</h3>
                    <p>Choose a JPG, PNG or WEBP image (maximum 10 MB).</p>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={(e) => setSelectedPrescription(e.target.files?.[0] || null)}
                    />
                    {selectedPrescription && <p className="scanner-file-name">Selected: {selectedPrescription.name}</p>}
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={handleAnalyzePrescription}
                      disabled={!selectedPrescription || ocrLoading}
                    >
                      {ocrLoading ? "Analyzing prescription..." : "Analyze Prescription"}
                    </button>
                  </div>
                </div>

                {ocrMedicines.length > 0 && (
                  <div className="scanner-results">
                    <div className="card">
                      <h2>Extracted Medicines</h2>
                      <p className="scanner-warning">
                        ⚠️ OCR can misread medicine names, strengths and instructions. Please check and correct every field before continuing.
                      </p>
                      {ocrMedicines.map((medicine, index) => (
                        <div className="scanner-medicine-card" key={index}>
                          <h3>Medicine {index + 1}</h3>
                          <div className="form-grid">
                            <div>
                              <label>Medicine Name</label>
                              <input type="text" value={medicine.medicine_name} onChange={(e) => updateOcrMedicine(index, "medicine_name", e.target.value)} required />
                            </div>
                            <div>
                              <label>Strength / Dosage</label>
                              <input type="text" value={medicine.strength} placeholder="Check the prescription" onChange={(e) => updateOcrMedicine(index, "strength", e.target.value)} />
                            </div>
                            <div>
                              <label>Medicine Form</label>
                              <input type="text" value={medicine.form} placeholder="e.g. Tablet, Cream" onChange={(e) => updateOcrMedicine(index, "form", e.target.value)} />
                            </div>
                            <div>
                              <label>Instructions (extracted text)</label>
                              <textarea value={medicine.instructions} rows="3" onChange={(e) => updateOcrMedicine(index, "instructions", e.target.value)} />
                            </div>
                          </div>
                          <p className="scanner-raw-details">Original OCR text: {medicine.raw_details || "Not available"}</p>
                          <button type="button" className="primary-btn" disabled={!medicine.medicine_name.trim()} onClick={() => useOcrMedicine(medicine)}>
                            Use These Details in Schedule Form
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {ocrText && (
                  <div className="card scanner-raw-text">
                    <details>
                      <summary>View complete extracted prescription text</summary>
                      <pre>{ocrText}</pre>
                    </details>
                  </div>
                )}
              </div>
            )}

            {activeNav === "profile" && (
              <div className="card" style={{ maxWidth: "560px" }}>
                {isEditing ? (
                  <form onSubmit={handleUpdateProfile}>
                    <h2>Edit Profile</h2>
                    <label>Full Name:</label>
                    <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} required />
                    <label>Role:</label>
                    <input type="text" value={currentUser.role} disabled />
                    {currentUser.role === "patient" && (
                      <>
                        <label>Date of Birth:</label>
                        <input type="date" value={editDOB} onChange={(e) => setEditDOB(e.target.value)} />
                        <label>Contact Number:</label>
                        <input type="tel" value={editContact} onChange={(e) => setEditContact(e.target.value)} placeholder="Enter contact number" />
                        <label>Medical Conditions:</label>
                        <textarea value={editMedicalConditions} onChange={(e) => setEditMedicalConditions(e.target.value)} placeholder="e.g. Diabetes, Asthma, Hypertension" rows="3" />
                      </>
                    )}
                    <button type="submit">Save Changes</button>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => {
                        setIsEditing(false);
                        setEditDOB(patientProfile?.date_of_birth || "");
                        setEditContact(patientProfile?.contact_number || "");
                      }}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div>
                    <h2>Profile Details</h2>
                    <p><strong>Full Name:</strong> {currentUser.full_name}</p>
                    <p><strong>Email:</strong> {currentUser.email}</p>
                    <p><strong>Role:</strong> {currentUser.role}</p>
                    {currentUser.role === "patient" && (
                      <>
                        <p><strong>Date of Birth:</strong> {patientProfile?.date_of_birth || "Not added"}</p>
                        <p><strong>Contact Number:</strong> {patientProfile?.contact_number || "Not added"}</p>
                        <p><strong>Medical Conditions:</strong> {patientProfile?.medical_conditions || "Not added"}</p>
                      </>
                    )}
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => {
                        setEditName(currentUser.full_name);
                        setEditRole(currentUser.role);
                        setEditDOB(patientProfile?.date_of_birth || "");
                        setEditContact(patientProfile?.contact_number || "");
                        setEditMedicalConditions(patientProfile?.medical_conditions || "");
                        setIsEditing(true);
                      }}
                    >
                      Edit Profile
                    </button>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>

        {currentUser.role === "patient" && (
          <ReminderCenter api={API_URL} user={currentUser} toast={showToast} onChange={reloadMedications} refreshKey={medications} />
        )}
        {toastView}
      </div>
    );
  }

  return (
    <div>
      <nav className="navbar">
        <Logo />
        <span className="role-badge">AI Medication Platform</span>
      </nav>

      <div className="hero-wrapper">
        <div className="hero-left">
          <span className="pill-tag">Smart healthcare assistant</span>
          <h1>
            Thoughtful care,
            <br />
            every moment.
          </h1>
          <p className="hero-subtitle">
            A quiet companion for patients and caregivers: gentle reminders,
            effortless tracking and peace of mind, all in one place.
          </p>

          <ul className="about-list">
            <li>
              <span className="about-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0" />
                </svg>
              </span>
              <div>
                <strong>Gentle reminders</strong>
                <span>Never miss a dose, with schedules built around your day.</span>
              </div>
            </li>
            <li>
              <span className="about-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />
                </svg>
              </span>
              <div>
                <strong>Simple tracking</strong>
                <span>See how consistently you take your medicines over time.</span>
              </div>
            </li>
            <li>
              <span className="about-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6-8 11-8 11z" />
                </svg>
              </span>
              <div>
                <strong>Care together</strong>
                <span>Caregivers can support patients and stay in the loop.</span>
              </div>
            </li>
          </ul>
        </div>

        <div className="auth-card">
          <div className="tab-switcher">
            <button type="button" className={`tab-btn ${!isRegistering ? "active" : ""}`} onClick={() => setIsRegistering(false)}>
              Sign In
            </button>
            <button type="button" className={`tab-btn ${isRegistering ? "active" : ""}`} onClick={() => setIsRegistering(true)}>
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            {isRegistering && (
              <div>
                <label>Full Name:</label>
                <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <label>Role:</label>
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="patient">Patient</option>
                  <option value="caregiver">Caregiver</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            )}

            <label>Email:</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

            <label>Password:</label>
            <div className="password-wrapper">
              <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" className="toggle-password" onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>

            <button type="submit" disabled={loading}>
              {loading ? "Please wait..." : isRegistering ? "Create Account" : "Sign In"}
            </button>
          </form>
        </div>
      </div>

      {toastView}
    </div>
  );
}

export function StockRefillTrendCard({ meds, predictions, history, trendSeries }) {
  const today = todayISO();

  const stockItems = meds.filter((m) => m.form !== "Ointment").map((m) => {
    const pred = predictions?.[m.id] || {};
    const avgDaily = Math.max(
      0.25,
      Number(pred.average_daily_consumption) ||
        medSlots(m).reduce((sum, s) => sum + Math.max(1, Number(s.tablets_per_dose || 1)), 0)
    );
    const stock = Number(m.stock || 0);
    const baseline = Math.max(stock, Number(pred.initial_stock || 0), 1);
    const pct = Math.max(0, Math.min(100, Math.round((stock / baseline) * 100)));
    const daysLeft =
      pred.days_remaining != null
        ? Math.max(0, Math.round(pred.days_remaining))
        : Math.max(0, Math.round(stock / avgDaily));
    const depletionISO =
      pred.likely_runout_date || pred.recommended_refill_date || addDays(today, daysLeft);

    const isLow = pct <= 25 || (daysLeft <= 3 && pct < 100);

    return {
      id: m.id,
      name: m.name,
      dosage: m.dosage,
      stock,
      baseline,
      pct,
      isLow,
      daysLeft,
      depletionLabel: new Date(depletionISO + "T00:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
      }),
    };
  });

  const points = Array.from({ length: 7 }, (_, idx) => {
    const iso = addDays(today, idx - 6);
    const backendItem = trendSeries?.find((item) => item.date === iso);
    if (backendItem) {
      return {
        date: iso,
        label: new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" }),
        tablets: Number(backendItem.tablets || 0),
      };
    }
    let tablets = 0;
    meds.forEach((m) => {
      if (!isDueOn(m, iso)) return;
      medSlots(m).forEach((slot) => {
        if (doseStatusOn(m, iso, history, slot.id) === "Taken") {
          tablets += Math.max(1, Number(slot.tablets_per_dose || m.tablets_per_dose || 1));
        }
      });
    });
    return {
      date: iso,
      label: new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" }),
      tablets,
    };
  });

  const maxY = Math.max(3, ...points.map((p) => p.tablets));
  const W = 560;
  const H = 170;
  const padX = 36;
  const padY = 18;
  const plotW = W - padX * 2;
  const plotH = H - padY * 2;

  const coords = points.map((p, i) => {
    const x = padX + (points.length > 1 ? (i / (points.length - 1)) * plotW : plotW / 2);
    const y = padY + plotH - (p.tablets / maxY) * plotH;
    return { ...p, x, y };
  });
  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x} ${c.y}`).join(" ");

  return (
    <div className="insight-stack">
      <div className="insight-section">
        <h3>1. Medicine stock level</h3>
        <div className="card insight-card ref-card">
          <h4>Medicine stock overview</h4>
          {stockItems.length === 0 ? (
            <p className="empty-note">No medicines to display stock for.</p>
          ) : (
            stockItems.map((item) => (
              <div key={item.id} className="stock-overview-item">
                <div className="stock-overview-top">
                  <strong className="ref-med-title">{item.name}</strong>
                  <span className={item.isLow ? "stock-qty-low" : "stock-qty-ok"}>
                    {item.stock} / {item.baseline}
                  </span>
                </div>
                <div className="stock-meter-track">
                  <div
                    className={`stock-meter-fill ${item.isLow ? "low" : "ok"}`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
                <div className="row-sub ref-sub">{item.pct}% stock remaining</div>
              </div>
            ))
          )}
          <div className="insight-footnote ref-footnote">Updated from current medication stock.</div>
        </div>
      </div>

      <div className="insight-section">
        <h3>2. Predicted refill dates</h3>
        <div className="card insight-card ref-card">
          <h4>Upcoming medicine refills</h4>
          {stockItems.length === 0 ? (
            <p className="empty-note">No upcoming refills scheduled.</p>
          ) : (
            stockItems.map((item) => (
              <div key={item.id} className="refill-schedule-row ref-refill-row">
                <div>
                  <strong className="ref-med-title">{item.name}</strong>
                  <div className="row-sub ref-sub">Predicted depletion: {item.depletionLabel}</div>
                </div>
                <span className={`days-left-pill ${item.daysLeft <= 3 ? "urgent" : "soon"}`}>
                  {item.daysLeft} {item.daysLeft === 1 ? "day" : "days"} left
                </span>
              </div>
            ))
          )}
          <div className="insight-footnote ref-footnote">Estimated from stock and daily dose schedule.</div>
        </div>
      </div>

      <div className="insight-section">
        <h3>3. Medicine consumption trend</h3>
        <div className="row-sub" style={{ marginBottom: 10 }}>
          Tablet consumption over seven days.
        </div>
        <div className="card insight-card ref-card">
          <div className="trend-chart-wrap">
            <div className="trend-y-axis">
              <span>{maxY} tablets</span>
              <span>{Math.max(1, Math.round(maxY / 2))} tablets</span>
              <span>0 tablets</span>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="trend-svg" role="img" aria-label="7-day medicine consumption trend">
              {[0, 0.5, 1].map((frac, idx) => {
                const gy = padY + plotH * frac;
                return (
                  <line
                    key={idx}
                    x1={padX}
                    x2={W - padX}
                    y1={gy}
                    y2={gy}
                    stroke="rgba(42, 143, 148, 0.14)"
                    strokeDasharray="3 3"
                  />
                );
              })}
              <path d={linePath} fill="none" stroke="#3b82d0" strokeWidth="2.5" />
              {coords.map((c) => (
                <g key={c.date}>
                  <circle cx={c.x} cy={c.y} r="4" fill="#3b82d0">
                    <title>{`${c.label} (${c.date}): ${c.tablets} tablet${c.tablets === 1 ? "" : "s"}`}</title>
                  </circle>
                  <text x={c.x} y={H - 2} textAnchor="middle" className="trend-x-label">
                    {c.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;