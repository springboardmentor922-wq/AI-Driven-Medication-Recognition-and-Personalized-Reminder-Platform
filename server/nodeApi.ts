import crypto from "crypto";
import express from "express";
import fs from "fs";
import os from "os";
import path from "path";

const JWT_SECRET =
  process.env.PILLSYNC_JWT_SECRET || "pillsync-dev-signing-key-change-in-prod";
const JWT_EXPIRY_SECONDS = 60 * 60 * 24 * 7;
const STORE_PATH = path.join(os.tmpdir(), "pillsync-cloud-store.json");

interface UserRecord {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: "patient" | "caregiver" | "admin";
  phone: string | null;
  avatar_color: string;
  is_active: boolean;
  created_at: string;
}

interface CaregiverProfileRecord {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  phone: string | null;
  specialization: string;
  notes: string | null;
  created_at: string;
}

interface PatientProfileRecord {
  id: number;
  user_id: number | null;
  caregiver_id: number | null;
  full_name: string;
  age: number | null;
  date_of_birth?: string | null;
  phone?: string | null;
  email?: string | null;
  relationship_label: string;
  primary_condition: string;
  emergency_contact: string | null;
  notes: string | null;
  created_at: string;
}

interface MedicationRecord {
  id: number;
  patient_id: number;
  name: string;
  medicine_type?: string;
  dosage: string;
  condition_category: string;
  initial_quantity: number;
  remaining_stock: number;
  unit: string;
  qty_per_dose: number;
  frequency_per_day: number;
  schedule_slots: string;
  morning_time: string;
  afternoon_time: string;
  night_time: string;
  start_date?: string | null;
  end_date?: string | null;
  repeat_days?: string;
  instructions: string | null;
  prescription_expiry: string | null;
  lead_time_days: number;
  ocr_source_text: string | null;
  is_active: boolean;
  created_at: string;
}

interface DoseLogRecord {
  id: number;
  medication_id: number;
  patient_id: number;
  scheduled_date: string;
  slot: string;
  scheduled_time: string;
  status: "pending" | "taken" | "missed" | "snoozed";
  action_at: string | null;
  quantity_taken: number;
  notes: string | null;
}

interface NotificationLogRecord {
  id: number;
  patient_id: number;
  recipient_user_id: number | null;
  medication_id: number | null;
  alert_type: string;
  channel: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

interface NotificationSettingRecord {
  id: number;
  user_id: number;
  push_enabled: boolean;
  email_enabled: boolean;
  sms_enabled: boolean;
  low_stock_threshold_days: number;
  caregiver_escalation_minutes: number;
  morning_window: string;
  afternoon_window: string;
  night_window: string;
}

interface AuditLogRecord {
  id: number;
  user_id: number | null;
  user_email: string;
  user_role: string;
  action: string;
  resource: string;
  details: string;
  created_at: string;
}

interface StoreData {
  nextId: {
    user: number;
    patient: number;
    caregiver_profile?: number;
    medication: number;
    dose: number;
    notification: number;
    setting: number;
    audit?: number;
  };
  users: UserRecord[];
  caregiverProfiles?: CaregiverProfileRecord[];
  patients: PatientProfileRecord[];
  medications: MedicationRecord[];
  doses: DoseLogRecord[];
  notifications: NotificationLogRecord[];
  settings: NotificationSettingRecord[];
  auditLogs?: AuditLogRecord[];
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(12).toString("hex");
  const iterations = 100000;
  const derived = crypto
    .pbkdf2Sync(password, salt, iterations, 32, "sha256")
    .toString("hex");
  return `pbkdf2:sha256:${iterations}$${salt}$${derived}`;
}

function verifyPassword(password: string, passwordHash: string): boolean {
  try {
    const parts = passwordHash.split("$");
    if (parts.length !== 3) return false;
    const [methodPart, salt, expectedHex] = parts;
    const methodTokens = methodPart.split(":");
    if (methodTokens[0] !== "pbkdf2") return false;
    const digest = methodTokens[1] || "sha256";
    const iterations = Number(methodTokens[2] || 260000);
    const derived = crypto.pbkdf2Sync(password, salt, iterations, 32, digest);
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function b64urlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function b64urlDecode(str: string): Buffer {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const normalized = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(normalized, "base64");
}

function createAccessToken(user: UserRecord): string {
  const header = b64urlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64urlEncode(
    JSON.stringify({
      sub: String(user.id),
      email: user.email,
      role: user.role,
      name: user.name,
      iat: now,
      exp: now + JWT_EXPIRY_SECONDS,
    })
  );
  const signingInput = `${header}.${payload}`;
  const sig = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(signingInput, "ascii")
    .digest();
  return `${signingInput}.${b64urlEncode(sig)}`;
}

function decodeAccessToken(token: string): Record<string, any> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const signingInput = `${headerB64}.${payloadB64}`;
    const expectedSig = crypto
      .createHmac("sha256", JWT_SECRET)
      .update(signingInput, "ascii")
      .digest();
    const providedSig = b64urlDecode(sigB64);
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;
    const payload = JSON.parse(b64urlDecode(payloadB64).toString("utf8"));
    if ((payload.exp || 0) < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function isoDateOffset(daysOffsetFromToday: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + daysOffsetFromToday);
  return d.toISOString().slice(0, 10);
}

function formatShortDateLabel(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  });
}

function createSeededStore(): StoreData {
  const nowIso = new Date().toISOString();
  const users: UserRecord[] = [
    {
      id: 1,
      name: "Anu",
      email: "anu@pillsync.health",
      password_hash: hashPassword("Anu123!"),
      role: "patient",
      phone: "+91 98765 43210",
      avatar_color: "#0F766E",
      is_active: true,
      created_at: nowIso,
    },
    {
      id: 2,
      name: "Dr. Lily",
      email: "lily@pillsync.health",
      password_hash: hashPassword("Lily123!"),
      role: "caregiver",
      phone: "+91 98765 43212",
      avatar_color: "#0369A1",
      is_active: true,
      created_at: nowIso,
    },
    {
      id: 3,
      name: "Priya",
      email: "priya@pillsync.health",
      password_hash: hashPassword("Priya123!"),
      role: "admin",
      phone: "+91 98765 43213",
      avatar_color: "#334155",
      is_active: true,
      created_at: nowIso,
    },
  ];

  const settings: NotificationSettingRecord[] = users.map((u, idx) => ({
    id: idx + 1,
    user_id: u.id,
    push_enabled: true,
    email_enabled: true,
    sms_enabled: u.role === "caregiver",
    low_stock_threshold_days: 5,
    caregiver_escalation_minutes: 45,
    morning_window: "08:00",
    afternoon_window: "13:30",
    night_window: "21:00",
  }));

  const patients: PatientProfileRecord[] = [
    {
      id: 1,
      user_id: 1,
      caregiver_id: 2,
      full_name: "Anu",
      age: 42,
      date_of_birth: "1984-04-14",
      phone: "+91 98765 43210",
      email: "anu@pillsync.health",
      relationship_label: "Self",
      primary_condition: "Hypertension",
      emergency_contact: "Lily · +91 98765 43211",
      notes: "Monitor morning blood pressure before Lisinopril dose.",
      created_at: nowIso,
    },
  ];

  const caregiverProfiles: CaregiverProfileRecord[] = [
    {
      id: 1,
      user_id: 2,
      full_name: "Dr. Lily",
      email: "lily@pillsync.health",
      phone: "+91 98765 43212",
      specialization: "Medication Care & Clinical Monitoring",
      notes: "Primary clinical caregiver for hypertension and chronic care follow-ups.",
      created_at: nowIso,
    },
  ];

  const medications: MedicationRecord[] = [
    {
      id: 1,
      patient_id: 1,
      name: "Lisinopril",
      medicine_type: "Tablet",
      dosage: "10 mg",
      condition_category: "Blood Pressure",
      initial_quantity: 30,
      remaining_stock: 8,
      unit: "tablets",
      qty_per_dose: 1,
      frequency_per_day: 2,
      schedule_slots: "morning,night",
      morning_time: "08:00",
      afternoon_time: "13:30",
      night_time: "21:00",
      start_date: isoDateOffset(-14),
      end_date: null,
      repeat_days: "Daily",
      instructions: "Take 1 tablet twice daily with water.",
      prescription_expiry: "2027-06-30",
      lead_time_days: 5,
      ocr_source_text: null,
      is_active: true,
      created_at: nowIso,
    },
  ];

  const doses: DoseLogRecord[] = [];
  let doseId = 1;
  let seed = 42;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let offset = -13; offset <= 0; offset++) {
    const dStr = isoDateOffset(offset);
    for (const slot of ["morning", "night"] as const) {
      const schedTime = slot === "morning" ? "08:00" : "21:00";
      let status: DoseLogRecord["status"];
      let actionAt: string | null = null;
      let qty = 0;

      if (offset === 0) {
        status = slot === "morning" ? "taken" : "pending";
        actionAt = status === "taken" ? nowIso : null;
        qty = status === "taken" ? 1 : 0;
      } else {
        if (nextRand() < 0.9) {
          status = "taken";
          qty = 1;
        } else {
          status = "missed";
          qty = 0;
        }
        actionAt = `${dStr}T00:00:00.000Z`;
      }

      doses.push({
        id: doseId++,
        medication_id: 1,
        patient_id: 1,
        scheduled_date: dStr,
        slot,
        scheduled_time: schedTime,
        status,
        action_at: actionAt,
        quantity_taken: qty,
        notes: null,
      });
    }
  }

