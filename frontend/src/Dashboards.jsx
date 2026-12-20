import "./dashboards.css";
import axios from "axios";
import { useState, useEffect, useCallback } from "react";
import { NotificationSettings, RefillDetails, usePredictions } from "./Reminders";
import { StockRefillTrendCard } from "./App";

const ICONS = {
  home: "M3 11l9-8 9 8M5 10v10h14V10",
  users: "M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 11a4 4 0 100-8 4 4 0 000 8zM21 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  chart: "M4 19V9M10 19V5M16 19v-7M22 19H2",
  link: "M10 13a5 5 0 007.1 0l3-3a5 5 0 00-7.1-7.1l-1 1M14 11a5 5 0 00-7.1 0l-3 3a5 5 0 007.1 7.1l1-1",
  pulse: "M3 12h4l3-8 4 16 3-8h4",
};
const Icon = ({ n }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={ICONS[n]} />
  </svg>
);

const authCfg = (u) => ({ headers: { Authorization: `Bearer ${u.access_token}` } });
const errMsg = (e, fallback) => e?.response?.data?.detail || fallback;
const dayLabel = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" });
const fullDate = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const downloadCSV = (name, rows) => {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

const downloadFile = (name, text, type) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

const SLOTS = ["Morning", "Noon", "Night"];
const DEFAULT_SLOT_TIMES = {
  Morning: "08:00 AM",
  Noon: "12:30 PM",
  Night: "08:00 PM",
};
const CATEGORIES = ["General", "Diabetes", "BP", "Thyroid", "Heart", "Vitamins"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const fmtISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayISO = () => fmtISO(new Date());
const addDays = (iso, n) => {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return fmtISO(d);
};
const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
const parseMins = (t) => {
  const m = /(\d+):(\d+)\s*(AM|PM)/i.exec(t || "");
  if (!m) return 0;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === "PM") h += 12;
  return h * 60 + Number(m[2]);
};
const parseFreq = (f) => {
  if (f === "alternate") return { type: "alternate", days: [] };
  if (f && f.startsWith("days:")) return { type: "days", days: f.slice(5).split(",").filter(Boolean).map(Number) };
  return { type: "daily", days: [] };
};
const buildFreq = (type, days) => (type === "days" ? `days:${[...days].sort((x, y) => x - y).join(",")}` : type);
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

const rawSlotsOf = (m) => {
  if (Array.isArray(m?.schedules) && m.schedules.length > 0) {
    return m.schedules.map((s) => ({
      id: s.id ?? null,
      timeSlot: s.timeSlot || "Morning",
      scheduledTime: s.scheduledTime || DEFAULT_SLOT_TIMES[s.timeSlot] || "08:00 AM",
      tablets_per_dose: Math.max(1, Number(s.tablets_per_dose ?? m.tablets_per_dose ?? 1)),
    }));
  }
  return [
    {
      id: null,
      timeSlot: m?.timeSlot || "Morning",
      scheduledTime: m?.scheduledTime || "08:00 AM",
      tablets_per_dose: Math.max(1, Number(m?.tablets_per_dose ?? 1)),
    },
  ];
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

const countDoses = (m, fromISO, toISO) => {
  let n = 0;
  const slotsCount = Math.max(1, rawSlotsOf(m).length);
  const span = Math.min(daysBetween(fromISO, toISO), 4000);
  for (let i = 0; i <= span; i++) if (isDueOn(m, addDays(fromISO, i))) n += slotsCount;
  return n;
};
const endDateOf = (m) => {
  const d = new Date(m.startDate + "T00:00:00");
  d.setDate(d.getDate() + m.durationDays - 1);
  return d;
};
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
const suggestStock = (v) => {
  const today = todayISO();
  const days = v.ongoing ? 30 : courseDays(v, today);
  const tmp = { frequency: buildFreq(v.freqType, v.weekdays), startDate: today, durationDays: v.ongoing ? null : days };
  const perDay = activeSlotsFromForm(v).reduce((acc, s) => acc + Math.max(1, Number(s.tablets_per_dose || 1)), 0);
  let n = 0;
  for (let i = 0; i < days; i++) if (isDueOn(tmp, addDays(today, i))) n += perDay;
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
  const firstSlot = rawSlotsOf(m)[0];
  const s = parseMins(firstSlot?.scheduledTime || m.scheduledTime);
  const slotDesc = rawSlotsOf(m).map((sl) => `${sl.timeSlot} (${sl.scheduledTime}, ${sl.tablets_per_dose} tab)`).join(" · ");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `💊 ${m.name} (${m.dosage})`,
    dates: `${stamp(d, s)}/${stamp(d, Math.min(s + 15, 1439))}`,
    details: `${m.instructions || ""}\nSlots: ${slotDesc}\nCategory: ${m.category}\nAdded from PillSync`,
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
    rawSlotsOf(m).forEach((slot, idx) => {
      const s = parseMins(slot.scheduledTime);
      lines.push(
        "BEGIN:VEVENT",
        `UID:pillsync-${m.id}-${slot.id || idx}@pillsync.local`,
        `DTSTAMP:${now}`,
        `DTSTART:${stamp(d, s)}`,
        `DTEND:${stamp(d, Math.min(s + 15, 1439))}`,
        `RRULE:${rruleFor(m)}`,
        `SUMMARY:💊 ${m.name} (${m.dosage}) · ${slot.timeSlot}`,
        `DESCRIPTION:${(m.instructions || "").replace(/[\n,;]/g, " ")} (${slot.tablets_per_dose} tab)`,
        "BEGIN:VALARM",
        "TRIGGER:PT0M",
        "ACTION:DISPLAY",
        "DESCRIPTION:Time to take the medicine",
        "END:VALARM",
        "END:VEVENT"
      );
    });
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
};

const blankMed = () => ({
  name: "",
  dosage: "",
  tabletsPerDose: "1",
  category: "General",
  selectedSlots: ["Morning"],
  slotConfigs: {
    Morning: { id: null, scheduledTime: DEFAULT_SLOT_TIMES.Morning, tablets_per_dose: "1" },
    Noon: { id: null, scheduledTime: DEFAULT_SLOT_TIMES.Noon, tablets_per_dose: "1" },
    Night: { id: null, scheduledTime: DEFAULT_SLOT_TIMES.Night, tablets_per_dose: "1" },
  },
  freqType: "daily",
  weekdays: [],
  duration: "7",
  unit: "days",
  ongoing: false,
  stock: "7",
  startDate: todayISO(),
  instructions: "",
});

const medToForm = (m) => {
  const existing = rawSlotsOf(m);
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
  const active = selectedSlots.length ? selectedSlots : ["Morning"];

  return {
    name: m.name,
    dosage: m.dosage,
    category: m.category,
    selectedSlots: active,
    slotConfigs,
    freqType: parseFreq(m.frequency).type,
    weekdays: parseFreq(m.frequency).days,
    stock: String(m.stock),
    duration: m.durationDays ? String(m.durationDays % 7 === 0 ? m.durationDays / 7 : m.durationDays) : "7",
    unit: m.durationDays && m.durationDays % 7 === 0 ? "weeks" : "days",
    tabletsPerDose: String(slotConfigs[active[0]]?.tablets_per_dose || m.tablets_per_dose || 1),
    ongoing: !(m.durationDays && m.startDate),
    startDate: m.startDate || todayISO(),
    instructions: m.instructions || "",
  };
};

function TimeField({ value, onChange }) {
  const match = /(\d+):(\d+)\s*(AM|PM)/i.exec(value || "");
  const hour = match ? String(((Number(match[1]) + 11) % 12) + 1) : "8";
  const minute = match ? String(match[2]).padStart(2, "0").slice(0, 2) : "00";
  const period = match ? match[3].toUpperCase() : "AM";
  const emit = (h, m, p) => onChange(`${String(h).padStart(2, "0")}:${m} ${p}`);
  return (
    <div className="time-row">
      <select value={hour} onChange={(e) => emit(e.target.value, minute, period)}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => <option key={h} value={String(h)}>{String(h).padStart(2, "0")}</option>)}
      </select>
      <span className="time-colon">:</span>
      <select value={minute} onChange={(e) => emit(hour, e.target.value, period)}>
        {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0")).map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <select value={period} onChange={(e) => emit(hour, minute, e.target.value)}>
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

function MedForm({ initial, isNew, submitLabel, onSubmit, onCancel, toast }) {
  const [v, setV] = useState(initial);
  const [gcal, setGcal] = useState(false);
  const field = (p) => setV((cur) => ({ ...cur, ...p }));
  const sched = (p) =>
    setV((cur) => {
      const n = { ...cur, ...p };
      if (isNew && !("stock" in p)) n.stock = String(suggestStock(n));
      return n;
    });

  const selected = v.selectedSlots || ["Morning"];
  const configs = v.slotConfigs || {};

  const toggleSlot = (slot) => {
    const exists = selected.includes(slot);
    if (exists) {
      if (selected.length === 1) {
        toast("Keep at least one time slot selected", "error");
        return;
      }
      sched({ selectedSlots: selected.filter((s) => s !== slot) });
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
      sched({ selectedSlots: nextSelected, slotConfigs: nextConfigs });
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
    sched({
      slotConfigs: nextConfigs,
      tabletsPerDose: String(nextConfigs[firstSlot]?.tablets_per_dose || v.tabletsPerDose || "1"),
    });
  };

  const suggestion = suggestStock(v);
  const perDay = activeSlotsFromForm(v).reduce((acc, s) => acc + Math.max(1, Number(s.tablets_per_dose || 1)), 0);

  const submit = (e) => {
    e.preventDefault();
    const chosenSlots = activeSlotsFromForm(v);
    if (chosenSlots.length === 0) {
      toast("Select at least one time slot (Morning, Noon, or Night)", "error");
      return;
    }
    if (v.freqType === "days" && v.weekdays.length === 0) {
      toast("Pick at least one day of the week", "error");
      return;
    }
    onSubmit(
      {
        name: v.name,
        dosage: v.dosage,
        timeSlot: chosenSlots[0].timeSlot,
        scheduledTime: chosenSlots[0].scheduledTime,
        tablets_per_dose: chosenSlots[0].tablets_per_dose,
        schedules: chosenSlots,
        category: v.category,
        instructions: v.instructions || "As prescribed",
        frequency: buildFreq(v.freqType, v.weekdays),
        stock: Number(v.stock),
        durationDays: v.ongoing ? null : courseDays(v, v.startDate),
        startDate: v.startDate,
      },
      gcal
    );
  };

  return (
    <form onSubmit={submit}>
      <div className="form-grid">
        <div><label>Medicine Name:</label><input type="text" value={v.name} onChange={(e) => field({ name: e.target.value })} placeholder="e.g. Metformin" required /></div>
        <div><label>Dosage:</label><input type="text" value={v.dosage} onChange={(e) => field({ dosage: e.target.value })} placeholder="e.g. 500mg" required /></div>
        <div>
          <label>Category:</label>
          <select value={v.category} onChange={(e) => field({ category: e.target.value })}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        </div>
        <div>
          <label>How often:</label>
          <select value={v.freqType} onChange={(e) => sched({ freqType: e.target.value })}>
            <option value="daily">Every day</option>
            <option value="alternate">Alternate days</option>
            <option value="days">Specific days of the week</option>
          </select>
          {v.freqType === "days" && (
            <div className="chip-row">
              {WEEKDAYS.map((d, i) => (
                <button key={d} type="button" className={`chip ${v.weekdays.includes(i) ? "active" : ""}`}
                  onClick={() => sched({ weekdays: v.weekdays.includes(i) ? v.weekdays.filter((x) => x !== i) : [...v.weekdays, i] })}>
                  {d}
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ gridColumn: "1 / -1" }}>
          <label>Time Slots (pick Morning, Noon, Night in any combination):</label>
          <div className="chip-row" style={{ marginBottom: "10px" }}>
            {SLOTS.map((slot) => {
              const active = selected.includes(slot);
              return (
                <button key={slot} type="button" className={`chip ${active ? "active" : ""}`} onClick={() => toggleSlot(slot)}>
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
                    <TimeField value={cfg.scheduledTime} onChange={(t) => updateSlotCfg(slot, { scheduledTime: t })} />
                  </div>
                  <div style={{ marginTop: "8px" }}>
                    <label style={{ marginTop: 0 }}>Tablets for {slot}:</label>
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

        <div>
          <label>Course length:</label>
          <div className="duration-row">
            <input type="number" min="1" value={v.ongoing ? "" : v.duration} placeholder={v.ongoing ? "No end date" : ""}
              disabled={v.ongoing} onChange={(e) => sched({ duration: e.target.value })} required={!v.ongoing} />
            {!v.ongoing && (
              <select value={v.unit} onChange={(e) => sched({ unit: e.target.value })}>
                <option value="days">Days</option>
                <option value="weeks">Weeks</option>
                <option value="months">Months</option>
                <option value="years">Years</option>
              </select>
            )}
          </div>
          <label className="check-row"><input type="checkbox" checked={v.ongoing} onChange={(e) => sched({ ongoing: e.target.checked })} /> Ongoing (no end date)</label>
        </div>
        <div>
          <label>Tablets in hand:</label>
          <input type="number" min="0" value={v.stock} onChange={(e) => sched({ stock: e.target.value })} required />
          <div className="row-sub" style={{ marginTop: "6px" }}>
            Total per scheduled day: {perDay} tablet{perDay === 1 ? "" : "s"} · Suggested: {suggestion} tablet{suggestion === 1 ? "" : "s"}{" "}
            {v.ongoing ? "for about a month" : "for the full course"}
            {String(suggestion) !== String(v.stock) && (
              <button type="button" className="chip" style={{ marginLeft: "8px" }} onClick={() => sched({ stock: String(suggestion) })}>Use</button>
            )}
          </div>
        </div>
      </div>
      <label>Instructions:</label>
      <input type="text" value={v.instructions} onChange={(e) => field({ instructions: e.target.value })} placeholder="e.g. After breakfast" />
      {isNew && (
        <label className="check-row"><input type="checkbox" checked={gcal} onChange={(e) => setGcal(e.target.checked)} /> Also add to Google Calendar after saving</label>
      )}
      <button type="submit">{submitLabel}</button>
      <button type="button" className="secondary-btn" onClick={onCancel}>Cancel</button>
    </form>
  );
}

const StatusBadge = ({ s }) => <span className={`status-badge ${s.toLowerCase()}`}>{s}</span>;

function Meter({ percent, size = 92, label, sub }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const p = percent == null ? 0 : Math.max(0, Math.min(100, percent));
  const color = percent == null ? "#b8c7cb" : p >= 80 ? "#2fb59b" : p >= 50 ? "#e0a526" : "#e5574e";
  return (
    <div className="meter">
      <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`${label || "Adherence"}: ${percent == null ? "no data" : p + " percent"}`}>
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(42,143,148,0.15)" strokeWidth="12" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} transform="rotate(-90 60 60)" />
        <text x="60" y="68" textAnchor="middle" fontSize="26" fontWeight="600" fill="#155a63">{percent == null ? "–" : `${p}%`}</text>
      </svg>
      {label && <div className="meter-label">{label}</div>}
      {sub && <div className="row-sub">{sub}</div>}
    </div>
  );
}

function HistoryBars({ series }) {
  const max = Math.max(1, ...series.map((s) => s.taken + s.missed));
  const H = 120;
  return (
    <>
      <div className="bars">
        {series.map((s) => (
          <div className="bar-col" key={s.date} title={`${fullDate(s.date)}: ${s.taken} taken, ${s.missed} missed`}>
            <div className="bar-stack">
              <div className="bar-taken" style={{ height: (s.taken / max) * H }} />
              <div className="bar-missed" style={{ height: (s.missed / max) * H }} />
            </div>
            <span className="bar-label">{dayLabel(s.date)}</span>
          </div>
        ))}
      </div>
      <div className="legend-inline">
        <span><span className="dot green" />Taken</span>
        <span><span className="dot red" />Missed</span>
      </div>
    </>
  );
}

function PctBar({ pct }) {
  const color = pct == null ? "#b8c7cb" : pct >= 80 ? "#2fb59b" : pct >= 50 ? "#e0a526" : "#e5574e";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 160 }}>
      <div className="stock-bar" style={{ flex: 1 }}>
        <div style={{ width: `${pct || 0}%`, background: color }} />
      </div>
      <strong style={{ width: 44, textAlign: "right" }}>{pct == null ? "–" : `${pct}%`}</strong>
    </div>
  );
}

function Shell({ logo, user, nav, page, setPage, onLogout, title, sub, children }) {
  return (
    <div>
      <nav className="navbar wide">
        {logo}
        <div className="nav-right">
          <span className="role-badge">{user.role}</span>
          <button className="logout-btn" onClick={onLogout}>Logout</button>
        </div>
      </nav>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="sidebar-section-label">Menu</div>
          {nav.map(([key, label, icon, badge]) => (
            <button key={key} type="button" className={`sidebar-btn ${page === key ? "active" : ""}`} onClick={() => setPage(key)}>
              <Icon n={icon} />
              <span>{label}</span>
              {badge > 0 && <span className="nav-badge">{badge}</span>}
            </button>
          ))}
          <div className="sidebar-footer">
            <div className="avatar">{(user.full_name || "?").charAt(0).toUpperCase()}</div>
            <div>
              <strong>{user.full_name}</strong>
              <span>{user.role}</span>
            </div>
          </div>
        </aside>
        <main className="main-workspace">
          <div className="page-head">
            <h1>{title}</h1>
            <p>{sub}</p>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

const alertClass = { high: "error", medium: "warn", low: "info" };

function DoseRow({ d, onMark }) {
  return (
    <div className="reminder-row">
      <div>
        <strong>{d.scheduled_time} — {d.medicine_name} ({d.dosage})</strong>
        {d.overdue && <span className="low-stock">Overdue</span>}
        <div className="row-sub">{d.time_slot} · {d.instructions}</div>
      </div>
      {onMark ? (
        <div className="reminder-actions">
          <button type="button" className={`btn-pill-taken ${d.status === "Taken" ? "done" : ""}`} onClick={() => onMark(d.medication_id, "Taken", d.schedule_id)}>
            {d.status === "Taken" ? "✓ Taken" : "Mark Taken"}
          </button>
          <button type="button" className={`btn-pill-missed ${d.status === "Missed" ? "done" : ""}`} onClick={() => onMark(d.medication_id, "Missed", d.schedule_id)}>
            {d.status === "Missed" ? "✗ Missed" : "Missed"}
          </button>
          {d.status !== "Pending" && (
            <button type="button" className="btn-pill-skip" onClick={() => onMark(d.medication_id, "Pending", d.schedule_id)}>Clear</button>
          )}
        </div>
      ) : (
        <StatusBadge s={d.status} />
      )}
    </div>
  );
}

export function CaregiverDashboard({ user, api, logo, onLogout, toast }) {
  const [page, setPage] = useState("overview");
  const [patients, setPatients] = useState(null);
  const [failed, setFailed] = useState(false);
  const [sel, setSel] = useState(null);
  const [filter, setFilter] = useState("all");
  const predictions = usePredictions(api, user, patients);

  const [caregiverProfile, setCaregiverProfile] = useState({ contact_number: "", details: "" });
  const [editCaregiverProfile, setEditCaregiverProfile] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${api}/caregiver/overview`, authCfg(user));
      setPatients(res.data.patients);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [api, user]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const loadCaregiverProfile = useCallback(async () => {
    try {
      setProfileLoading(true);
      const res = await axios.get(`${api}/caregiver/profile`, authCfg(user));
      setCaregiverProfile({
        contact_number: res.data.contact_number || "",
        details: res.data.details || "",
      });
    } catch (err) {
      toast(errMsg(err, "Could not load caregiver profile"), "error");
    } finally {
      setProfileLoading(false);
    }
  }, [api, user, toast]);

  useEffect(() => {
    if (page === "profile") loadCaregiverProfile();
  }, [page, loadCaregiverProfile]);

  const saveCaregiverProfile = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.put(`${api}/caregiver/profile`, caregiverProfile, authCfg(user));
      setCaregiverProfile({
        contact_number: res.data.contact_number || "",
        details: res.data.details || "",
      });
      setEditCaregiverProfile(false);
      toast("Caregiver profile updated!");
    } catch (err) {
      toast(errMsg(err, "Failed to update caregiver profile"), "error");
    }
  };

  const mark = async (id, status, scheduleId = null) => {
    try {
      const body = scheduleId ? { status, schedule_id: scheduleId } : { status };
      await axios.patch(`${api}/medications/${id}/status`, body, authCfg(user));
      toast(
        status === "Taken"
          ? "Dose marked as Taken!"
          : status === "Missed"
          ? "Dose marked as Missed"
          : "Status cleared",
        status === "Missed" ? "error" : "success"
      );
      load();
    } catch (err) {
      console.error("Status update error:", err.response?.data || err);
      toast(errMsg(err, "Failed to update status"), "error");
    }
  };

  const [editInfo, setEditInfo] = useState(false);
  const [info, setInfo] = useState({});
  const [medForm, setMedForm] = useState(null);
  useEffect(() => {
    setEditInfo(false);
    setMedForm(null);
  }, [sel, page]);

  const startEditInfo = (p) => {
    setInfo({
      full_name: p.full_name,
      age: p.age ?? "",
      medical_conditions: p.medical_conditions || "",
      emergency_contact: p.emergency_contact || "",
    });
    setEditInfo(true);
  };

  const saveInfo = async (e, pid) => {
    e.preventDefault();
    try {
      await axios.put(
        `${api}/caregiver/patients/${pid}/info`,
        {
          full_name: info.full_name,
          age: info.age === "" ? null : Number(info.age),
          medical_conditions: info.medical_conditions,
          emergency_contact: info.emergency_contact,
        },
        authCfg(user)
      );
      toast("Patient info updated!");
      setEditInfo(false);
      load();
    } catch (err) {
      toast(errMsg(err, "Failed to update info"), "error");
    }
  };

  const addMed = async (pid, payload, gcal) => {
    const popup = gcal ? window.open("", "_blank") : null;
    try {
      const res = await axios.post(`${api}/caregiver/patients/${pid}/medications`, payload, authCfg(user));
      if (popup) popup.location.href = gcalLink(res.data);
      toast(`${res.data.name} added!`);
      setMedForm(null);
      load();
    } catch (err) {
      if (popup) popup.close();
      toast(errMsg(err, "Failed to add medicine"), "error");
    }
  };

  const saveMed = async (id, payload) => {
    try {
      const res = await axios.put(`${api}/caregiver/medications/${id}`, payload, authCfg(user));
      toast(`${res.data.name} updated!`);
      setMedForm(null);
      load();
    } catch (err) {
      toast(errMsg(err, "Failed to update medicine"), "error");
    }
  };

  const removeMed = async (m) => {
    if (!window.confirm(`Remove ${m.name}?`)) return;
    try {
      await axios.delete(`${api}/caregiver/medications/${m.id}`, authCfg(user));
      toast(`${m.name} removed`, "error");
      load();
    } catch (err) {
      toast(errMsg(err, "Failed to remove medicine"), "error");
    }
  };

  const refillMed = async (m) => {
    const input = window.prompt(`How many tablets were added for ${m.name}?`, "10");
    if (input === null) return;
    const n = parseInt(input, 10);
    if (!n || n < 1) {
      toast("Enter a valid number of tablets", "error");
      return;
    }
    const { id, ...rest } = m;
    try {
      await axios.put(`${api}/caregiver/medications/${id}`, { ...rest, stock: m.stock + n }, authCfg(user));
      toast(`Refilled! ${m.name} now has ${m.stock + n} tablets.`);
      load();
    } catch (err) {
      toast(errMsg(err, "Failed to refill"), "error");
    }
  };

  const list = patients || [];
  const current = list.find((p) => p.patient_id === sel) || list[0];
  const allAlerts = list
    .flatMap((p) => p.alerts.map((a) => ({ ...a, patient: p.full_name, patient_id: p.patient_id })))
    .sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.level] - { high: 0, medium: 1, low: 2 }[b.level]));
  const dosesToday = list.reduce((n, p) => n + p.today.length, 0);
  const takenToday = list.reduce((n, p) => n + p.today.filter((d) => d.status === "Taken").length, 0);
  const t7 = list.reduce((n, p) => n + p.taken_7d, 0);
  const m7 = list.reduce((n, p) => n + p.missed_7d, 0);
  const overall = t7 + m7 ? Math.round((t7 / (t7 + m7)) * 100) : null;
  const urgent = allAlerts.filter((a) => a.level !== "low").length;

  const titles = {
    overview: ["Caregiver Overview", "Everyone you look after, at a glance."],
    patients: ["Patients", "Today's doses, medicines and stock for each patient."],
    alerts: ["Alerts", "Missed or overdue doses, low stock and ending courses."],
    reports: ["Reports", "Seven-day adherence for each patient."],
    profile: ["My Profile", "Manage your caregiver contact details."],
  };

  const openPatient = (id) => { setSel(id); setPage("patients"); };

  const emptyNote = (
    <div className="card">
      <p className="empty-note">
        No patients are linked to your account yet. Ask an admin to link you, using your email: <strong>{user.email}</strong>.
      </p>
    </div>
  );

  return (
    <Shell
      logo={logo} user={user} onLogout={onLogout} page={page} setPage={setPage}
      title={titles[page][0]} sub={titles[page][1]}
      nav={[
        ["overview", "Overview", "home"],
        ["patients", "Patients", "users"],
        ["alerts", "Alerts", "alert", urgent],
        ["reports", "Reports", "chart"],
        ["profile", "My Profile", "user"],
      ]}
    >
      {failed && !patients && <div className="card"><p className="empty-note">Could not load your patients. Check that the backend is running, then log in again.</p></div>}
      {!patients && !failed && <p className="empty-note">Loading…</p>}
      {patients && list.length === 0 && emptyNote}

      {patients && list.length > 0 && page === "overview" && (
        <>
          <div className="stats-grid">
            <div className="stat-card"><div className="stat-label">Patients</div><div className="stat-value">{list.length}</div></div>
            <div className="stat-card"><div className="stat-label">Doses taken today</div><div className="stat-value">{takenToday} / {dosesToday}</div></div>
            <div className="stat-card"><div className="stat-label">Needs attention</div><div className="stat-value" style={{ color: urgent ? "#c0362c" : undefined }}>{urgent}</div></div>
            <div className="stat-card"><div className="stat-label">7-day adherence</div><div className="stat-value">{overall == null ? "–" : `${overall}%`}</div></div>
          </div>

          <div className="patient-grid">
            {list.map((p) => {
              const taken = p.today.filter((d) => d.status === "Taken").length;
              const missed = p.today.filter((d) => d.status === "Missed").length;
              const overdue = p.today.filter((d) => d.overdue).length;
              const stockIssues = p.alerts.filter((a) => a.title.includes("stock")).length;
              const pct = p.today.length ? (taken / p.today.length) * 100 : 0;
              return (
                <div key={p.patient_id} className="card patient-card" onClick={() => openPatient(p.patient_id)}>
                  <div className="patient-top">
                    <Meter percent={p.adherence_7d} />
                    <div>
                      <h2>{p.full_name}</h2>
                      <div className="row-sub">7-day adherence · {p.taken_7d} taken, {p.missed_7d} missed</div>
                    </div>
                  </div>
                  <div className="stock-line"><span>Today</span><span>{taken} of {p.today.length} taken</span></div>
                  <div className="stock-bar"><div style={{ width: `${pct}%` }} /></div>
                  <div className="chip-line">
                    {missed > 0 && <span className="warn-chip red">{missed} missed</span>}
                    {overdue > 0 && <span className="warn-chip">{overdue} overdue</span>}
                    {stockIssues > 0 && <span className="warn-chip">{stockIssues} low stock</span>}
                    {missed === 0 && overdue === 0 && stockIssues === 0 && <span className="warn-chip green">All good</span>}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card">
            <div className="card-header">
              <h2>Needs attention</h2>
              <button type="button" className="btn-pill-edit" onClick={() => setPage("alerts")}>View all</button>
            </div>
            {allAlerts.length === 0 && <p className="empty-note">Nothing needs attention right now.</p>}
            {allAlerts.slice(0, 5).map((a, i) => (
              <div key={i} className={`notif ${alertClass[a.level]}`}>
                <strong>{a.patient}: {a.title}</strong>
                <span>{a.text}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {patients && current && page === "patients" && (() => {
        const activeMeds = current.medications.filter((m) => !m.course.completed);
        const firstName = current.full_name.split(" ")[0];
        return (
          <div className="grid-2" style={{ gridTemplateColumns: "260px 1fr" }}>
            <div className="card">
              <h2>Your patients</h2>
              <div className="patient-picker">
                {list.map((p) => (
                  <button key={p.patient_id} type="button" className={`sidebar-btn ${current.patient_id === p.patient_id ? "active" : ""}`} onClick={() => setSel(p.patient_id)}>
                    <span>{p.full_name}</span>
                    {p.alerts.filter((a) => a.level !== "low").length > 0 && <span className="nav-badge">{p.alerts.filter((a) => a.level !== "low").length}</span>}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="card">
                {editInfo ? (
                  <form onSubmit={(e) => saveInfo(e, current.patient_id)}>
                    <h2>Edit patient info</h2>
                    <div className="form-grid">
                      <div><label>Full name:</label><input type="text" value={info.full_name} onChange={(e) => setInfo({ ...info, full_name: e.target.value })} required /></div>
                      <div><label>Age:</label><input type="number" min="0" max="120" value={info.age} onChange={(e) => setInfo({ ...info, age: e.target.value })} /></div>
                      <div><label>Medical conditions:</label><input type="text" value={info.medical_conditions} onChange={(e) => setInfo({ ...info, medical_conditions: e.target.value })} placeholder="e.g. Diabetes, high BP" /></div>
                      <div><label>Emergency contact:</label><input type="text" value={info.emergency_contact} onChange={(e) => setInfo({ ...info, emergency_contact: e.target.value })} placeholder="Name and phone number" /></div>
                    </div>
                    <button type="submit">Save changes</button>
                    <button type="button" className="secondary-btn" onClick={() => setEditInfo(false)}>Cancel</button>
                  </form>
                ) : (
                  <>
                    <div className="card-header">
                      <h2>{current.full_name}</h2>
                      <div className="reminder-actions">
                        <button type="button" className="btn-pill-edit" onClick={() => startEditInfo(current)}>Edit info</button>
                        <Meter percent={current.adherence_7d} size={72} />
                      </div>
                    </div>
                    <div className="info-grid">
                      <div><small>Email</small><span>{current.email}</span></div>
                      <div><small>Age</small><span>{current.age || "Not set"}</span></div>
                      <div><small>Conditions</small><span>{current.medical_conditions || "Not set"}</span></div>
                      <div><small>Emergency contact</small><span>{current.emergency_contact || "Not set"}</span></div>
                    </div>
                  </>
                )}
              </div>

              <div className="card">
                <h2>Today's doses</h2>
                {current.today.length === 0 && <p className="empty-note">No doses due today.</p>}
                {current.today.map((d, idx) => <DoseRow key={`${d.medication_id}-${d.schedule_id || idx}`} d={d} onMark={mark} />)}
              </div>

              <div className="card">
                <div className="card-header">
                  <h2>Medicines</h2>
                  <div className="reminder-actions" style={{ flexWrap: "wrap" }}>
                    {activeMeds.length > 0 && (
                      <button type="button" className="btn-pill-edit"
                        onClick={() => downloadFile(`pillsync-${firstName.toLowerCase()}-medicines.ics`, buildICS(activeMeds.map((m) => m.raw)), "text/calendar")}>
                        Download calendar (.ics)
                      </button>
                    )}
                    <button type="button" className="primary-btn" onClick={() => setMedForm("new")}>+ Add medicine</button>
                  </div>
                </div>

                {medForm === "new" && (
                  <div className="card med-card editing" style={{ boxShadow: "none", marginBottom: 22 }}>
                    <h2>New medicine for {firstName}</h2>
                    <MedForm key="new" isNew initial={blankMed()} submitLabel="Add to schedule" toast={toast}
                      onSubmit={(payload, gcal) => addMed(current.patient_id, payload, gcal)} onCancel={() => setMedForm(null)} />
                  </div>
                )}

                {current.medications.length === 0 && medForm !== "new" && <p className="empty-note">No medicines added yet.</p>}
                <div className="med-grid">
                  {current.medications.map((m) => {
                    const slotDetails = rawSlotsOf(m.raw).map((s) => `${s.timeSlot} (${s.scheduledTime}, ${s.tablets_per_dose} tab)`).join(" · ");
                    return medForm === m.medication_id ? (
                      <div key={m.medication_id} className="card med-card editing" style={{ boxShadow: "none" }}>
                        <h2>Edit medicine</h2>
                        <MedForm key={m.medication_id} initial={medToForm(m.raw)} submitLabel="Save changes" toast={toast}
                          onSubmit={(payload) => saveMed(m.medication_id, payload)} onCancel={() => setMedForm(null)} />
                      </div>
                    ) : (
                      <div key={m.medication_id} className={`card med-card ${m.course.completed ? "done" : ""}`} style={{ boxShadow: "none" }}>
                        <div className="card-header">
                          <h2>{m.medicine_name}</h2>
                          <span className="category-tag">{m.category}</span>
                        </div>
                        <div className="row-sub">{m.dosage} · {slotDetails}</div>
                        <div className="row-sub">{m.frequency}</div>
                        <div className="stock-line">
                          <span>Course</span>
                          <span>{m.course.ongoing ? "Ongoing" : m.course.completed ? "Completed" : `Day ${m.course.day} of ${m.course.total}`}</span>
                        </div>
                        <div className="stock-line">
                          <span>Tablets in hand</span>
                          <span>{m.stock} {(predictions[m.medication_id]?.refill_needed ?? m.needs_refill) && <span className="low-stock">Refill</span>}</span>
                        </div>
                        <RefillDetails p={predictions[m.medication_id]} />
                        <div className="reminder-actions" style={{ marginTop: "16px", flexWrap: "wrap" }}>
                          <button type="button" className="btn-pill-edit" onClick={() => setMedForm(m.medication_id)}>Edit</button>
                          <button type="button" className="btn-pill-edit" onClick={() => refillMed(m.raw)}>+ Refill</button>
                          {!m.course.completed && (
                            <a className="btn-pill-edit" href={gcalLink(m.raw)} target="_blank" rel="noreferrer">Add to Google Calendar</a>
                          )}
                          <button type="button" className="btn-pill-missed" onClick={() => removeMed(m.raw)}>Remove</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {patients && list.length > 0 && page === "alerts" && (
        <div className="card">
          <div className="filter-row">
            {[["all", "All"], ["high", "Urgent"], ["medium", "Warnings"], ["low", "Info"]].map(([k, l]) => (
              <button key={k} type="button" className={`chip ${filter === k ? "active" : ""}`} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          {allAlerts.filter((a) => filter === "all" || a.level === filter).length === 0 && <p className="empty-note">You're all caught up.</p>}
          {allAlerts.filter((a) => filter === "all" || a.level === filter).map((a, i) => (
            <div key={i} className={`notif ${alertClass[a.level]}`} style={{ cursor: "pointer" }} onClick={() => openPatient(a.patient_id)}>
              <strong>{a.patient}: {a.title}</strong>
              <span>{a.text}</span>
            </div>
          ))}
        </div>
      )}

      {patients && list.length > 0 && page === "reports" && (
        <>
          <div className="card">
            <div className="card-header">
              <h2>Last 7 days · all patients</h2>
              <button
                type="button" className="primary-btn"
                onClick={() => downloadCSV("pillsync-caregiver-report.csv", [
                  ["Patient", "Date", "Taken", "Missed"],
                  ...list.flatMap((p) => p.history.map((h) => [p.full_name, h.date, h.taken, h.missed])),
                ])}
              >
                Download CSV
              </button>
            </div>
            <div className="meters"><Meter percent={overall} size={110} label="Overall adherence" sub={`${t7} taken · ${m7} missed`} /></div>
          </div>
          {list.map((p) => (
            <div className="card" key={p.patient_id}>
              <div className="card-header">
                <h2>{p.full_name}</h2>
                <span className="time-chip">{p.adherence_7d == null ? "No data" : `${p.adherence_7d}%`}</span>
              </div>
              <HistoryBars series={p.history} />
            </div>
          ))}
        </>
      )}

      {page === "profile" && (
        <div className="card">
          {profileLoading ? (
            <p className="empty-note">Loading profile...</p>
          ) : editCaregiverProfile ? (
            <form onSubmit={saveCaregiverProfile}>
              <h2>Edit my profile</h2>
              <div className="form-grid">
                <div>
                  <label>Contact number:</label>
                  <input
                    type="tel"
                    value={caregiverProfile.contact_number}
                    onChange={(e) => setCaregiverProfile({ ...caregiverProfile, contact_number: e.target.value })}
                    placeholder="Enter your contact number"
                  />
                </div>
                <div>
                  <label>Relationship with patient:</label>
                  <input
                    type="text"
                    value={caregiverProfile.details}
                    onChange={(e) => setCaregiverProfile({ ...caregiverProfile, details: e.target.value })}
                    placeholder="e.g. Parent, Spouse, Child, Guardian"
                  />
                </div>
              </div>
              <button type="submit">Save changes</button>
              <button type="button" className="secondary-btn" onClick={() => setEditCaregiverProfile(false)}>Cancel</button>
            </form>
          ) : (
            <>
              <div className="card-header">
                <h2>My Profile</h2>
                <button type="button" className="btn-pill-edit" onClick={() => setEditCaregiverProfile(true)}>Edit profile</button>
              </div>
              <div className="info-grid">
                <div><small>Full name</small><span>{user.full_name}</span></div>
                <div><small>Email</small><span>{user.email}</span></div>
                <div><small>Contact number</small><span>{caregiverProfile.contact_number || "Not set"}</span></div>
                <div><small>Relationship with patient</small><span>{caregiverProfile.details || "Not set"}</span></div>
              </div>
            </>
          )}
        </div>
      )}
      {page === "profile" && <NotificationSettings api={api} user={user} toast={toast} />}
    </Shell>
  );
}

export function AdminDashboard({ user, api, logo, onLogout, toast }) {
  const [page, setPage] = useState("overview");
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [links, setLinks] = useState([]);
  const [activity, setActivity] = useState([]);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [cg, setCg] = useState("");
  const [pt, setPt] = useState("");
  const [adh, setAdh] = useState(null);
  const [adhDays, setAdhDays] = useState(7);

  const loadAll = useCallback(async () => {
    try {
      const cfg = authCfg(user);
      const [s, u, l, a] = await Promise.all([
        axios.get(`${api}/admin/stats`, cfg),
        axios.get(`${api}/admin/users/detail`, cfg),
        axios.get(`${api}/admin/links`, cfg),
        axios.get(`${api}/admin/activity`, cfg),
      ]);
      setStats(s.data);
      setUsers(u.data);
      setLinks(l.data);
      setActivity(a.data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [api, user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (page !== "adherence") return;
    axios
      .get(`${api}/admin/adherence?days=${adhDays}`, authCfg(user))
      .then((r) => setAdh(r.data))
      .catch(() => toast("Could not load adherence", "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, adhDays, api, user]);

  const changeRole = async (u, role) => {
    try {
      await axios.put(`${api}/admin/users/${u.id}/role`, { role }, authCfg(user));
      toast(`${u.full_name} is now a ${role}`);
      loadAll();
    } catch (e) {
      toast(errMsg(e, "Could not change role"), "error");
    }
  };

  const removeUser = async (u) => {
    if (!window.confirm(`Delete ${u.full_name}? Their medicines, history and links will be removed. This cannot be undone.`)) return;
    try {
      await axios.delete(`${api}/admin/users/${u.id}`, authCfg(user));
      toast(`${u.full_name} deleted`, "error");
      loadAll();
    } catch (e) {
      toast(errMsg(e, "Could not delete user"), "error");
    }
  };

  const addLink = async () => {
    if (!cg || !pt) {
      toast("Pick a caregiver and a patient", "error");
      return;
    }
    try {
      await axios.post(`${api}/admin/links`, { caregiver_id: Number(cg), patient_id: Number(pt) }, authCfg(user));
      toast("Caregiver linked to patient");
      setCg("");
      setPt("");
      loadAll();
    } catch (e) {
      toast(errMsg(e, "Could not link"), "error");
    }
  };

  const unlink = async (l) => {
    try {
      await axios.delete(`${api}/admin/links/${l.caregiver_id}/${l.patient_id}`, authCfg(user));
      toast("Link removed", "error");
      loadAll();
    } catch (e) {
      toast(errMsg(e, "Could not remove link"), "error");
    }
  };

  const caregivers = users.filter((u) => u.role === "caregiver");
  const patients = users.filter((u) => u.role === "patient");
  const shown = users.filter(
    (u) =>
      (roleFilter === "all" || u.role === roleFilter) &&
      `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase())
  );

  const titles = {
    overview: ["Admin Overview", "System-wide health of PillSync."],
    users: ["Users", "Search accounts, change roles or remove users."],
    adherence: ["Adherence", "How well patients take their medicines, and how each caregiver's patients are doing."],
    links: ["Care Links", "Connect caregivers to the patients they look after."],
    activity: ["Activity", "Latest recorded doses across all patients."],
  };

  return (
    <Shell
      logo={logo} user={user} onLogout={onLogout} page={page} setPage={setPage}
      title={titles[page][0]} sub={titles[page][1]}
      nav={[
        ["overview", "Overview", "home"],
        ["users", "Users", "users"],
        ["adherence", "Adherence", "chart"],
        ["links", "Care Links", "link"],
        ["activity", "Activity", "pulse"],
      ]}
    >
      {failed && !stats && <div className="card"><p className="empty-note">Could not load admin data. Check that the backend is running and that you're logged in as an admin.</p></div>}
      {!stats && !failed && <p className="empty-note">Loading…</p>}

      {stats && page === "overview" && (
        <>
          <div className="stats-grid">
            <div className="stat-card"><div className="stat-label">Total users</div><div className="stat-value">{stats.users.total}</div></div>
            <div className="stat-card"><div className="stat-label">Patients</div><div className="stat-value">{stats.users.patient}</div></div>
            <div className="stat-card"><div className="stat-label">Caregivers</div><div className="stat-value">{stats.users.caregiver}</div></div>
            <div className="stat-card"><div className="stat-label">Admins</div><div className="stat-value">{stats.users.admin}</div></div>
          </div>
          <div className="stats-grid">
            <div className="stat-card"><div className="stat-label">Active medicines</div><div className="stat-value">{stats.medications.active}</div></div>
            <div className="stat-card"><div className="stat-label">Medicines needing refill</div><div className="stat-value" style={{ color: stats.medications.low_stock ? "#c0362c" : undefined }}>{stats.medications.low_stock}</div></div>
            <div className="stat-card"><div className="stat-label">Care links</div><div className="stat-value">{stats.links}</div></div>
            <div className="stat-card"><div className="stat-label">7-day adherence</div><div className="stat-value">{stats.adherence_7d == null ? "–" : `${stats.adherence_7d}%`}</div></div>
          </div>

          <div className="grid-2">
            <div className="card">
              <h2>Doses over the last 7 days</h2>
              <HistoryBars series={stats.series} />
            </div>
            <div className="card">
              <h2>Needs refill</h2>
              {stats.low_stock_list.length === 0 && <p className="empty-note">Every medicine has enough tablets.</p>}
              {stats.low_stock_list.map((s, i) => (
                <div key={i} className="reminder-row">
                  <div>
                    <strong>{s.medicine_name}</strong>
                    <div className="row-sub">{s.patient_name} · {s.note}</div>
                  </div>
                  <span className={`status-badge ${s.level === "Critical" ? "missed" : "pending"}`}>{s.level}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>Recent activity</h2>
              <button type="button" className="btn-pill-edit" onClick={() => setPage("activity")}>View all</button>
            </div>
            {activity.length === 0 && <p className="empty-note">No doses recorded yet.</p>}
            {activity.slice(0, 6).map((a, i) => (
              <div key={i} className="reminder-row">
                <div>
                  <strong>{a.patient_name}: {a.medicine_name} {a.dosage && `(${a.dosage})`}</strong>
                  <div className="row-sub">{fullDate(a.date)}</div>
                </div>
                <StatusBadge s={a.status} />
              </div>
            ))}
          </div>
        </>
      )}

      {stats && page === "users" && (
        <div className="card">
          <div className="toolbar">
            <input type="text" placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="all">All roles</option>
              <option value="patient">Patients</option>
              <option value="caregiver">Caregivers</option>
              <option value="admin">Admins</option>
            </select>
          </div>
          <div className="dash-table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Name</th><th>Email</th><th>Role</th><th>Medicines</th><th>Links</th><th></th></tr>
              </thead>
              <tbody>
                {shown.length === 0 && <tr><td colSpan="6" className="empty-note">No users match.</td></tr>}
                {shown.map((u) => {
                  const me = u.id === user.id;
                  return (
                    <tr key={u.id}>
                      <td><strong>{u.full_name}</strong>{me && <span className="category-tag" style={{ marginLeft: 8 }}>You</span>}</td>
                      <td>{u.email}</td>
                      <td>
                        {me ? (
                          <span className={`role-pill ${u.role}`}>{u.role}</span>
                        ) : (
                          <select className="select-inline" value={u.role} onChange={(e) => changeRole(u, e.target.value)}>
                            <option value="patient">Patient</option>
                            <option value="caregiver">Caregiver</option>
                            <option value="admin">Admin</option>
                          </select>
                        )}
                      </td>
                      <td>{u.medications}</td>
                      <td>{u.role === "admin" ? "–" : u.linked}</td>
                      <td>{!me && <button type="button" className="btn-danger" onClick={() => removeUser(u)}>Delete</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {stats && page === "links" && (
        <>
          <div className="card">
            <h2>Link a caregiver to a patient</h2>
            <div className="link-form">
              <div>
                <label>Caregiver:</label>
                <select value={cg} onChange={(e) => setCg(e.target.value)}>
                  <option value="">Select caregiver</option>
                  {caregivers.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.email})</option>)}
                </select>
              </div>
              <div>
                <label>Patient:</label>
                <select value={pt} onChange={(e) => setPt(e.target.value)}>
                  <option value="">Select patient</option>
                  {patients.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.email})</option>)}
                </select>
              </div>
              <button type="button" className="primary-btn" onClick={addLink}>Link</button>
            </div>
            {(caregivers.length === 0 || patients.length === 0) && (
              <p className="empty-note">You need at least one caregiver and one patient account before you can link them.</p>
            )}
          </div>

          <div className="card">
            <h2>Existing links</h2>
            {links.length === 0 && <p className="empty-note">No links yet.</p>}
            {links.map((l) => (
              <div key={`${l.caregiver_id}-${l.patient_id}`} className="reminder-row">
                <div>
                  <strong>{l.caregiver_name} → {l.patient_name}</strong>
                  <div className="row-sub">{l.caregiver_email} · {l.patient_email}</div>
                </div>
                <button type="button" className="btn-danger" onClick={() => unlink(l)}>Unlink</button>
              </div>
            ))}
          </div>
        </>
      )}

      {stats && page === "adherence" && (
        <>
          <div className="filter-row">
            {[7, 14, 30].map((d) => (
              <button key={d} type="button" className={`chip ${adhDays === d ? "active" : ""}`} onClick={() => setAdhDays(d)}>Last {d} days</button>
            ))}
          </div>
          {!adh && <p className="empty-note">Loading…</p>}
          {adh && (
            <>
              <div className="stats-grid">
                <div className="stat-card"><div className="stat-label">Overall patient adherence</div><div className="stat-value">{adh.patient_overall == null ? "–" : `${adh.patient_overall}%`}</div></div>
                <div className="stat-card"><div className="stat-label">Patients below 50%</div><div className="stat-value" style={{ color: adh.patients.some((p) => p.adherence != null && p.adherence < 50) ? "#c0362c" : undefined }}>{adh.patients.filter((p) => p.adherence != null && p.adherence < 50).length}</div></div>
                <div className="stat-card"><div className="stat-label">Patients with no data</div><div className="stat-value">{adh.patients.filter((p) => p.adherence == null).length}</div></div>
                <div className="stat-card"><div className="stat-label">Caregivers</div><div className="stat-value">{adh.caregivers.length}</div></div>
              </div>

              <div className="card">
                <div className="card-header">
                  <h2>Patients</h2>
                  <button type="button" className="primary-btn"
                    onClick={() => downloadCSV(`pillsync-patient-adherence-${adh.days}d.csv`, [
                      ["Patient", "Email", "Taken", "Missed", "Adherence %", "Caregivers"],
                      ...adh.patients.map((p) => [p.full_name, p.email, p.taken, p.missed, p.adherence ?? "", p.caregivers.join("; ")]),
                    ])}>
                    Download CSV
                  </button>
                </div>
                <div className="dash-table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Patient</th><th>Adherence</th><th>Taken</th><th>Missed</th><th>Caregivers</th></tr></thead>
                    <tbody>
                      {adh.patients.length === 0 && <tr><td colSpan="5" className="empty-note">No patients yet.</td></tr>}
                      {adh.patients.map((p) => (
                        <tr key={p.id}>
                          <td><strong>{p.full_name}</strong><div className="row-sub">{p.email}</div></td>
                          <td><PctBar pct={p.adherence} /></td>
                          <td>{p.taken}</td>
                          <td style={{ color: p.missed ? "#c0362c" : undefined }}>{p.missed}</td>
                          <td>{p.caregivers.length ? p.caregivers.join(", ") : <span className="row-sub">None linked</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <h2>Caregivers</h2>
                  <button type="button" className="primary-btn"
                    onClick={() => downloadCSV(`pillsync-caregiver-adherence-${adh.days}d.csv`, [
                      ["Caregiver", "Email", "Patients", "Taken", "Missed", "Adherence %"],
                      ...adh.caregivers.map((c) => [c.full_name, c.email, c.patient_count, c.taken, c.missed, c.adherence ?? ""]),
                    ])}>
                    Download CSV
                  </button>
                </div>
                <p className="row-sub" style={{ marginTop: 0 }}>A caregiver's adherence is the combined adherence of all the patients linked to them.</p>
                <div className="dash-table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Caregiver</th><th>Patients</th><th>Adherence</th><th>Taken</th><th>Missed</th><th>Per patient</th></tr></thead>
                    <tbody>
                      {adh.caregivers.length === 0 && <tr><td colSpan="6" className="empty-note">No caregivers yet.</td></tr>}
                      {adh.caregivers.map((c) => (
                        <tr key={c.id}>
                          <td><strong>{c.full_name}</strong><div className="row-sub">{c.email}</div></td>
                          <td>{c.patient_count}</td>
                          <td><PctBar pct={c.adherence} /></td>
                          <td>{c.taken}</td>
                          <td style={{ color: c.missed ? "#c0362c" : undefined }}>{c.missed}</td>
                          <td>
                            {c.patients.length === 0 && <span className="row-sub">No patients linked</span>}
                            <div className="chip-line" style={{ marginTop: 0 }}>
                              {c.patients.map((p, i) => (
                                <span key={i} className={`warn-chip ${p.adherence == null ? "" : p.adherence >= 80 ? "green" : p.adherence >= 50 ? "" : "red"}`}>
                                  {p.name} · {p.adherence == null ? "–" : `${p.adherence}%`}
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {stats && page === "activity" && (
        <div className="card">
          <div className="card-header">
            <h2>Recent doses</h2>
            <button
              type="button" className="primary-btn"
              onClick={() => downloadCSV("pillsync-activity.csv", [
                ["Date", "Patient", "Medicine", "Dosage", "Status"],
                ...activity.map((a) => [a.date, a.patient_name, a.medicine_name, a.dosage, a.status]),
              ])}
            >
              Download CSV
            </button>
          </div>
          {activity.length === 0 && <p className="empty-note">No doses recorded yet.</p>}
          {activity.map((a, i) => (
            <div key={i} className="reminder-row">
              <div>
                <strong>{a.patient_name}: {a.medicine_name} {a.dosage && `(${a.dosage})`}</strong>
                <div className="row-sub">{fullDate(a.date)}</div>
              </div>
              <StatusBadge s={a.status} />
            </div>
          ))}
        </div>
      )}
    </Shell>
  );
}
