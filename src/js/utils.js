export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getRoleMeta(role) {
  const key = String(role || "patient").toLowerCase();
  if (key === "admin") {
    return {
      key: "admin",
      label: "Administrator",
      shortLabel: "Admin",
      workspaceTitle: "System Console",
      tagline: "Manage users, caregiver assignments, and audit compliance.",
      icon: "shield",
    };
  }
  if (key === "caregiver") {
    return {
      key: "caregiver",
      label: "Caregiver / Doctor",
      shortLabel: "Caregiver",
      workspaceTitle: "Caregiver Desk",
      tagline: "Monitor assigned patients, track daily rounds, and send reminders.",
      icon: "users",
    };
  }
  return {
    key: "patient",
    label: "Patient",
    shortLabel: "Patient",
    workspaceTitle: "Personal Care",
    tagline: "Your daily pillbox, reminders, and refill tracker.",
    icon: "heart",
  };
}

export function getGreetingByHour() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return hhmm || "--:--";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function getDoseCountdownLabel(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return "Scheduled today";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return "Scheduled today";
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0);
  const diffMin = Math.round((target.getTime() - now.getTime()) / 60000);
  if (diffMin < -10) return `Overdue by ${formatDurationMinutes(Math.abs(diffMin))}`;
  if (diffMin <= 5) return "Due right now";
  return `In ${formatDurationMinutes(diffMin)}`;
}