  const notifications: NotificationLogRecord[] = [
    {
      id: 1,
      patient_id: 1,
      recipient_user_id: 1,
      medication_id: 1,
      alert_type: "refill",
      channel: "push",
      title: "Refill Alert: Lisinopril 10 mg",
      message: "8 tablets remaining (~4 days left). Refill recommended soon.",
      is_read: false,
      created_at: nowIso,
    },
  ];

  return {
    nextId: {
      user: 4,
      patient: 2,
      caregiver_profile: 2,
      medication: 2,
      dose: doseId,
      notification: 2,
      setting: 4,
      audit: 1,
    },
    users,
    caregiverProfiles,
    patients,
    medications,
    doses,
    notifications,
    settings,
    auditLogs: [],
  };
}

function loadStore(): StoreData {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw) as StoreData;
      if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
        if (!Array.isArray(parsed.caregiverProfiles)) {
          parsed.caregiverProfiles = [];
        }
        if (!parsed.nextId.caregiver_profile) {
          parsed.nextId.caregiver_profile = parsed.caregiverProfiles.length + 1;
        }
        if (!Array.isArray(parsed.auditLogs)) {
          parsed.auditLogs = [];
        }
        if (!parsed.nextId.audit) {
          parsed.nextId.audit = parsed.auditLogs.length + 1;
        }
        return parsed;
      }
    }
  } catch {
    // recreate cleanly
  }
  const initial = createSeededStore();
  saveStore(initial);
  return initial;
}

function saveStore(store: StoreData): void {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(store), "utf8");
  } catch {
    // keep operating in memory if tmp write fails
  }
}

function computeRefillPrediction(
  med: MedicationRecord,
  doseLogs: DoseLogRecord[] = [],
  thresholdDays = 5
) {
  const qtyPerDose = Math.max(Number(med.qty_per_dose || 1), 0.25);
  const freqPerDay = Math.max(Number(med.frequency_per_day || 1), 1);
  const scheduledDaily = qtyPerDose * freqPerDay;
  const remaining = Math.max(Number(med.remaining_stock || 0), 0);
  const initial = Math.max(Number(med.initial_quantity || remaining || 1), 1);

  let adherenceFactor = 1.0;
  if (doseLogs.length > 0) {
    const relevant = doseLogs.filter(
      (d) =>
        d.medication_id === med.id &&
        (d.status === "taken" || d.status === "missed")
    );
    if (relevant.length >= 4) {
      const takenCount = relevant.filter((d) => d.status === "taken").length;
      const observedRate = takenCount / relevant.length;
      adherenceFactor =
        0.7 + 0.3 * Math.max(0.4, Math.min(observedRate, 1.15));
    }
  }

  const avgDailyConsumption = Number(
    (scheduledDaily * adherenceFactor).toFixed(2)
  );
  const effectiveDaily = Math.max(avgDailyConsumption, 0.1);
  const daysRemaining = Number((remaining / effectiveDaily).toFixed(1));
  const daysInt = Math.max(Math.round(daysRemaining), 0);

  const todayStr = isoDateOffset(0);
  const depletionDateStr = isoDateOffset(daysInt);
  const leadDays = Number(med.lead_time_days || thresholdDays || 5);
  const refillCandidateStr = isoDateOffset(daysInt - leadDays);
  const recommendedRefillDate =
    refillCandidateStr < todayStr ? todayStr : refillCandidateStr;

  let urgency: "critical" | "warning" | "nominal" = "nominal";
  let statusLabel = "Stock Healthy";
  if (daysRemaining <= leadDays) {
    urgency = "critical";
    statusLabel = "Refill Now";
  } else if (daysRemaining <= leadDays + 5) {
    urgency = "warning";
    statusLabel = "Refill Soon";
  }

  const stockPercent = Math.min(
    100,
    Math.max(0, Math.round((remaining / initial) * 100))
  );

  let expiryDaysLeft: number | null = null;
  let expiryStatus: "valid" | "expiring_soon" | "expired" = "valid";
  if (med.prescription_expiry) {
    const expStr = String(med.prescription_expiry).trim().slice(0, 10);
    const expMs = Date.parse(`${expStr}T00:00:00Z`);
    const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
    if (!Number.isNaN(expMs) && !Number.isNaN(todayMs)) {
      expiryDaysLeft = Math.round((expMs - todayMs) / (1000 * 60 * 60 * 24));
      if (expiryDaysLeft < 0) expiryStatus = "expired";
      else if (expiryDaysLeft <= 30) expiryStatus = "expiring_soon";
    }
  }

  return {
    remaining_stock: Number(remaining.toFixed(1)),
    initial_quantity: Number(initial.toFixed(1)),
    scheduled_daily_consumption: Number(scheduledDaily.toFixed(2)),
    avg_daily_consumption: avgDailyConsumption,
    days_remaining: daysRemaining,
    estimated_depletion_date: depletionDateStr,
    recommended_refill_date: recommendedRefillDate,
    lead_time_days: leadDays,
    urgency,
    status_label: statusLabel,
    stock_percent: stockPercent,
    expiry_days_left: expiryDaysLeft,
    expiry_status: expiryStatus,
  };
}

const CONDITION_KEYWORDS: Record<string, string[]> = {
  "Blood Pressure": [
    "lisinopril",
    "amlodipine",
    "losartan",
    "valsartan",
    "atenolol",
    "metoprolol",
    "hydrochlorothiazide",
    "bp",
    "hypertension",
    "blood pressure",
  ],
  Diabetes: [
    "metformin",
    "glipizide",
    "insulin",
    "jardiance",
    "empagliflozin",
    "sitagliptin",
    "januvia",
    "diabetes",
    "glucose",
    "a1c",
  ],
  Thyroid: [
    "levothyroxine",
    "synthroid",
    "liothyronine",
    "methimazole",
    "thyroid",
    "tsh",
  ],
  Antibiotics: [
    "amoxicillin",
    "azithromycin",
    "ciprofloxacin",
    "doxycycline",
    "cephalexin",
    "augmentin",
    "antibiotic",
    "infection",
  ],
  "Heart Medications": [
    "atorvastatin",
    "rosuvastatin",
    "clopidogrel",
    "apixaban",
    "eliquis",
    "warfarin",
    "aspirin",
    "carvedilol",
    "cholesterol",
    "cardiac",
    "heart",
  ],
  Vitamins: [
    "vitamin",
    "cholecalciferol",
    "d3",
    "b12",
    "omega",
    "magnesium",
    "calcium",
    "zinc",
    "folic",
    "supplement",
  ],
};

const COMMON_DRUGS = [
  "Lisinopril",
  "Amlodipine",
  "Losartan",
  "Metformin",
  "Levothyroxine",
  "Atorvastatin",
  "Amoxicillin",
  "Azithromycin",
  "Metoprolol",
  "Vitamin D3",
  "Vitamin B12",
  "Omega-3",
  "Rosuvastatin",
  "Aspirin",
  "Eliquis",
  "Synthroid",
  "Glipizide",
  "Empagliflozin",
  "Ciprofloxacin",
  "Doxycycline",
  "Magnesium",
];

function parsePrescriptionText(rawText: string) {
  let text = (rawText || "").trim();
  text = text.replace(/(\d)[oO](\s?(?:mg|mcg|g|ml|iu))/gi, "$10$2");
  const lower = text.toLowerCase();

  const dosageMatch = text.match(
    /\b(\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|iu|units))\b/i
  );
  let dosage = dosageMatch ? dosageMatch[1].replace(/\s+/g, " ") : "10 mg";
  dosage = dosage.replace(/(\d)([a-zA-Z])/, "$1 $2");

  let detectedName: string | null = null;
  for (const drug of COMMON_DRUGS) {
    if (lower.includes(drug.toLowerCase())) {
      detectedName = drug;
      break;
    }
  }

  if (!detectedName) {
    const rxLine = text.match(
      /(?:rx|medication|medicine|drug|name)\s*[:\-]\s*([A-Za-z0-9\-\s]{3,40})/i
    );
    if (rxLine) {
      let candidate = rxLine[1].trim().split(/\r?\n/)[0];
      candidate = candidate
        .replace(/\b\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|iu)\b.*$/i, "")
        .trim();
      if (candidate) detectedName = candidate;
    }
    if (!detectedName && dosageMatch) {
      for (const line of text.split(/\r?\n/)) {
        const clean = line.trim();
        if (clean.toLowerCase().includes(dosageMatch[1].toLowerCase())) {
          const candidate = clean
            .replace(/\b\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|iu)\b.*$/i, "")
            .replace(/^[\s:\-•]+|[\s:\-•]+$/g, "");
          if (candidate.length >= 3) {
            detectedName = candidate;
            break;
          }
        }
      }
    }
  }
  if (!detectedName) detectedName = "Extracted Medication";

  let qtyMatch = text.match(
    /(?:qty|quantity|dispense|count|pack)\s*[:\-#]?\s*(\d+)\s*(tablets?|tabs?|capsules?|caps?|ml|softgels?)?/i
  );
  if (!qtyMatch) {
    qtyMatch = text.match(
      /\b(\d+)\s*(tablets?|tabs?|capsules?|caps?|softgels?)\b/i
    );
  }
  const quantity = qtyMatch ? Number(qtyMatch[1]) : 30;
  const rawUnit = (qtyMatch?.[2] || "tablets").toLowerCase();
  const unit =
    rawUnit.includes("cap") || rawUnit.includes("softgel")
      ? "capsules"
      : rawUnit.includes("ml")
      ? "ml"
      : "tablets";

  let freq = 1;
  let slots = ["morning"];
  if (
    [
      "three times",
      "3 times",
      "tid",
      "3x",
      "morning, afternoon, night",
      "every 8 hours",
    ].some((k) => lower.includes(k))
  ) {
    freq = 3;
    slots = ["morning", "afternoon", "night"];
  } else if (
    [
      "twice",
      "two times",
      "2 times",
      "bid",
      "2x",
      "morning and night",
      "morning & evening",
      "every 12 hours",
    ].some((k) => lower.includes(k))
  ) {
    freq = 2;
    slots = ["morning", "night"];
  } else if (
    ["bedtime", "at night", "evening", "qhs", "before sleep"].some((k) =>
      lower.includes(k)
    )
  ) {
    freq = 1;
    slots = ["night"];
  } else if (["afternoon", "noon", "lunch"].some((k) => lower.includes(k))) {
    freq = 1;
    slots = ["afternoon"];
  }

  const doseQtyMatch = lower.match(
    /take\s+(\d+(?:\.\d+)?)\s+(?:tablet|capsule|tab|cap|pill)/
  );
  const qtyPerDose = doseQtyMatch ? Number(doseQtyMatch[1]) : 1.0;

  let conditionCategory = "Vitamins";
  for (const [cat, keywords] of Object.entries(CONDITION_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      conditionCategory = cat;
      break;
    }
  }

  const instrMatch = text.match(
    /(?:sig|directions|instructions|take)\s*[:\-]?\s*([^\n]{8,120})/i
  );
  const instructions = instrMatch
    ? instrMatch[1].trim()
    : "Take as directed by prescribing physician.";

  const expMatch = text.match(
    /(?:exp|expires|expiry|discard after)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4}|\d{2}\/\d{4})/i
  );
  let expiry = expMatch ? expMatch[1] : "2027-08-31";
  if (expiry.includes("/")) {
    const parts = expiry.split("/");
    if (parts.length === 2) {
      expiry = `${parts[1]}-${parts[0].padStart(2, "0")}-28`;
    } else if (parts.length === 3) {
      expiry = `${parts[2]}-${parts[0].padStart(2, "0")}-${parts[1].padStart(2, "0")}`;
    }
  }

  const confidence =
    detectedName !== "Extracted Medication" && dosageMatch ? 0.94 : 0.78;

  return {
    name: detectedName,
    dosage,
    quantity,
    unit,
    qty_per_dose: qtyPerDose,
    frequency_per_day: freq,
    schedule_slots: slots,
    condition_category: conditionCategory,
    instructions,
    prescription_expiry: expiry,
    confidence,
    raw_text: text,
  };
}