function formatDurationMinutes(totalMin) {
  const mins = Math.max(1, Math.round(totalMin));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

export function findNextPendingDose(todayDoses = []) {
  const pending = (todayDoses || []).filter(
    (d) => d.status === "pending" || d.status === "snoozed"
  );
  if (!pending.length) return null;
  const sorted = [...pending].sort((a, b) =>
    String(a.scheduled_time || "99:99").localeCompare(String(b.scheduled_time || "99:99"))
  );
  return sorted[0];
}

export function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function formatTodayLabel() {
  return new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatLiveClock() {
  return new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getCourseEndingInfo(endDateStr) {
  if (!endDateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(`${String(endDateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(end.getTime())) return null;
  const diffDays = Math.round((end.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) return { status: "ended", daysLeft: diffDays, label: `Course ended ${Math.abs(diffDays)}d ago` };
  if (diffDays <= 5) return { status: "ending_soon", daysLeft: diffDays, label: diffDays === 0 ? "Course ends today" : `Course ends in ${diffDays}d` };
  return { status: "active", daysLeft: diffDays, label: `Ends in ${diffDays}d` };
}

export function buildGoogleCalendarUrl(title, hhmm = "08:00", details = "", repeatDays = "Daily") {
  const now = new Date();
  const [hStr, mStr] = String(hhmm || "08:00").split(":");
  const h = Number.isNaN(Number(hStr)) ? 8 : Number(hStr);
  const m = Number.isNaN(Number(mStr)) ? 0 : Number(mStr);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0);
  const end = new Date(start.getTime() + 15 * 60000);
  const fmt = (d) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(
      d.getDate()
    ).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}${String(
      d.getMinutes()
    ).padStart(2, "0")}00`;

  let recur = "RRULE:FREQ=DAILY";
  if (String(repeatDays).toLowerCase() === "alternate days") {
    recur = "RRULE:FREQ=DAILY;INTERVAL=2";
  }

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${fmt(start)}/${fmt(end)}`,
    details: details || "Scheduled medication reminder from PillSync.",
    recur,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadCsvFile(filename, headers, rows) {
  const esc = (val) => {
    const str = String(val ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [
    headers.map(esc).join(","),
    ...rows.map((r) => r.map(esc).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Curated clinical reference entries for common medicines (with safe external links).
 * Always clearly attributed as educational reference — not a substitute for medical advice.
 */
const MEDICINE_REFERENCE = {
  metformin: {
    uses: "Helps control high blood sugar levels in adults with Type 2 diabetes.",
    symptoms: "Increased thirst, frequent urination, fatigue, and elevated fasting glucose.",
    ingredients: "Metformin hydrochloride",
    guidance: "Usually taken with meals to reduce stomach upset. Stay hydrated.",
  },
  amlodipine: {
    uses: "Lowers high blood pressure (hypertension) and prevents chest pain (angina).",
    symptoms: "Elevated blood pressure readings, dizziness, headaches, or chest tightness.",
    ingredients: "Amlodipine besylate",
    guidance: "Take at the same time each day. Avoid sudden discontinuation.",
  },
  lisinopril: {
    uses: "ACE inhibitor used for hypertension, heart failure, and kidney protection.",
    symptoms: "High blood pressure, shortness of breath, or ankle swelling.",
    ingredients: "Lisinopril dihydrate",
    guidance: "Monitor blood pressure regularly. Report persistent dry cough to your doctor.",
  },
  atorvastatin: {
    uses: "Lowers LDL ('bad') cholesterol and reduces risk of heart disease or stroke.",
    symptoms: "Elevated lipid panel (cholesterol or triglycerides).",
    ingredients: "Atorvastatin calcium",
    guidance: "Often taken in the evening. Limit large amounts of grapefruit juice.",
  },
  levothyroxine: {
    uses: "Replaces thyroid hormone in hypothyroidism (underactive thyroid).",
    symptoms: "Fatigue, weight gain, cold intolerance, dry skin, or sluggish mood.",
    ingredients: "Levothyroxine sodium",
    guidance: "Take on an empty stomach with water 30–60 minutes before breakfast.",
  },
  omeprazole: {
    uses: "Reduces stomach acid for GERD, acid reflux, and stomach ulcers.",
    symptoms: "Heartburn, acid regurgitation, indigestion, or upper stomach discomfort.",
    ingredients: "Omeprazole magnesium",
    guidance: "Swallow whole before a meal. Do not crush delayed-release capsules.",
  },
  amoxicillin: {
    uses: "Penicillin antibiotic treating bacterial respiratory, ear, throat, or skin infections.",
    symptoms: "Fever, sore throat, sinus pain, or bacterial infection symptoms.",
    ingredients: "Amoxicillin trihydrate",
    guidance: "Finish the full prescribed course even if you feel better early.",
  },
  aspirin: {
    uses: "Low-dose supports heart protection; higher doses ease pain and mild inflammation.",
    symptoms: "Cardiovascular risk prevention, mild headache, or joint soreness.",
    ingredients: "Acetylsalicylic acid",
    guidance: "Take with food or water to protect the stomach lining.",
  },
  losartan: {
    uses: "ARB medication for high blood pressure and diabetic kidney protection.",
    symptoms: "Elevated blood pressure and cardiovascular strain.",
    ingredients: "Losartan potassium",
    guidance: "Check potassium levels as advised by your physician.",
  },
  vitamin: {
    uses: "Nutritional supplement supporting immunity, bone health, or energy metabolism.",
    symptoms: "Vitamin deficiency, low energy, or muscle weakness.",
    ingredients: "Active vitamin complex (check label strength)",
    guidance: "Fat-soluble vitamins (A, D, E, K) absorb best with a meal.",
  },
  paracetamol: {
    uses: "Relieves mild-to-moderate pain and reduces fever.",
    symptoms: "Headache, body aches, toothache, or elevated temperature.",
    ingredients: "Acetaminophen (Paracetamol)",
    guidance: "Avoid combining with other acetaminophen-containing medicines.",
  },
  acetaminophen: {
    uses: "Relieves mild-to-moderate pain and reduces fever.",
    symptoms: "Headache, body aches, toothache, or elevated temperature.",
    ingredients: "Acetaminophen",
    guidance: "Do not exceed the maximum daily dose recommended on your label.",
  },
};

export function lookupMedicineInfo(name = "") {
  const clean = String(name || "").trim();
  const key = clean.toLowerCase();
  const encoded = encodeURIComponent(clean || "medication");

  let match = null;
  for (const [k, info] of Object.entries(MEDICINE_REFERENCE)) {
    if (key.includes(k)) {
      match = info;
      break;
    }
  }

  return {
    name: clean,
    found: Boolean(match),
    uses: match?.uses || "Review your prescription label or use the verified reference links below for exact clinical uses.",
    symptoms: match?.symptoms || "Consult your prescribing physician for the specific condition or symptoms targeted.",
    ingredients: match?.ingredients || "Check the medicine carton or strip for exact active ingredients and excipients.",
    guidance: match?.guidance || "Follow the exact dosage and timing recommended by your doctor or pharmacist.",
    links: [
      { label: "MedlinePlus", url: `https://medlineplus.gov/druginfo/meds/search.html?query=${encoded}` },
      { label: "Drugs.com", url: `https://www.drugs.com/search.php?searchterm=${encoded}` },
      { label: "RxList", url: `https://www.rxlist.com/search/rxl/${encoded}.htm` },
    ],
  };
}

/**
 * Crisp inline SVG icons for each medication dosage form.
 */
export function medicineFormIcon(type = "Tablet", className = "w-4 h-4") {
  const t = String(type || "").toLowerCase();
  let inner = "";
  if (t.includes("capsule")) {
    inner = `<rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(-35 12 12)"/><line x1="9" y1="8.5" x2="15" y2="15.5"/>`;
  } else if (t.includes("syrup") || t.includes("liquid")) {
    inner = `<path d="M9 3h6v3l2 3v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9l2-3Z"/><line x1="7" y1="13" x2="17" y2="13"/>`;
  } else if (t.includes("inject")) {
    inner = `<path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/>`;
  } else if (t.includes("inhaler")) {
    inner = `<path d="M8 4h6v10l-4 4H6l2-4Z"/><path d="M14 14h4a2 2 0 0 1 2 2v4h-6"/><circle cx="17" cy="6" r="1.2"/>`;
  } else if (t.includes("drop")) {
    inner = `<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>`;
  } else {
    // tablet
    inner = `<circle cx="12" cy="12" r="8"/><line x1="7" y1="12" x2="17" y2="12"/>`;
  }
  return `<svg class="${escapeHtml(className)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

const ICONS = {
  pill: `<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>`,
  dashboard: `<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>`,
  calendar: `<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>`,
  clock: `<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>`,
  upload: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>`,
  camera: `<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>`,
  history: `<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>`,
  chart: `<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>`,
  bell: `<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>`,
  user: `<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>`,
  users: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`,
  shield: `<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>`,
  heart: `<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>`,
  check: `<path d="M20 6 9 17l-5-5"/>`,
  checkCircle: `<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>`,
  alert: `<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>`,
  xCircle: `<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>`,
  plus: `<path d="M5 12h14"/><path d="M12 5v14"/>`,
  minus: `<path d="M5 12h14"/>`,
  search: `<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>`,
  send: `<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>`,
  download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>`,
  copy: `<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>`,
  eye: `<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>`,
  eyeOff: `<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>`,
  moon: `<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>`,
  logout: `<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>`,
  menu: `<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>`,
  edit: `<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>`,
  trash: `<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>`,
  refresh: `<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>`,
  chevronDown: `<path d="m6 9 6 6 6-6"/>`,
  chevronLeft: `<path d="m15 18-6-6 6-6"/>`,
  chevronRight: `<path d="m9 18 6-6-6-6"/>`,
  external: `<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>`,
  info: `<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>`,
  arrowRight: `<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>`,
  list: `<line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/>`,
  settings: `<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>`,
};

export function iconSvg(name, className = "w-4 h-4") {
  const inner = ICONS[name] || ICONS.pill;
  return `<svg class="${escapeHtml(className)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

export function statusBadgeHtml(status) {
  const s = String(status || "pending").toLowerCase();
  if (s === "taken") {
    return `<span class="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">${iconSvg("checkCircle", "w-3.5 h-3.5")} Taken</span>`;
  }
  if (s === "missed") {
    return `<span class="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap">${iconSvg("xCircle", "w-3.5 h-3.5")} Missed</span>`;
  }
  if (s === "snoozed") {
    return `<span class="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">${iconSvg("clock", "w-3.5 h-3.5")} Snoozed</span>`;
  }
  return `<span class="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">${iconSvg("clock", "w-3.5 h-3.5")} Pending</span>`;
}

export function renderProgressBarHtml(pct, colorHex = "#0F766E") {
  const safe = Math.max(0, Math.min(100, Number(pct || 0)));
  return `
    <div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden" role="progressbar" aria-valuenow="${Math.round(safe)}" aria-valuemin="0" aria-valuemax="100">
      <div class="h-full rounded-full transition-all duration-300" style="width:${safe.toFixed(1)}%;background-color:${escapeHtml(colorHex)};"></div>
    </div>
  `;
}

export function renderDonutSvg(pct, size = 148, accentOverride = null, labelText = "Adherence") {
  const safePct = Math.max(0, Math.min(100, Number(pct || 0)));
  const r = 54;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (safePct / 100) * circumference;
  const color =
    accentOverride ||
    (safePct >= 80 ? "#0F766E" : safePct >= 50 ? "#D97706" : "#DC2626");

  return `
    <div class="relative inline-flex items-center justify-center" style="width:${size}px;height:${size}px;">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="-rotate-90">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor" stroke-width="11" class="text-slate-200 dark:text-slate-800" />
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round"
          stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" class="ps-ring-progress" />
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center">
        <span class="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">${Math.round(safePct)}%</span>
        <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(labelText)}</span>
      </div>
    </div>
  `;
}

export function renderHeroRingSvg(pct, label = "Today", size = 116) {
  const safePct = Math.max(0, Math.min(100, Number(pct || 0)));
  const r = 44;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (safePct / 100) * circumference;

  return `
    <div class="relative inline-flex items-center justify-center shrink-0" style="width:${size}px;height:${size}px;">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="-rotate-90">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="9" />
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#2DD4BF" stroke-width="9" stroke-linecap="round"
          stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" class="ps-ring-progress" />
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center text-white">
        <span class="font-display text-xl font-bold tabular-nums">${Math.round(safePct)}%</span>
        <span class="text-[10px] font-medium text-teal-200/90">${escapeHtml(label)}</span>
      </div>
    </div>
  `;
}

export function renderBarTrendSvg(dailyTrend = [], selectedIndex = -1, chartMode = "bar") {
  if (!dailyTrend.length) {
    return `<div class="py-10 text-center text-sm text-slate-500">No adherence trend data recorded yet.</div>`;
  }
  const width = 620;
  const height = 220;
  const padL = 36;
  const padR = 14;
  const padB = 30;
  const padT = 16;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const colW = chartW / dailyTrend.length;
  const barW = Math.max(12, Math.min(26, colW - 8));

  const gridLines = [0, 50, 100]
    .map((val) => {
      const y = padT + chartH - (val / 100) * chartH;
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="currentColor" stroke-dasharray="3 3" class="text-slate-200 dark:text-slate-800" />
        <text x="${padL - 7}" y="${y + 4}" text-anchor="end" class="fill-slate-400 text-[10px] font-mono">${val}%</text>
      `;
    })
    .join("");

  if (chartMode === "area") {
    const pts = dailyTrend.map((d, idx) => {
      const pct = Math.max(0, Math.min(100, Number(d.adherence_pct || 0)));
      const x = padL + idx * colW + colW / 2;
      const y = padT + chartH - (pct / 100) * chartH;
      return { x, y, pct, d, idx };
    });
    const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(padT + chartH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + chartH).toFixed(1)} Z`;

    const nodes = pts
      .map((p) => {
        const isSelected = p.idx === selectedIndex;
        const fill = p.pct >= 80 ? "#0F766E" : p.pct >= 50 ? "#D97706" : "#DC2626";
        const showLabel = p.idx % 2 === 0 || p.idx === pts.length - 1 || isSelected;
        return `
          <g data-trend-idx="${p.idx}" data-trend-pct="${p.pct}" data-trend-taken="${p.d.taken}" data-trend-missed="${p.d.missed}" data-trend-label="${escapeHtml(p.d.label)}" class="cursor-pointer">
            <rect x="${(p.x - colW / 2).toFixed(1)}" y="${padT}" width="${colW.toFixed(1)}" height="${chartH + padB}" fill="transparent" />
            ${isSelected ? `<line x1="${p.x.toFixed(1)}" y1="${padT}" x2="${p.x.toFixed(1)}" y2="${padT + chartH}" stroke="#0F766E" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.55" />` : ""}
            <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isSelected ? 6 : 4}" fill="${fill}" stroke="#ffffff" stroke-width="2" />
            ${showLabel ? `<text x="${p.x.toFixed(1)}" y="${height - 8}" text-anchor="middle" class="${isSelected ? "fill-teal-700 dark:fill-teal-400 font-bold" : "fill-slate-500"} text-[10px]">${escapeHtml(p.d.label)}</text>` : ""}
          </g>
        `;
      })
      .join("");

    return `
      <div class="relative ps-chart-wrap">
        <svg viewBox="0 0 ${width} ${height}" class="w-full h-56 overflow-visible">
          <defs>
            <linearGradient id="psAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0F766E" stop-opacity="0.32" />
              <stop offset="100%" stop-color="#0F766E" stop-opacity="0.02" />
            </linearGradient>
          </defs>
          ${gridLines}
          <path d="${areaPath}" fill="url(#psAreaGrad)" />
          <path d="${linePath}" fill="none" stroke="#0F766E" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
          ${nodes}
        </svg>
        <div class="ps-chart-tooltip opacity-0" data-chart-tooltip></div>
      </div>
    `;
  }

  const bars = dailyTrend
    .map((d, idx) => {
      const pct = Math.max(0, Math.min(100, Number(d.adherence_pct || 0)));
      const barH = Math.max(5, (pct / 100) * chartH);
      const x = padL + idx * colW + (colW - barW) / 2;
      const y = padT + chartH - barH;
      const isSelected = idx === selectedIndex;
      const fill = pct >= 80 ? "#0F766E" : pct >= 50 ? "#D97706" : pct > 0 ? "#DC2626" : "#CBD5E1";
      const showLabel = idx % 2 === 0 || idx === dailyTrend.length - 1 || isSelected;
      return `
        <g data-trend-idx="${idx}" data-trend-pct="${pct}" data-trend-taken="${d.taken}" data-trend-missed="${d.missed}" data-trend-label="${escapeHtml(d.label)}" class="cursor-pointer group">
          <rect x="${(x - 4).toFixed(1)}" y="${padT}" width="${(barW + 8).toFixed(1)}" height="${chartH}" rx="4"
            fill="${isSelected ? "rgba(15,118,110,0.1)" : "transparent"}" />
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="4" fill="${fill}"
            opacity="${selectedIndex === -1 || isSelected ? "1" : "0.5"}"
            stroke="${isSelected ? "#0F172A" : "none"}" stroke-width="${isSelected ? "1.5" : "0"}"
            class="transition-opacity group-hover:opacity-100" />
          ${showLabel ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" class="${isSelected ? "fill-teal-700 dark:fill-teal-400 font-bold" : "fill-slate-500"} text-[10px]">${escapeHtml(d.label)}</text>` : ""}
        </g>
      `;
    })
    .join("");

  return `
    <div class="relative ps-chart-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="w-full h-56 overflow-visible">
        ${gridLines}
        ${bars}
      </svg>
      <div class="ps-chart-tooltip opacity-0" data-chart-tooltip></div>
    </div>
  `;
}

/**
 * Attach smooth mouseover tooltips to any chart wrapped in .ps-chart-wrap.
 * @param {HTMLElement} root
 */
export function bindChartTooltips(root) {
  root.querySelectorAll(".ps-chart-wrap").forEach((wrap) => {
    const tooltip = /** @type {HTMLElement | null} */ (wrap.querySelector("[data-chart-tooltip]"));
    if (!tooltip) return;
    wrap.querySelectorAll("[data-trend-idx]").forEach((el) => {
      el.addEventListener("mouseenter", (e) => {
        const label = el.getAttribute("data-trend-label") || "";
        const pct = el.getAttribute("data-trend-pct") || "0";
        const taken = el.getAttribute("data-trend-taken") || "0";
        const missed = el.getAttribute("data-trend-missed") || "0";
        tooltip.innerHTML = `<div class="font-bold">${escapeHtml(label)} · ${escapeHtml(pct)}%</div><div class="opacity-80 tabular-nums">${escapeHtml(taken)} taken · ${escapeHtml(missed)} missed</div>`;
        const rect = wrap.getBoundingClientRect();
        const me = /** @type {MouseEvent} */ (e);
        tooltip.style.left = `${me.clientX - rect.left}px`;
        tooltip.style.top = `${me.clientY - rect.top}px`;
        tooltip.style.opacity = "1";
      });
      el.addEventListener("mousemove", (e) => {
        const rect = wrap.getBoundingClientRect();
        const me = /** @type {MouseEvent} */ (e);
        tooltip.style.left = `${Math.max(48, Math.min(rect.width - 48, me.clientX - rect.left))}px`;
        tooltip.style.top = `${Math.max(36, me.clientY - rect.top)}px`;
      });
      el.addEventListener("mouseleave", () => {
        tooltip.style.opacity = "0";
      });
    });
  });
}

export async function requestBrowserNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "granted") return "granted";
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}

export function triggerBrowserNotification(title, body) {
  if (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    try {
      new Notification(title, { body });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