export function mountNodeApi(app: express.Express): void {
  const store = loadStore();

  const dbInfo = {
    dialect: "embedded-store",
    mode: "Embedded Cloud Store (Node.js)",
    database_url_configured: Boolean(process.env.DATABASE_URL),
  };

  function logAudit(
    user: UserRecord | null,
    action: string,
    resource: string,
    details = ""
  ) {
    if (!store.auditLogs) store.auditLogs = [];
    if (!store.nextId.audit) store.nextId.audit = 1;
    store.auditLogs.push({
      id: store.nextId.audit++,
      user_id: user ? user.id : null,
      user_email: user ? user.email : "system",
      user_role: user ? user.role : "system",
      action,
      resource,
      details,
      created_at: new Date().toISOString(),
    });
    if (store.auditLogs.length > 500) {
      store.auditLogs = store.auditLogs.slice(-500);
    }
  }

  function serializeUser(u: UserRecord) {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      phone: u.phone,
      avatar_color: u.avatar_color,
      is_active: u.is_active,
      created_at: u.created_at,
    };
  }

  function serializePatient(p: PatientProfileRecord) {
    const caregiver = p.caregiver_id
      ? store.users.find((u) => u.id === p.caregiver_id)
      : null;
    return {
      id: p.id,
      user_id: p.user_id,
      caregiver_id: p.caregiver_id,
      caregiver_name: caregiver ? caregiver.name : null,
      full_name: p.full_name,
      age: p.age,
      date_of_birth: p.date_of_birth || null,
      phone: p.phone || null,
      email: p.email || null,
      relationship_label: p.relationship_label,
      primary_condition: p.primary_condition,
      emergency_contact: p.emergency_contact,
      notes: p.notes,
    };
  }

  function serializeMedication(
    med: MedicationRecord,
    doseLogs: DoseLogRecord[] = [],
    thresholdDays = 5
  ) {
    const slots = (med.schedule_slots || "morning")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      id: med.id,
      patient_id: med.patient_id,
      name: med.name,
      medicine_type: med.medicine_type || "Tablet",
      dosage: med.dosage,
      condition_category: med.condition_category,
      initial_quantity: med.initial_quantity,
      remaining_stock: Number(Number(med.remaining_stock).toFixed(1)),
      unit: med.unit,
      qty_per_dose: med.qty_per_dose,
      frequency_per_day: med.frequency_per_day,
      schedule_slots: slots,
      morning_time: med.morning_time,
      afternoon_time: med.afternoon_time,
      night_time: med.night_time,
      start_date: med.start_date || null,
      end_date: med.end_date || null,
      repeat_days: med.repeat_days || "Daily",
      instructions: med.instructions,
      prescription_expiry: med.prescription_expiry,
      lead_time_days: med.lead_time_days,
      is_active: med.is_active,
      refill_prediction: computeRefillPrediction(med, doseLogs, thresholdDays),
    };
  }

  function accessiblePatientIds(user: UserRecord): number[] {
    if (user.role === "admin") {
      return store.patients.map((p) => p.id);
    }
    if (user.role === "caregiver") {
      return store.patients
        .filter((p) => p.caregiver_id === user.id)
        .map((p) => p.id);
    }
    return store.patients
      .filter((p) => p.user_id === user.id)
      .map((p) => p.id);
  }

  function ensureTodayDoses(patientIds: number[]) {
    if (!patientIds.length) return;
    const todayStr = isoDateOffset(0);
    const meds = store.medications.filter(
      (m) => patientIds.includes(m.patient_id) && m.is_active
    );
    const existingKeys = new Set(
      store.doses
        .filter(
          (d) =>
            patientIds.includes(d.patient_id) && d.scheduled_date === todayStr
        )
        .map((d) => `${d.medication_id}:${d.slot}`)
    );
    let changed = false;
    for (const med of meds) {
      const slots = (med.schedule_slots || "morning")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const slot of slots) {
        const key = `${med.id}:${slot}`;
        if (!existingKeys.has(key)) {
          const schedTime =
            slot === "afternoon"
              ? med.afternoon_time
              : slot === "night"
              ? med.night_time
              : med.morning_time;
          store.doses.push({
            id: store.nextId.dose++,
            medication_id: med.id,
            patient_id: med.patient_id,
            scheduled_date: todayStr,
            slot,
            scheduled_time: schedTime || "08:00",
            status: "pending",
            action_at: null,
            quantity_taken: 0,
            notes: null,
          });
          changed = true;
        }
      }
    }
    if (changed) saveStore(store);
  }

  function requireAuth(roles?: string[]): express.RequestHandler {
    return (req, res, next) => {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ")) {
        res.status(401).json({ error: "Authentication required" });
        return;
      }
      const token = authHeader.slice(7).trim();
      const payload = decodeAccessToken(token);
      if (!payload) {
        res.status(401).json({ error: "Invalid or expired session token" });
        return;
      }
      const user = store.users.find((u) => u.id === Number(payload.sub));
      if (!user || !user.is_active) {
        res.status(401).json({ error: "User account not found or inactive" });
        return;
      }
      if (roles && !roles.includes(user.role)) {
        res.status(403).json({ error: "Insufficient role permissions" });
        return;
      }
      (req as any).currentUser = user;
      next();
    };
  }

  const router = express.Router();
  router.use(express.json({ limit: "12mb" }));

  router.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "PillSync API (Node Runtime)",
      database: dbInfo,
      tesseract: { available: false, version: null },
    });
  });

  router.post("/auth/login", (req, res) => {
    const email = String(req.body?.email || "")
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required" });
      return;
    }
    const user = store.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    logAudit(user, "LOGIN", "auth", `Signed in as ${user.role}`);
    saveStore(store);
    res.json({ token: createAccessToken(user), user: serializeUser(user) });
  });

  router.post("/auth/register", (req, res) => {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "")
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || "");
    let role = String(req.body?.role || "patient")
      .trim()
      .toLowerCase() as UserRecord["role"];
    if (!["patient", "caregiver", "admin"].includes(role)) role = "patient";

    if (!name || !email || password.length < 6) {
      res.status(400).json({
        error: "Name, valid email, and password (6+ chars) are required",
      });
      return;
    }
    if (store.users.some((u) => u.email.toLowerCase() === email)) {
      res
        .status(409)
        .json({ error: "An account with this email already exists" });
      return;
    }

    const user: UserRecord = {
      id: store.nextId.user++,
      name,
      email,
      password_hash: hashPassword(password),
      role,
      phone: req.body?.phone || null,
      avatar_color: role === "patient" ? "#0F766E" : "#0369A1",
      is_active: true,
      created_at: new Date().toISOString(),
    };
    store.users.push(user);

    store.settings.push({
      id: store.nextId.setting++,
      user_id: user.id,
      push_enabled: true,
      email_enabled: true,
      sms_enabled: false,
      low_stock_threshold_days: 5,
      caregiver_escalation_minutes: 45,
      morning_window: "08:00",
      afternoon_window: "13:30",
      night_window: "21:00",
    });

    if (role === "patient") {
      const caregiver = store.users.find((u) => u.role === "caregiver");
      store.patients.push({
        id: store.nextId.patient++,
        user_id: user.id,
        caregiver_id: caregiver ? caregiver.id : null,
        full_name: name,
        age: null,
        date_of_birth: req.body?.date_of_birth || null,
      phone: req.body?.phone || null,
      email: email,
      relationship_label: "Self",
        primary_condition: req.body?.primary_condition || "Personal Wellness",
        emergency_contact: null,
        notes: null,
        created_at: new Date().toISOString(),
      });
    }

    saveStore(store);
    res
      .status(201)
      .json({ token: createAccessToken(user), user: serializeUser(user) });
  });

  router.get("/auth/me", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const setting = store.settings.find((s) => s.user_id === user.id);
    res.json({
      user: serializeUser(user),
      database: dbInfo,
      notification_settings: {
        push_enabled: setting ? setting.push_enabled : true,
        email_enabled: setting ? setting.email_enabled : true,
        sms_enabled: setting ? setting.sms_enabled : false,
        low_stock_threshold_days: setting
          ? setting.low_stock_threshold_days
          : 5,
        caregiver_escalation_minutes: setting
          ? setting.caregiver_escalation_minutes
          : 45,
        morning_window: setting ? setting.morning_window : "08:00",
        afternoon_window: setting ? setting.afternoon_window : "13:30",
        night_window: setting ? setting.night_window : "21:00",
      },
    });
  });

  router.get("/profile", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const cgProfiles = store.caregiverProfiles || [];
    if (user.role === "caregiver") {
      const cg = cgProfiles.find((c) => c.user_id === user.id);
      const assigned = store.patients.filter((p) => p.caregiver_id === user.id);
      res.json({
        user: serializeUser(user),
        caregiver_profile: {
          full_name: cg ? cg.full_name : user.name,
          email: cg ? cg.email : user.email,
          phone: cg ? cg.phone || "" : user.phone || "",
          specialization: cg ? cg.specialization : "Medication Care",
          notes: cg ? cg.notes || "" : "",
        },
        assigned_patients: assigned.map(serializePatient),
      });
      return;
    }
    const patient = store.patients.find((p) => p.user_id === user.id);
    res.json({
      user: serializeUser(user),
      patient_profile: patient ? serializePatient(patient) : null,
    });
  });

  router.put("/profile", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    if (!store.caregiverProfiles) store.caregiverProfiles = [];
    if (!store.nextId.caregiver_profile) store.nextId.caregiver_profile = 1;

    if (req.body?.name) {
      user.name = String(req.body.name).trim();
    }
    if (req.body?.phone !== undefined) {
      user.phone =
        req.body.phone !== null ? String(req.body.phone).trim() : null;
    }

    if (user.role === "caregiver") {
      let cg = store.caregiverProfiles.find((c) => c.user_id === user.id);
      if (!cg) {
        cg = {
          id: store.nextId.caregiver_profile++,
          user_id: user.id,
          full_name: user.name,
          email: user.email,
          phone: user.phone,
          specialization: "Medication Care",
          notes: "",
          created_at: new Date().toISOString(),
        };
        store.caregiverProfiles.push(cg);
      }
      cg.full_name = String(req.body?.full_name || user.name).trim();
      user.name = cg.full_name;
      if (req.body?.phone !== undefined) cg.phone = user.phone;
      if (req.body?.specialization !== undefined) {
        cg.specialization = String(req.body.specialization || "").trim();
      }
      if (req.body?.notes !== undefined) {
        cg.notes = String(req.body.notes || "").trim();
      }
    } else if (user.role === "patient") {
      const patient = store.patients.find((p) => p.user_id === user.id);
      if (patient) {
        if (req.body?.full_name || req.body?.name) {
          patient.full_name = String(
            req.body.full_name || req.body.name
          ).trim();
          user.name = patient.full_name;
        }
        if (req.body?.age !== undefined && req.body.age !== "" && req.body.age !== null) {
          patient.age = Number(req.body.age);
        }
        if (req.body?.date_of_birth !== undefined) {
          patient.date_of_birth = req.body.date_of_birth || null;
        }
        if (req.body?.phone !== undefined) {
          patient.phone = user.phone;
        }
        if (req.body?.primary_condition) {
          patient.primary_condition = String(req.body.primary_condition).trim();
        }
        if (req.body?.emergency_contact !== undefined) {
          patient.emergency_contact = req.body.emergency_contact || null;
        }
        if (req.body?.notes !== undefined) {
          patient.notes = req.body.notes || null;
        }
      }
    }

    saveStore(store);
    res.json({ updated: true, user: serializeUser(user) });
  });

  router.get("/patients", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const ids = accessiblePatientIds(user);
    const list = store.patients.filter((p) => ids.includes(p.id));
    res.json({ patients: list.map(serializePatient) });
  });

  router.post("/patients", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const fullName = String(req.body?.full_name || "").trim();
    if (!fullName) {
      res.status(400).json({ error: "Patient full name is required" });
      return;
    }

    let caregiverId: number | null =
      user.role === "caregiver" ? user.id : null;
    if (!caregiverId) {
      const cg = store.users.find((u) => u.role === "caregiver");
      caregiverId = cg ? cg.id : null;
    }

    const profile: PatientProfileRecord = {
      id: store.nextId.patient++,
      user_id: user.role === "patient" ? user.id : req.body?.user_id || null,
      caregiver_id: caregiverId,
      full_name: fullName,
      age: req.body?.age ? Number(req.body.age) : null,
      date_of_birth: req.body?.date_of_birth || null,
      phone: req.body?.phone || null,
      email: req.body?.email || null,
      relationship_label:
        req.body?.relationship_label ||
        (user.role === "caregiver" ? "Assigned Patient" : "Family Member"),
      primary_condition: req.body?.primary_condition || "Chronic Care",
      emergency_contact: req.body?.emergency_contact || null,
      notes: req.body?.notes || null,
      created_at: new Date().toISOString(),
    };
    store.patients.push(profile);
    saveStore(store);
    res.status(201).json({ patient: serializePatient(profile) });
  });

  router.get("/medications", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const patientId = req.query.patient_id
      ? Number(req.query.patient_id)
      : null;
    const condition = req.query.condition ? String(req.query.condition) : null;
    const statusFilter = String(req.query.status || "all")
      .trim()
      .toLowerCase();
    const searchQ = String(req.query.q || "")
      .trim()
      .toLowerCase();

    const allowedIds = accessiblePatientIds(user);
    if (!allowedIds.length) {
      res.json({ medications: [] });
      return;
    }

    const targetIds =
      patientId && allowedIds.includes(patientId) ? [patientId] : allowedIds;
    let meds = store.medications.filter((m) => targetIds.includes(m.patient_id));
    if (statusFilter === "active") {
      meds = meds.filter((m) => m.is_active);
    } else if (statusFilter === "discontinued") {
      meds = meds.filter((m) => !m.is_active);
    }
    if (condition && condition !== "All") {
      meds = meds.filter((m) => m.condition_category === condition);
    }
    if (searchQ) {
      meds = meds.filter(
        (m) =>
          (m.name || "").toLowerCase().includes(searchQ) ||
          (m.condition_category || "").toLowerCase().includes(searchQ)
      );
    }
    meds.sort((a, b) => b.created_at.localeCompare(a.created_at));

    const medIds = new Set(meds.map((m) => m.id));
    const logs = store.doses.filter((d) => medIds.has(d.medication_id));
    const setting = store.settings.find((s) => s.user_id === user.id);
    const threshold = setting ? setting.low_stock_threshold_days : 5;

    res.json({
      medications: meds.map((m) => serializeMedication(m, logs, threshold)),
    });
  });

  router.post("/medications", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const allowedIds = accessiblePatientIds(user);
    if (!allowedIds.length) {
      res.status(400).json({ error: "No patient profile found for user" });
      return;
    }
    const patientId = Number(req.body?.patient_id || allowedIds[0]);
    if (!allowedIds.includes(patientId)) {
      res.status(403).json({ error: "Access denied to patient profile" });
      return;
    }

    const name = String(req.body?.name || "").trim();
    const dosage = String(req.body?.dosage || "").trim();
    if (!name || !dosage) {
      res
        .status(400)
        .json({ error: "Medication name and dosage are required" });
      return;
    }

    const slotsInput = req.body?.schedule_slots || ["morning"];
    const slots = (
      typeof slotsInput === "string"
        ? slotsInput.split(",")
        : Array.isArray(slotsInput)
        ? slotsInput
        : ["morning"]
    )
      .map((s) => String(s).trim())
      .filter(Boolean);
    const finalSlots = slots.length ? slots : ["morning"];

    const initialQty = Number(req.body?.initial_quantity || 30);
    const remainingQty =
      req.body?.remaining_stock !== undefined &&
      req.body?.remaining_stock !== null
        ? Number(req.body.remaining_stock)
        : initialQty;
    const isActive =
      req.body?.is_active !== undefined ? Boolean(req.body.is_active) : true;

    const med: MedicationRecord = {
      id: store.nextId.medication++,
      patient_id: patientId,
      name,
      medicine_type: req.body?.medicine_type || "Tablet",
      dosage,
      condition_category: req.body?.condition_category || "General Wellness",
      initial_quantity: initialQty,
      remaining_stock: remainingQty,
      unit: req.body?.unit || "tablets",
      qty_per_dose: Number(req.body?.qty_per_dose || 1),
      frequency_per_day: Number(
        req.body?.frequency_per_day || finalSlots.length
      ),
      schedule_slots: finalSlots.join(","),
      morning_time: req.body?.morning_time || "08:00",
      afternoon_time: req.body?.afternoon_time || "13:30",
      night_time: req.body?.night_time || "21:00",
      start_date: req.body?.start_date || isoDateOffset(0),
      end_date: req.body?.end_date || null,
      repeat_days: req.body?.repeat_days || "Daily",
      instructions: req.body?.instructions || "Take as prescribed.",
      prescription_expiry: req.body?.prescription_expiry || "2027-12-31",
      lead_time_days: Number(req.body?.lead_time_days || 5),
      ocr_source_text: req.body?.ocr_source_text || null,
      is_active: isActive,
      created_at: new Date().toISOString(),
    };
    store.medications.push(med);

    if (med.is_active) {
      const todayStr = isoDateOffset(0);
      for (const slot of finalSlots) {
        const schedTime =
          slot === "afternoon"
            ? med.afternoon_time
            : slot === "night"
            ? med.night_time
            : med.morning_time;
        store.doses.push({
          id: store.nextId.dose++,
          medication_id: med.id,
          patient_id: patientId,
          scheduled_date: todayStr,
          slot,
          scheduled_time: schedTime,
          status: "pending",
          action_at: null,
          quantity_taken: 0,
          notes: null,
        });
      }
    }

    logAudit(user, "CREATE_MEDICATION", "medications", `Added ${med.name} ${med.dosage}`);
    saveStore(store);
    res.status(201).json({ medication: serializeMedication(med) });
  });

  router.put("/medications/:id", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const medId = Number(req.params.id);
    const allowedIds = accessiblePatientIds(user);
    const med = store.medications.find((m) => m.id === medId);
    if (!med || !allowedIds.includes(med.patient_id)) {
      res.status(404).json({ error: "Medication not found" });
      return;
    }

    const stringFields = [
      "name",
      "medicine_type",
      "dosage",
      "condition_category",
      "unit",
      "instructions",
      "prescription_expiry",
      "morning_time",
      "afternoon_time",
      "night_time",
      "start_date",
      "end_date",
      "repeat_days",
    ] as const;
    for (const f of stringFields) {
      if (req.body?.[f] !== undefined) {
        (med as any)[f] = req.body[f];
      }
    }
    if (req.body?.is_active !== undefined && req.body?.is_active !== null) {
      med.is_active = Boolean(req.body.is_active);
    }
    if (
      req.body?.initial_quantity !== undefined &&
      req.body?.initial_quantity !== null
    ) {
      med.initial_quantity = Math.max(1, Number(req.body.initial_quantity));
    }
    if (
      req.body?.remaining_stock !== undefined &&
      req.body?.remaining_stock !== null
    ) {
      med.remaining_stock = Math.max(0, Number(req.body.remaining_stock));
    }
    if (
      req.body?.qty_per_dose !== undefined &&
      req.body?.qty_per_dose !== null
    ) {
      med.qty_per_dose = Math.max(0.25, Number(req.body.qty_per_dose));
    }
    if (
      req.body?.frequency_per_day !== undefined &&
      req.body?.frequency_per_day !== null
    ) {
      med.frequency_per_day = Math.max(1, Number(req.body.frequency_per_day));
    }
    if (req.body?.schedule_slots) {
      med.schedule_slots = Array.isArray(req.body.schedule_slots)
        ? req.body.schedule_slots.join(",")
        : String(req.body.schedule_slots);
    }

    saveStore(store);
    res.json({ medication: serializeMedication(med) });
  });

  router.post("/medications/:id/refill", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const medId = Number(req.params.id);
    const addedQty = Number(req.body?.added_quantity || 30);
    const allowedIds = accessiblePatientIds(user);
    const med = store.medications.find((m) => m.id === medId);
    if (!med || !allowedIds.includes(med.patient_id)) {
      res.status(404).json({ error: "Medication not found" });
      return;
    }

    med.remaining_stock = Number((med.remaining_stock + addedQty).toFixed(1));
    if (med.remaining_stock > med.initial_quantity) {
      med.initial_quantity = med.remaining_stock;
    }

    store.notifications.push({
      id: store.nextId.notification++,
      patient_id: med.patient_id,
      recipient_user_id: user.id,
      medication_id: med.id,
      alert_type: "refill",
      channel: "push",
      title: `Refill Logged: ${med.name}`,
      message: `Added ${Math.round(addedQty)} ${med.unit}. Updated stock: ${Math.round(med.remaining_stock)} ${med.unit}.`,
      is_read: true,
      created_at: new Date().toISOString(),
    });

    saveStore(store);
    res.json({ medication: serializeMedication(med) });
  });

  router.delete("/medications/:id", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const medId = Number(req.params.id);
    const allowedIds = accessiblePatientIds(user);
    const idx = store.medications.findIndex((m) => m.id === medId);
    if (idx === -1 || !allowedIds.includes(store.medications[idx].patient_id)) {
      res.status(404).json({ error: "Medication not found" });
      return;
    }

    store.medications.splice(idx, 1);
    store.doses = store.doses.filter((d) => d.medication_id !== medId);
    saveStore(store);
    res.json({ deleted: true, id: medId });
  });

  router.get("/doses/today", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const patientId = req.query.patient_id
      ? Number(req.query.patient_id)
      : null;
    const allowedIds = accessiblePatientIds(user);
    const todayStr = isoDateOffset(0);
    if (!allowedIds.length) {
      res.json({ date: todayStr, doses: [] });
      return;
    }

    const targetIds =
      patientId && allowedIds.includes(patientId)
        ? [patientId]
        : [allowedIds[0]];
    ensureTodayDoses(targetIds);

    const logs = store.doses
      .filter(
        (d) =>
          targetIds.includes(d.patient_id) && d.scheduled_date === todayStr
      )
      .sort((a, b) => a.scheduled_time.localeCompare(b.scheduled_time));
    const medsMap = new Map(
      store.medications
        .filter((m) => targetIds.includes(m.patient_id))
        .map((m) => [m.id, m])
    );
    const allLogs = store.doses.filter((d) =>
      targetIds.includes(d.patient_id)
    );

    const result = [];
    for (const log of logs) {
      const med = medsMap.get(log.medication_id);
      if (!med || !med.is_active) continue;
      const pred = computeRefillPrediction(med, allLogs);
      result.push({
        id: log.id,
        medication_id: med.id,
        patient_id: log.patient_id,
        medication_name: med.name,
        medicine_type: med.medicine_type || "Tablet",
        dosage: med.dosage,
        condition_category: med.condition_category,
        unit: med.unit,
        qty_per_dose: med.qty_per_dose,
        remaining_stock: Number(med.remaining_stock.toFixed(1)),
        days_remaining: pred.days_remaining,
        urgency: pred.urgency,
        instructions: med.instructions,
        scheduled_date: log.scheduled_date,
        slot: log.slot,
        scheduled_time: log.scheduled_time,
        status: log.status,
        action_at: log.action_at,
      });
    }

    res.json({ date: todayStr, doses: result });
  });

  router.get("/doses/history", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const patientId = req.query.patient_id
      ? Number(req.query.patient_id)
      : null;
    const period = String(req.query.period || "weekly")
      .trim()
      .toLowerCase();
    const dateFilter = String(req.query.date || "").trim();
    const statusFilter = String(req.query.status || "all")
      .trim()
      .toLowerCase();

    const allowedIds = accessiblePatientIds(user);
    if (!allowedIds.length) {
      res.json({
        history: [],
        summary: { taken: 0, missed: 0, snoozed: 0, pending: 0 },
      });
      return;
    }

    const targetIds =
      patientId && allowedIds.includes(patientId)
        ? [patientId]
        : [allowedIds[0]];
    const todayStr = isoDateOffset(0);
    const weekCutoff = isoDateOffset(-6);
    const monthCutoff = isoDateOffset(-29);

    let logs = store.doses.filter((d) => targetIds.includes(d.patient_id));
    if (dateFilter) {
      logs = logs.filter((d) => d.scheduled_date === dateFilter);
    } else if (period === "daily") {
      logs = logs.filter((d) => d.scheduled_date === todayStr);
    } else if (period === "weekly") {
      logs = logs.filter((d) => d.scheduled_date >= weekCutoff);
    } else if (period === "monthly") {
      logs = logs.filter((d) => d.scheduled_date >= monthCutoff);
    }

    if (["taken", "missed", "snoozed", "pending"].includes(statusFilter)) {
      logs = logs.filter((d) => d.status === statusFilter);
    }

    logs.sort((a, b) => {
      const dc = b.scheduled_date.localeCompare(a.scheduled_date);
      return dc !== 0 ? dc : a.scheduled_time.localeCompare(b.scheduled_time);
    });
    logs = logs.slice(0, 250);

    const medsMap = new Map(
      store.medications
        .filter((m) => targetIds.includes(m.patient_id))
        .map((m) => [m.id, m])
    );

    const summary = { taken: 0, missed: 0, snoozed: 0, pending: 0 };
    const history = [];
    for (const log of logs) {
      const med = medsMap.get(log.medication_id);
      if (!med) continue;
      if (log.status in summary) {
        (summary as any)[log.status] += 1;
      }
      history.push({
        id: log.id,
        medication_id: med.id,
        patient_id: log.patient_id,
        medication_name: med.name,
        medicine_type: med.medicine_type || "Tablet",
        dosage: med.dosage,
        condition_category: med.condition_category,
        scheduled_date: log.scheduled_date,
        slot: log.slot,
        scheduled_time: log.scheduled_time,
        status: log.status,
        action_at: log.action_at,
        quantity_taken: log.quantity_taken,
      });
    }

    res.json({ history, summary });
  });

  router.post("/reminders/check-due", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const patientId = req.body?.patient_id ? Number(req.body.patient_id) : null;
    const now = new Date();
    const nowHhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;
    const todayStr = isoDateOffset(0);

    const allowedIds = accessiblePatientIds(user);
    if (!allowedIds.length) {
      res.json({ due_reminders: [], generated: 0, checked_at: nowHhmm });
      return;
    }

    const targetIds =
      patientId && allowedIds.includes(patientId) ? [patientId] : allowedIds;
    ensureTodayDoses(targetIds);

    const logs = store.doses.filter(
      (d) =>
        targetIds.includes(d.patient_id) &&
        d.scheduled_date === todayStr &&
        (d.status === "pending" || d.status === "snoozed")
    );
    const medsMap = new Map(
      store.medications
        .filter((m) => targetIds.includes(m.patient_id))
        .map((m) => [m.id, m])
    );
    const existingTitles = new Set(
      store.notifications
        .filter(
          (n) =>
            targetIds.includes(n.patient_id) && n.alert_type === "reminder"
        )
        .map((n) => `${n.patient_id}:${n.medication_id}:${n.title}`)
    );

    const dueList = [];
    let generated = 0;
    for (const log of logs) {
      const med = medsMap.get(log.medication_id);
      if (!med || !med.is_active) continue;
      if ((log.scheduled_time || "08:00") <= nowHhmm) {
        const title = `Dose Due (${todayStr} ${log.scheduled_time}): ${med.name}`;
        dueList.push({
          dose_id: log.id,
          patient_id: log.patient_id,
          medication_id: med.id,
          medication_name: med.name,
          dosage: med.dosage,
          scheduled_time: log.scheduled_time,
          slot: log.slot,
          status: log.status,
        });
        const key = `${log.patient_id}:${med.id}:${title}`;
        if (!existingTitles.has(key)) {
          existingTitles.add(key);
          store.notifications.push({
            id: store.nextId.notification++,
            patient_id: log.patient_id,
            recipient_user_id: user.id,
            medication_id: med.id,
            alert_type: "reminder",
            channel: "push",
            title,
            message: `Time to take ${med.name} ${med.dosage} (${log.slot} schedule at ${log.scheduled_time}).`,
            is_read: false,
            created_at: new Date().toISOString(),
          });
          generated += 1;
        }
      }
    }

    if (generated > 0) saveStore(store);

    const allMeds = store.medications.filter(
      (m) => targetIds.includes(m.patient_id) && m.is_active
    );
    const allLogs = store.doses.filter((d) => targetIds.includes(d.patient_id));
    const existingAuto = new Set(
      store.notifications
        .filter(
          (n) =>
            targetIds.includes(n.patient_id) &&
            (n.alert_type === "expiry" || n.alert_type === "refill")
        )
        .map((n) => `${n.patient_id}:${n.medication_id}:${n.alert_type}:${n.title}`)
    );
    let expiryAlerts = 0;
    let refillAlerts = 0;

    for (const med of allMeds) {
      const pred = computeRefillPrediction(med, allLogs);
      if (
        pred.expiry_status === "expired" ||
        pred.expiry_status === "expiring_soon"
      ) {
        const dLeft = pred.expiry_days_left ?? 0;
        const label =
          dLeft < 0
            ? "Prescription Expired"
            : `Prescription Expiring (${dLeft}d)`;
        const title = `${label}: ${med.name}`;
        const key = `${med.patient_id}:${med.id}:expiry:${title}`;
        if (!existingAuto.has(key)) {
          existingAuto.add(key);
          store.notifications.push({
            id: store.nextId.notification++,
            patient_id: med.patient_id,
            recipient_user_id: user.id,
            medication_id: med.id,
            alert_type: "expiry",
            channel: "email",
            title,
            message:
              dLeft < 0
                ? `${med.name} (${med.dosage}) prescription expired on ${med.prescription_expiry}. Please renew.`
                : `${med.name} (${med.dosage}) prescription expires on ${med.prescription_expiry} (${dLeft} days left).`,
            is_read: false,
            created_at: new Date().toISOString(),
          });
          expiryAlerts += 1;
        }
      }
      if (pred.urgency === "critical") {
        const title = `Refill Needed (${todayStr}): ${med.name}`;
        const key = `${med.patient_id}:${med.id}:refill:${title}`;
        if (!existingAuto.has(key)) {
          existingAuto.add(key);
          store.notifications.push({
            id: store.nextId.notification++,
            patient_id: med.patient_id,
            recipient_user_id: user.id,
            medication_id: med.id,
            alert_type: "refill",
            channel: "push",
            title,
            message: `${med.name} (${med.dosage}) has ${Math.round(med.remaining_stock)} ${med.unit} left (~${pred.days_remaining} days). Please arrange a refill.`,
            is_read: false,
            created_at: new Date().toISOString(),
          });
          refillAlerts += 1;
        }
      }
    }
    if (expiryAlerts > 0 || refillAlerts > 0) saveStore(store);

    res.json({
      due_reminders: dueList,
      generated,
      expiry_alerts_generated: expiryAlerts,
      refill_alerts_generated: refillAlerts,
      checked_at: nowHhmm,
    });
  });

  router.post("/doses/:id/action", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const doseId = Number(req.params.id);
    const action = String(req.body?.action || "")
      .trim()
      .toLowerCase() as DoseLogRecord["status"];
    if (!["taken", "missed", "snoozed", "pending"].includes(action)) {
      res.status(400).json({
        error: "Invalid action. Must be taken, missed, snoozed, or pending",
      });
      return;
    }

    const allowedIds = accessiblePatientIds(user);
    const log = store.doses.find((d) => d.id === doseId);
    if (!log || !allowedIds.includes(log.patient_id)) {
      res.status(404).json({ error: "Dose schedule entry not found" });
      return;
    }

    const med = store.medications.find((m) => m.id === log.medication_id);
    const prevStatus = log.status;
    log.status = action;
    log.action_at = action !== "pending" ? new Date().toISOString() : null;

    if (med) {
      if (prevStatus !== "taken" && action === "taken") {
        med.remaining_stock = Math.max(
          0,
          Number((med.remaining_stock - med.qty_per_dose).toFixed(2))
        );
        log.quantity_taken = med.qty_per_dose;

        const pred = computeRefillPrediction(med);
        if (pred.urgency === "critical") {
          store.notifications.push({
            id: store.nextId.notification++,
            patient_id: med.patient_id,
            recipient_user_id: user.id,
            medication_id: med.id,
            alert_type: "refill",
            channel: "push",
            title: `Low Stock Alert: ${med.name}`,
            message: `${med.name} (${med.dosage}) has ${Math.round(med.remaining_stock)} ${med.unit} left (~${pred.days_remaining} days). Arrange a refill soon.`,
            is_read: false,
            created_at: new Date().toISOString(),
          });
        }
      } else if (prevStatus === "taken" && action !== "taken") {
        med.remaining_stock = Number(
          (
            med.remaining_stock + (log.quantity_taken || med.qty_per_dose)
          ).toFixed(2)
        );
        log.quantity_taken = 0;
      }

      if (action === "missed" && prevStatus !== "missed") {
        const patient = store.patients.find((p) => p.id === log.patient_id);
        const recipientId =
          patient && patient.caregiver_id ? patient.caregiver_id : user.id;
        store.notifications.push({
          id: store.nextId.notification++,
          patient_id: log.patient_id,
          recipient_user_id: recipientId,
          medication_id: med.id,
          alert_type: "missed_dose",
          channel: "push",
          title: `Missed Dose: ${med.name} (${log.slot.charAt(0).toUpperCase() + log.slot.slice(1)})`,
          message: `${patient ? patient.full_name : "Patient"} missed ${med.name} ${med.dosage} scheduled for ${log.scheduled_time}.`,
          is_read: false,
          created_at: new Date().toISOString(),
        });
      }
    }

    saveStore(store);
    res.json({
      dose: {
        id: log.id,
        status: log.status,
        action_at: log.action_at,
        remaining_stock: med ? Number(med.remaining_stock.toFixed(1)) : null,
      },
    });
  });

  router.post("/ocr/extract", requireAuth(), (req, res) => {
    const rawText = req.body?.raw_text;
    if (typeof rawText === "string" && rawText.trim().length > 0) {
      const parsed = parsePrescriptionText(rawText);
      res.json({
        extraction: {
          ...parsed,
          ocr_engine: req.body?.engine || "tesseract-client",
        },
      });
      return;
    }

    res.status(422).json({
      error:
        "Server Tesseract CLI unavailable; delegating OCR to browser worker.",
    });
  });

  router.get("/analytics", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const patientId = req.query.patient_id
      ? Number(req.query.patient_id)
      : null;
    const allowedIds = accessiblePatientIds(user);
    if (!allowedIds.length) {
      res.json({
        adherence_rate: 0,
        daily_trend: [],
        slot_consistency: [],
        condition_distribution: [],
        refill_runway: [],
      });
      return;
    }

    const targetIds =
      patientId && allowedIds.includes(patientId)
        ? [patientId]
        : [allowedIds[0]];
    ensureTodayDoses(targetIds);

    const meds = store.medications.filter(
      (m) => targetIds.includes(m.patient_id) && m.is_active
    );
    const logs = store.doses.filter((d) => targetIds.includes(d.patient_id));
    const completed = logs.filter(
      (l) => l.status === "taken" || l.status === "missed"
    );
    const takenTotal = completed.filter((l) => l.status === "taken").length;
    const missedTotal = completed.filter((l) => l.status === "missed").length;
    const todayStr = isoDateOffset(0);
    const pendingToday = logs.filter(
      (l) =>
        l.scheduled_date === todayStr &&
        (l.status === "pending" || l.status === "snoozed")
    ).length;
    const adherenceRate = completed.length
      ? Number(((takenTotal / completed.length) * 100).toFixed(1))
      : 0.0;

    const dailyTrend = [];
    for (let offset = -13; offset <= 0; offset++) {
      const dStr = isoDateOffset(offset);
      const dLogs = logs.filter((l) => l.scheduled_date === dStr);
      const t = dLogs.filter((l) => l.status === "taken").length;
      const m = dLogs.filter((l) => l.status === "missed").length;
      const denom = t + m;
      const pct = denom > 0 ? Number(((t / denom) * 100).toFixed(1)) : 0.0;
      dailyTrend.push({
        date: dStr,
        label: formatShortDateLabel(dStr),
        taken: t,
        missed: m,
        adherence_pct: pct,
      });
    }

    let streakDays = 0;
    let streakBroken = false;
    for (const dayItem of [...dailyTrend.slice(0, -1)].reverse()) {
      if (!streakBroken && dayItem.missed === 0 && dayItem.taken > 0) {
        streakDays += 1;
      } else if (dayItem.missed > 0) {
        streakBroken = true;
      }
    }

    const slotConsistency = (["morning", "afternoon", "night"] as const).map(
      (slotName) => {
        const sLogs = completed.filter((l) => l.slot === slotName);
        const sT = sLogs.filter((l) => l.status === "taken").length;
        const sM = sLogs.filter((l) => l.status === "missed").length;
        const rate = sLogs.length
          ? Number(((sT / sLogs.length) * 100).toFixed(1))
          : 0.0;
        return {
          slot: slotName.charAt(0).toUpperCase() + slotName.slice(1),
          taken: sT,
          missed: sM,
          rate,
        };
      }
    );

    const condMap = new Map<
      string,
      { condition: string; count: number; daysSum: number }
    >();
    const refillRunway = meds
      .map((med) => {
        const pred = computeRefillPrediction(med, logs);
        const entry = condMap.get(med.condition_category) || {
          condition: med.condition_category,
          count: 0,
          daysSum: 0,
        };
        entry.count += 1;
        entry.daysSum += pred.days_remaining;
        condMap.set(med.condition_category, entry);

        return {
          id: med.id,
          name: med.name,
          dosage: med.dosage,
          condition: med.condition_category,
          remaining_stock: pred.remaining_stock,
          unit: med.unit,
          days_remaining: pred.days_remaining,
          estimated_depletion_date: pred.estimated_depletion_date,
          recommended_refill_date: pred.recommended_refill_date,
          urgency: pred.urgency,
          status_label: pred.status_label,
          prescription_expiry: med.prescription_expiry,
          expiry_days_left: pred.expiry_days_left,
          expiry_status: pred.expiry_status,
        };
      })
      .sort((a, b) => a.days_remaining - b.days_remaining);

    const conditionDistribution = Array.from(condMap.values()).map((v) => ({
      condition: v.condition,
      count: v.count,
      avg_days_left: Number((v.daysSum / v.count).toFixed(1)),
    }));

    res.json({
      adherence_rate: adherenceRate,
      streak_days: streakDays,
      taken_count: takenTotal,
      missed_count: missedTotal,
      pending_today: pendingToday,
      active_medications: meds.length,
      low_stock_count: refillRunway.filter(
        (r) => r.urgency === "critical" || r.urgency === "warning"
      ).length,
      daily_trend: dailyTrend,
      slot_consistency: slotConsistency,
      condition_distribution: conditionDistribution,
      refill_runway: refillRunway,
    });
  });

  router.get("/notifications", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const patientId = req.query.patient_id
      ? Number(req.query.patient_id)
      : null;
    const allowedIds = accessiblePatientIds(user);
    if (!allowedIds.length) {
      res.json({ notifications: [] });
      return;
    }

    const targetIds =
      patientId && allowedIds.includes(patientId) ? [patientId] : allowedIds;
    const notifs = store.notifications
      .filter((n) => targetIds.includes(n.patient_id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 40);
    const patientsMap = new Map(
      store.patients
        .filter((p) => targetIds.includes(p.id))
        .map((p) => [p.id, p.full_name])
    );

    res.json({
      notifications: notifs.map((n) => ({
        id: n.id,
        patient_id: n.patient_id,
        patient_name: patientsMap.get(n.patient_id) || "Patient",
        medication_id: n.medication_id,
        alert_type: n.alert_type,
        channel: n.channel,
        title: n.title,
        message: n.message,
        is_read: n.is_read,
        created_at: n.created_at,
      })),
    });
  });

  router.post(
    "/notifications/ping",
    requireAuth(["caregiver"]),
    (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const patientId = Number(req.body?.patient_id || 0);
    let channel = String(req.body?.channel || "push").toLowerCase();
    if (!["push", "email", "sms"].includes(channel)) channel = "push";
    const message = String(req.body?.message || "").trim();
    const title = String(req.body?.title || `Reminder from ${user.name}`).trim();

    const allowedIds = accessiblePatientIds(user);
    if (!allowedIds.includes(patientId)) {
      res.status(403).json({ error: "Access denied to patient" });
      return;
    }
    if (!message) {
      res.status(400).json({ error: "Notification message is required" });
      return;
    }

    const notif: NotificationLogRecord = {
      id: store.nextId.notification++,
      patient_id: patientId,
      recipient_user_id: user.id,
      medication_id: null,
      alert_type: "caregiver_ping",
      channel,
      title,
      message,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    store.notifications.push(notif);
    logAudit(user, "DISPATCH_REMINDER", "notifications", `Sent ${channel} reminder to patient #${patientId}`);
    saveStore(store);
    res.status(201).json({ sent: true, id: notif.id });
  });

  router.post("/alerts/emergency", requireAuth(["patient"]), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const allowedIds = accessiblePatientIds(user);
    if (!allowedIds.length) {
      res.status(400).json({ error: "No accessible patient profile found" });
      return;
    }
    const requestedPid = req.body?.patient_id ? Number(req.body.patient_id) : null;
    const patientId =
      requestedPid && allowedIds.includes(requestedPid)
        ? requestedPid
        : allowedIds[0];
    const patient = store.patients.find((p) => p.id === patientId);
    const message = String(
      req.body?.message || "Patient requested immediate medication assistance."
    ).trim();
    const recipientId =
      patient && patient.caregiver_id ? patient.caregiver_id : user.id;

    const notif: NotificationLogRecord = {
      id: store.nextId.notification++,
      patient_id: patientId,
      recipient_user_id: recipientId,
      medication_id: null,
      alert_type: "emergency",
      channel: "sms",
      title: `EMERGENCY ALERT: ${patient ? patient.full_name : user.name}`,
      message,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    store.notifications.push(notif);
    logAudit(user, "EMERGENCY_ALERT", "notifications", `Emergency alert for patient #${patientId}: ${message.slice(0, 120)}`);
    saveStore(store);
    res.status(201).json({ sent: true, id: notif.id, alert_type: "emergency" });
  });

  router.patch("/notifications/:id/read", requireAuth(), (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    const notifId = Number(req.params.id);
    const allowedIds = accessiblePatientIds(user);
    const notif = store.notifications.find((n) => n.id === notifId);
    if (!notif || !allowedIds.includes(notif.patient_id)) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }
    notif.is_read = true;
    saveStore(store);
    res.json({ id: notif.id, is_read: true });
  });

  router.put(
    "/settings/notifications",
    requireAuth(["caregiver", "admin"]),
    (req, res) => {
    const user: UserRecord = (req as any).currentUser;
    let setting = store.settings.find((s) => s.user_id === user.id);
    if (!setting) {
      setting = {
        id: store.nextId.setting++,
        user_id: user.id,
        push_enabled: true,
        email_enabled: true,
        sms_enabled: false,
        low_stock_threshold_days: 5,
        caregiver_escalation_minutes: 45,
        morning_window: "08:00",
        afternoon_window: "13:30",
        night_window: "21:00",
      };
      store.settings.push(setting);
    }

    for (const f of ["push_enabled", "email_enabled", "sms_enabled"] as const) {
      if (req.body?.[f] !== undefined) {
        setting[f] = Boolean(req.body[f]);
      }
    }
    if (req.body?.low_stock_threshold_days !== undefined) {
      setting.low_stock_threshold_days = Math.max(
        1,
        Math.min(30, Number(req.body.low_stock_threshold_days))
      );
    }
    if (req.body?.caregiver_escalation_minutes !== undefined) {
      setting.caregiver_escalation_minutes = Math.max(
        10,
        Math.min(240, Number(req.body.caregiver_escalation_minutes))
      );
    }
    for (const f of [
      "morning_window",
      "afternoon_window",
      "night_window",
    ] as const) {
      if (req.body?.[f]) {
        setting[f] = String(req.body[f]);
      }
    }

    logAudit(user, "UPDATE_ALERT_SETTINGS", "notification_settings", `Updated escalation=${setting.caregiver_escalation_minutes}m, lead=${setting.low_stock_threshold_days}d`);
    saveStore(store);
    res.json({ updated: true });
  });

  router.get(
    "/caregiver/overview",
    requireAuth(["caregiver", "admin"]),
    (req, res) => {
      const user: UserRecord = (req as any).currentUser;
      const allowedIds = accessiblePatientIds(user);
      if (!allowedIds.length) {
        res.json({
          summary: {
            assigned_patients: 0,
            doses_taken_today: 0,
            doses_missed_today: 0,
            doses_pending_today: 0,
            total_doses_today: 0,
            refill_alerts: 0,
            adherence_rate: 0.0,
            taken_14d: 0,
            missed_14d: 0,
            total_14d: 0,
          },
          patients: [],
          today_schedule: [],
          alerts: [],
        });
        return;
      }

      ensureTodayDoses(allowedIds);
      const todayStr = isoDateOffset(0);
      const cutoffStr = isoDateOffset(-13);

      const patients = store.patients
        .filter((p) => allowedIds.includes(p.id))
        .sort((a, b) => a.id - b.id);
      const meds = store.medications.filter(
        (m) => allowedIds.includes(m.patient_id) && m.is_active
      );
      const allLogs = store.doses
        .filter((d) => allowedIds.includes(d.patient_id))
        .sort((a, b) => a.scheduled_time.localeCompare(b.scheduled_time));
      const notifs = store.notifications
        .filter((n) => allowedIds.includes(n.patient_id))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 12);

      const patientsMap = new Map(patients.map((p) => [p.id, p]));
      const medsMap = new Map(meds.map((m) => [m.id, m]));
      const medPredictions = new Map(
        meds.map((m) => [
          m.id,
          computeRefillPrediction(
            m,
            allLogs.filter((l) => l.patient_id === m.patient_id)
          ),
        ])
      );

      const todaySchedule: Array<Record<string, unknown>> = [];
      const seenToday = new Set<string>();
      for (const log of allLogs) {
        if (log.scheduled_date !== todayStr) continue;
        const key = `${log.patient_id}:${log.medication_id}:${log.slot}`;
        if (seenToday.has(key)) continue;
        seenToday.add(key);
        const med = medsMap.get(log.medication_id);
        const pat = patientsMap.get(log.patient_id);
        if (!med || !pat) continue;
        const pred = medPredictions.get(med.id);
        todaySchedule.push({
          id: log.id,
          patient_id: pat.id,
          patient_name: pat.full_name,
          medication_id: med.id,
          medication_name: med.name,
          dosage: med.dosage,
          unit: med.unit,
          condition_category: med.condition_category,
          slot: log.slot,
          scheduled_time: log.scheduled_time,
          status: log.status,
          remaining_stock: Number(Number(med.remaining_stock).toFixed(1)),
          days_remaining: pred ? pred.days_remaining : 0,
          urgency: pred ? pred.urgency : "nominal",
        });
      }

      const completed14d = allLogs.filter(
        (l) =>
          l.scheduled_date >= cutoffStr &&
          (l.status === "taken" || l.status === "missed")
      );
      const taken14d = completed14d.filter((l) => l.status === "taken").length;
      const missed14d = completed14d.filter((l) => l.status === "missed").length;
      const total14d = completed14d.length;
      const adherenceRate = total14d
        ? Number(((taken14d / total14d) * 100).toFixed(1))
        : 0.0;

      const patientCards = patients.map((p) => {
        const pMeds = meds.filter((m) => m.patient_id === p.id);
        const pToday = todaySchedule.filter((d) => d.patient_id === p.id);
        const pCompleted = completed14d.filter((l) => l.patient_id === p.id);
        const pTaken = pCompleted.filter((l) => l.status === "taken").length;
        const pAdh = pCompleted.length
          ? Number(((pTaken / pCompleted.length) * 100).toFixed(1))
          : 0.0;
        const pLowStock = pMeds.filter((m) => {
          const u = medPredictions.get(m.id)?.urgency;
          return u === "critical" || u === "warning";
        }).length;

        return {
          ...serializePatient(p),
          active_medications: pMeds.length,
          today_taken: pToday.filter((d) => d.status === "taken").length,
          today_missed: pToday.filter((d) => d.status === "missed").length,
          today_total: pToday.length,
          adherence_rate: pAdh,
          low_stock_count: pLowStock,
        };
      });

      const refillAlerts = Array.from(medPredictions.values()).filter(
        (pred) => pred.urgency === "critical" || pred.urgency === "warning"
      ).length;

      res.json({
        summary: {
          assigned_patients: patients.length,
          doses_taken_today: todaySchedule.filter((d) => d.status === "taken")
            .length,
          doses_missed_today: todaySchedule.filter((d) => d.status === "missed")
            .length,
          doses_pending_today: todaySchedule.filter(
            (d) => d.status === "pending" || d.status === "snoozed"
          ).length,
          total_doses_today: todaySchedule.length,
          refill_alerts: refillAlerts,
          adherence_rate: adherenceRate,
          taken_14d: taken14d,
          missed_14d: missed14d,
          total_14d: total14d,
        },
        patients: patientCards,
        today_schedule: todaySchedule,
        alerts: notifs.map((n) => ({
          id: n.id,
          patient_id: n.patient_id,
          patient_name: patientsMap.get(n.patient_id)?.full_name || "Patient",
          medication_id: n.medication_id,
          alert_type: n.alert_type,
          channel: n.channel,
          title: n.title,
          message: n.message,
          is_read: n.is_read,
          created_at: n.created_at,
        })),
      });
    }
  );

  router.get("/admin/overview", requireAuth(["admin"]), (_req, res) => {
    const users = [...store.users].sort((a, b) => a.id - b.id);
    const patients = [...store.patients].sort((a, b) => a.id - b.id);
    const medsCount = store.medications.filter((m) => m.is_active).length;
    const logs = store.doses.filter(
      (d) => d.status === "taken" || d.status === "missed"
    );
    const taken = logs.filter((l) => l.status === "taken").length;
    const platformAdherence = logs.length
      ? Number(((taken / logs.length) * 100).toFixed(1))
      : 0.0;

    res.json({
      database: dbInfo,
      stats: {
        total_users: users.length,
        total_patients: patients.length,
        active_medications: medsCount,
        platform_adherence: platformAdherence,
        notifications_dispatched: store.notifications.length,
      },
      users: users.map(serializeUser),
      patients: patients.map(serializePatient),
    });
  });

  router.patch(
    "/admin/patients/:id/assign",
    requireAuth(["admin"]),
    (req, res) => {
      const user: UserRecord = (req as any).currentUser;
      const patientId = Number(req.params.id);
      const caregiverId = req.body?.caregiver_id;
      const patient = store.patients.find((p) => p.id === patientId);
      if (!patient) {
        res.status(404).json({ error: "Patient not found" });
        return;
      }

      if (caregiverId) {
        const cg = store.users.find(
          (u) => u.id === Number(caregiverId) && u.role === "caregiver"
        );
        if (!cg) {
          res.status(400).json({ error: "Valid caregiver user not found" });
          return;
        }
        patient.caregiver_id = cg.id;
      } else {
        patient.caregiver_id = null;
      }

      logAudit(user, "ASSIGN_CAREGIVER", "patient_profiles", `Patient #${patientId} assigned to caregiver #${caregiverId}`);
      saveStore(store);
      res.json({ patient: serializePatient(patient) });
    }
  );

  router.get("/admin/audit-logs", requireAuth(["admin"]), (req, res) => {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 60)));
    const logs = [...(store.auditLogs || [])]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit);
    res.json({ logs });
  });

  app.use("/api", router);
}
