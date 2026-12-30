import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Activity, AlarmClock, ArrowLeft, ArrowRight, BarChart3, Bell, CalendarDays,
  Check, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Clock3, FileText,
  History, ImagePlus, ListFilter, PackageCheck, Pill, Plus, ScanLine, Search, ShieldCheck,
  Trash2, X,
} from "lucide-react";
import api, { getErrorMessage } from "../services/api.js";
import { formatMedicineDose } from "../services/medicines.js";
import { buildMedicineCalendar } from "../services/calendarExport.js";
import { getMissingPrescriptionFields, parsePrescriptionFields } from "../services/prescriptionFields.js";
import { scanPrescriptionFile } from "../services/prescriptionScan.js";
import { useAuth } from "../context/AuthContext.jsx";
import { Button, Card, EmptyState, Field, LoadingState, Notice, PageTitle } from "../components/UI.jsx";
import ProgressRing from "../components/ProgressRing.jsx";
import "../medicine.css";

const AdherenceChart = lazy(() => import("../components/AdherenceChart.jsx"));

const periods = ["morning", "afternoon", "evening", "night"];
const frequencySlotCount = { once_daily: 1, twice_daily: 2, three_daily: 3, four_daily: 4 };
const frequencyLabels = {
  once_daily: "Once daily",
  twice_daily: "Twice daily",
  three_daily: "Three times daily",
  four_daily: "Four times daily",
  custom: "Custom schedule",
};
const defaultSlotsByFrequency = {
  once_daily: [{ period: "morning", time: "08:00" }],
  twice_daily: [{ period: "morning", time: "08:00" }, { period: "night", time: "20:00" }],
  three_daily: [{ period: "morning", time: "08:00" }, { period: "afternoon", time: "13:00" }, { period: "night", time: "20:00" }],
  four_daily: [
    { period: "morning", time: "08:00" },
    { period: "afternoon", time: "13:00" },
    { period: "evening", time: "18:00" },
    { period: "night", time: "21:00" },
  ],
  custom: [{ period: "morning", time: "08:00" }],
};
const periodLabels = { morning: "Morning", afternoon: "Afternoon", evening: "Evening", night: "Night" };
const typeOptions = ["Tablet", "Capsule", "Syrup", "Injection", "Drops", "Inhaler", "Cream", "Other"];
const todayString = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const shiftDate = (date, offset) => {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + offset);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
};
const periodForDoseTime = (time) => {
  const hour = Number(time.split(":")[0]);
  return hour >= 5 && hour < 12 ? "morning"
    : hour >= 12 && hour < 17 ? "afternoon"
      : hour >= 17 && hour < 21 ? "evening" : "night";
};
const formatTime = (value) => new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const formatDate = (value, options = { weekday: "long", month: "long", day: "numeric" }) => new Date(`${value}T12:00:00`).toLocaleDateString([], options);

function emptyMedicine() {
  const start = todayString();
  return {
    name: "", brand_name: "", generic_name: "", medicine_type: "", strength: "", category: "Prescription",
    dosage_amount: "", dosage_unit: "", units_per_dose: "", frequency: "", duration_days: "",
    start_date: start, end_date: "", timing_slots: [],
    food_instruction: "none", instructions: "", notes: "", prescriber_name: "", prescriber_contact: "",
    initial_quantity: "", current_stock: "",
    quantity_unit: "", low_stock_threshold: "", reminders_enabled: true,
    notification_preference: "in_app", snooze_minutes: "10",
  };
}

function fromMedicine(medicine) {
  return {
    ...medicine,
    brand_name: medicine.brand_name || "",
    generic_name: medicine.generic_name || "",
    dosage_unit: medicine.dosage_unit || "",
    instructions: medicine.instructions || "",
    prescriber_name: medicine.prescriber_name || "",
    prescriber_contact: medicine.prescriber_contact || "",
    units_per_dose: String(medicine.units_per_dose),
    duration_days: String(medicine.duration_days),
    initial_quantity: String(medicine.initial_quantity),
    current_stock: String(medicine.current_stock),
    low_stock_threshold: String(medicine.low_stock_threshold),
    snooze_minutes: String(medicine.snooze_minutes),
    timing_slots: medicine.timing_slots.map((slot) => ({ period: slot.period, time: slot.time.slice(0, 5) })),
  };
}

function toPayload(form) {
  return {
    ...form,
    units_per_dose: Number(form.units_per_dose),
    duration_days: Number(form.duration_days),
    initial_quantity: Number(form.initial_quantity),
    current_stock: Number(form.current_stock),
    low_stock_threshold: Number(form.low_stock_threshold),
    snooze_minutes: Number(form.snooze_minutes),
    timing_slots: form.timing_slots.map((slot) => ({ ...slot, time: `${slot.time}:00` })),
  };
}

function IconButton({ label, children, ...props }) {
  return <button className="icon-button" aria-label={label} title={label} {...props}>{children}</button>;
}

function MedicineImage({ medicine, large = false }) {
  const [imageUrl, setImageUrl] = useState("");
  useEffect(() => {
    let objectUrl;
    if (!medicine.image_available) return undefined;
    api.get(`/medicines/${medicine.medicine_id}/assets/image`, { responseType: "blob" })
      .then(({ data }) => { objectUrl = URL.createObjectURL(data); setImageUrl(objectUrl); })
      .catch(() => setImageUrl(""));
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [medicine.image_available, medicine.medicine_id]);
  return imageUrl
    ? <img className={`medicine-photo ${large ? "medicine-photo-large" : ""}`} src={imageUrl} alt={`${medicine.name} package`} />
    : <span className={`medicine-art ${large ? "medicine-art-large" : ""}`}><Pill size={large ? 30 : 24} strokeWidth={1.7} /></span>;
}

export function MedicineFormModal({ initialMedicine, onClose, onSaved }) {
  const [form, setForm] = useState(() => initialMedicine ? fromMedicine(initialMedicine) : emptyMedicine());
  const [image, setImage] = useState(null);
  const [prescription, setPrescription] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [section, setSection] = useState("details");
  const editing = Boolean(form.medicine_id);

  function updateDuration(value) {
    const days = Number(value);
    setForm((current) => ({ ...current, duration_days: value, end_date: days > 0 && current.start_date ? shiftDate(current.start_date, days - 1) : "" }));
  }
  function updateStartDate(value) {
    const days = Number(form.duration_days);
    setForm((current) => ({ ...current, start_date: value, end_date: value && days > 0 ? shiftDate(value, days - 1) : "" }));
  }
  function updateEndDate(value) {
    if (!form.start_date || !value) {
      setForm((current) => ({ ...current, end_date: value }));
      return;
    }
    const days = Math.max(1, Math.round((new Date(`${value}T12:00:00`) - new Date(`${form.start_date}T12:00:00`)) / 86400000) + 1);
    setForm((current) => ({ ...current, end_date: value, duration_days: String(days) }));
  }
  function updateFrequency(value) {
    const defaultSlots = defaultSlotsByFrequency[value];
    const slots = defaultSlots ? defaultSlots.map((s) => ({ ...s })) : form.timing_slots;
    setForm({ ...form, frequency: value, timing_slots: slots });
  }
  function updateTiming(index, field, value) {
    setForm((current) => ({ ...current, timing_slots: current.timing_slots.map((slot, slotIndex) => slotIndex === index ? { ...slot, [field]: value } : slot) }));
  }
  function addTimeSlot() {
    if (form.timing_slots.length >= 8) return;
    setForm((current) => ({ ...current, frequency: current.frequency || "custom", timing_slots: [...current.timing_slots, { period: "", time: "" }] }));
  }
  function removeTimeSlot(index) {
    setForm((current) => ({ ...current, frequency: "custom", timing_slots: current.timing_slots.filter((_, slotIndex) => slotIndex !== index) }));
  }
  async function changeNotificationPreference(value) {
    if (value === "browser" && !("Notification" in window)) {
      setError("This browser does not support desktop notifications.");
      return;
    }
    if (value === "browser" && "Notification" in window && Notification.permission === "default") {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setError("Browser notifications were not enabled. In-app reminders will remain available.");
        setForm((current) => ({ ...current, notification_preference: "in_app" }));
        return;
      }
    }
    setForm((current) => ({ ...current, notification_preference: value }));
  }
  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!form.name.trim() || !form.medicine_type) {
      setSection("details");
      setError("Enter the medicine name and type from your prescription.");
      return;
    }
    if (!form.dosage_amount.trim() || !form.dosage_unit.trim() || Number(form.units_per_dose) <= 0 || !form.frequency || !form.duration_days || !form.start_date || !form.end_date) {
      setSection("schedule");
      setError("Enter the prescribed dose amount and unit, frequency, start date, and duration.");
      return;
    }
    if (form.timing_slots.length < 1) { setError("Add at least one patient-confirmed dose time."); return; }
    if (form.timing_slots.some((slot) => !slot.period || !slot.time)) { setSection("schedule"); setError("Choose a time of day and exact time for every scheduled dose."); return; }
    if (new Set(form.timing_slots.map((slot) => slot.time)).size !== form.timing_slots.length) { setError("Each scheduled dose needs a different time."); return; }
    if (!form.initial_quantity || form.current_stock === "" || form.low_stock_threshold === "" || !form.quantity_unit.trim()) {
      setSection("stock");
      setError("Enter the package quantity, current stock, quantity unit, and low-stock threshold.");
      return;
    }
    setBusy(true);
    let saved;
    try {
      const payload = toPayload(form);
      const response = editing
        ? await api.put(`/medicines/${form.medicine_id}`, payload)
        : await api.post("/medicines", payload);
      saved = response.data;
      if (image || prescription) {
        const body = new FormData();
        if (image) body.append("image", image);
        if (prescription) body.append("prescription", prescription);
        try {
          const uploaded = await api.post(`/medicines/${saved.medicine_id}/assets`, body, { headers: { "Content-Type": "multipart/form-data" } });
          saved = uploaded.data;
        } catch (uploadError) {
          setForm((current) => ({ ...current, medicine_id: saved.medicine_id }));
          setError(`Medicine saved, but an attachment could not be uploaded: ${getErrorMessage(uploadError)}`);
          onSaved(saved);
          setBusy(false);
          return;
        }
      }
      onSaved(saved);
      onClose();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "We couldn’t save this medicine."));
    } finally {
      setBusy(false);
    }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="medicine-modal" role="dialog" aria-modal="true" aria-labelledby="medicine-form-title">
      <header className="modal-header"><div><span className="eyebrow">MEDICATION DETAILS</span><h2 id="medicine-form-title">{editing ? "Update medicine" : "Add a medicine"}</h2><p>Enter the instructions exactly as confirmed from your prescription.</p></div><IconButton label="Close form" onClick={onClose}><X size={18} /></IconButton></header>
      <div className="form-tabs" role="tablist" aria-label="Medicine form sections">
        {[["details", "Medicine info"], ["schedule", "Dosage & schedule"], ["stock", "Stock & reminders"]].map(([key, label]) => <button key={key} type="button" className={`form-tab ${section === key ? "selected" : ""}`} onClick={() => setSection(key)}>{label}</button>)}
      </div>
      <form className="medicine-form" onSubmit={submit}>
        <div className="modal-form-scroll">
          {section === "details" && <div className="form-section-grid">
            <div className="form-section-intro"><span className="form-section-icon blue-tint"><Pill size={19} /></span><div><h3>Medicine information</h3><p>Use the name and strength shown on your package or prescription.</p></div></div>
            <Field label="Medicine name" required maxLength={160} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Name printed on the package or prescription" />
            <div className="form-field-grid"><Field label="Brand name (optional)" maxLength={120} value={form.brand_name || ""} onChange={(event) => setForm({ ...form, brand_name: event.target.value })} /><Field label="Generic name (optional)" maxLength={160} value={form.generic_name || ""} onChange={(event) => setForm({ ...form, generic_name: event.target.value })} /></div>
            <div className="form-field-grid"><label className="field"><span>Medicine type</span><select required value={form.medicine_type} onChange={(event) => setForm({ ...form, medicine_type: event.target.value })}><option value="">Select type</option>{typeOptions.map((option) => <option key={option}>{option}</option>)}</select></label><Field label="Strength" value={form.strength} onChange={(event) => setForm({ ...form, strength: event.target.value })} placeholder="e.g. 500 mg" /></div>
            <label className="field"><span>Category</span><select value={form.category || "Prescription"} onChange={(event) => setForm({ ...form, category: event.target.value })}>{["Prescription", "Over the counter", "Supplement", "Other"].map((option) => <option key={option}>{option}</option>)}</select></label>
            <div className="form-field-grid"><Field label="Prescriber name (optional)" maxLength={120} value={form.prescriber_name || ""} onChange={(event) => setForm({ ...form, prescriber_name: event.target.value })} /><Field label="Prescriber contact (optional)" maxLength={240} value={form.prescriber_contact || ""} onChange={(event) => setForm({ ...form, prescriber_contact: event.target.value })} /></div>
            <div className="upload-grid"><FilePicker label="Medicine image" accept="image/png,image/jpeg,image/webp" icon={<ImagePlus size={19} />} file={image} existing={editing && initialMedicine.image_available} onChange={setImage} /><FilePicker label="Prescription attachment" accept="application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp,.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp" icon={<FileText size={19} />} file={prescription} existing={editing && initialMedicine.prescription_available} onChange={setPrescription} /></div>
            <div className="prescription-note"><ShieldCheck size={16} /><span>Your prescription details remain private to your patient account. PillSync does not suggest or calculate a dose.</span></div>
          </div>}
          {section === "schedule" && <div className="form-section-grid">
            <div className="form-section-intro"><span className="form-section-icon teal-tint"><Clock3 size={19} /></span><div><h3>Dosage plan</h3><p>Enter the dose, frequency, and duration exactly as prescribed.</p></div></div>
            <div className="form-field-grid"><Field label="Dose amount" required value={form.dosage_amount} onChange={(event) => setForm({ ...form, dosage_amount: event.target.value })} placeholder="e.g. 1" /><Field label="Dosage unit" required value={form.dosage_unit || ""} onChange={(event) => setForm({ ...form, dosage_unit: event.target.value })} placeholder="e.g. tablet, ml" /></div>
            <Field label="Quantity used from stock per dose" type="number" min="0.01" step="0.01" required value={form.units_per_dose} onChange={(event) => setForm({ ...form, units_per_dose: event.target.value })} />
            <div className="form-field-grid"><label className="field"><span>Prescribed frequency</span><select required value={form.frequency} onChange={(event) => updateFrequency(event.target.value)}><option value="">Select from your prescription</option>{Object.entries(frequencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><Field label="Treatment duration (days)" type="number" min="1" max="3650" required value={form.duration_days} onChange={(event) => updateDuration(event.target.value)} /></div>
            <div className="form-subsection-heading"><span className="form-section-icon blue-tint"><CalendarDays size={18} /></span><div><h4>Schedule</h4><p>Choose exact dose times and treatment dates.</p></div></div>
            <div className="schedule-slots-header"><div><strong>Medication times</strong><small>These times are patient-entered, not generated by PillSync.</small></div><button className="text-action" type="button" onClick={addTimeSlot}><Plus size={14} /> Add time</button></div>
            <div className="dose-slot-list">{form.timing_slots.map((slot, index) => <div className="dose-slot-editor" key={`${index}-${slot.period}`}><span className={`period-mark period-${slot.period || "custom"}`}><Clock3 size={15} /></span><label className="field"><span>Part of day</span><select required value={slot.period} onChange={(event) => updateTiming(index, "period", event.target.value)}><option value="">Choose period</option>{periods.map((period) => <option key={period} value={period}>{periodLabels[period]}</option>)}</select></label><Field label="Exact time" type="time" required value={slot.time} onChange={(event) => updateTiming(index, "time", event.target.value)} />{form.timing_slots.length > 1 && <IconButton label="Remove time slot" type="button" onClick={() => removeTimeSlot(index)}><X size={16} /></IconButton>}</div>)}</div>
            <div className="form-field-grid date-fields"><Field label="Start date" type="date" required value={form.start_date} onChange={(event) => updateStartDate(event.target.value)} /><Field label="End date" type="date" required min={form.start_date} value={form.end_date} onChange={(event) => updateEndDate(event.target.value)} /></div>
            <div className="form-subsection-heading"><span className="form-section-icon teal-tint"><FileText size={18} /></span><div><h4>Instructions</h4><p>Add food guidance or notes from your prescription.</p></div></div>
            <label className="field"><span>Food instructions</span><select value={form.food_instruction} onChange={(event) => setForm({ ...form, food_instruction: event.target.value })}><option value="none">No specific instruction</option><option value="before">Before food</option><option value="after">After food</option><option value="with">With food</option></select></label>
            <label className="field"><span>Medication instructions</span><textarea rows="3" maxLength="2000" value={form.instructions || ""} onChange={(event) => setForm({ ...form, instructions: event.target.value })} placeholder="Other instructions written on the prescription" /></label>
            <label className="field"><span>Additional notes</span><textarea rows="3" maxLength="2000" value={form.notes || ""} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Notes from your prescription or care plan" /></label>
          </div>}
          {section === "stock" && <div className="form-section-grid">
            <div className="form-section-intro"><span className="form-section-icon purple-tint"><PackageCheck size={19} /></span><div><h3>Stock and reminders</h3><p>Track the package quantity and choose how reminders appear in this app.</p></div></div>
            <div className="form-field-grid"><Field label="Total quantity" type="number" min="0" step="0.01" required value={form.initial_quantity} onChange={(event) => setForm({ ...form, initial_quantity: event.target.value })} /><Field label="Remaining quantity" type="number" min="0" step="0.01" required value={form.current_stock} onChange={(event) => setForm({ ...form, current_stock: event.target.value })} /></div>
            <div className="form-field-grid"><Field label="Quantity unit" required value={form.quantity_unit} onChange={(event) => setForm({ ...form, quantity_unit: event.target.value })} placeholder="tablets, capsules, ml" /><Field label="Low-stock threshold" type="number" min="0" step="0.01" required value={form.low_stock_threshold} onChange={(event) => setForm({ ...form, low_stock_threshold: event.target.value })} /></div>
            <div className="reminder-toggle-row"><span className="form-section-icon blue-tint"><Bell size={18} /></span><div><strong>Medication reminders</strong><small>Enable automatic alerts for upcoming doses</small></div><label className="switch"><input type="checkbox" checked={form.reminders_enabled} onChange={(event) => setForm({ ...form, reminders_enabled: event.target.checked })} /><span /></label></div>
            <div className="form-field-grid"><label className="field"><span>Notification preference</span><select value={form.notification_preference} onChange={(event) => changeNotificationPreference(event.target.value)}><option value="in_app">In-app schedule</option><option value="browser">Browser notification</option></select></label><label className="field"><span>Snooze duration</span><select value={form.snooze_minutes} onChange={(event) => setForm({ ...form, snooze_minutes: event.target.value })}>{[5, 10, 15, 30, 60, 120].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}</select></label></div>
            {form.notification_preference === "browser" && <p className="form-note"><CircleAlert size={14} /> Browser reminders work while PillSync is open and browser notifications are allowed.</p>}
          </div>}
          <Notice>{error}</Notice>
        </div>
        <footer className="modal-footer"><span className="form-step-note">{section === "details" ? "1 of 3" : section === "schedule" ? "2 of 3" : "3 of 3"} · Prescription details are patient-confirmed</span><div>{section !== "details" && <Button variant="quiet" type="button" onClick={() => setSection(section === "stock" ? "schedule" : "details")}><ArrowLeft size={15} /> Back</Button>}{section !== "stock" ? <Button type="button" onClick={() => setSection(section === "details" ? "schedule" : "stock")}>Continue <ArrowRight size={15} /></Button> : <Button type="submit" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add medicine"}<Check size={16} /></Button>}</div></footer>
      </form>
    </section>
  </div>;
}

function PrescriptionScanModal({ onClose, onSaved }) {
  const [file, setFile] = useState(null);
  const [fields, setFields] = useState(null);
  const [extractedText, setExtractedText] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(null);
  const [scanMessage, setScanMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);
  const missing = fields ? getMissingPrescriptionFields(fields) : [];

  function updateField(name, value) {
    setFields((current) => ({ ...current, [name]: value }));
  }
  function updateFrequency(value) {
    setFields((current) => {
      const currentSlots = current.timing_slots || [];
      const count = frequencySlotCount[value] || (value === "custom" ? Math.max(currentSlots.length, 1) : 0);
      const timingSlots = Array.from({ length: count }, (_, index) => currentSlots[index] || { period: "", time: "" });
      return { ...current, frequency: value, timing_slots: timingSlots };
    });
  }
  function updateCustomSlotCount(value) {
    const count = Math.max(1, Math.min(8, Number(value) || 1));
    setFields((current) => ({
      ...current,
      timing_slots: Array.from({ length: count }, (_, index) => current.timing_slots?.[index] || { period: "", time: "" }),
    }));
  }
  function updateDoseTime(index, time) {
    setFields((current) => ({
      ...current,
      timing_slots: current.timing_slots.map((slot, slotIndex) => slotIndex === index
        ? { period: time ? periodForDoseTime(time) : "", time }
        : slot),
    }));
  }

  async function selectPrescription(event) {
    const selected = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!selected) return;
    setFile(selected);
    setFields(null);
    setExtractedText("");
    setScanMessage("");
    setError("");
    const extension = selected.name.toLowerCase().split(".").pop();
    const supportedExtensions = ["pdf", "doc", "docx", "png", "jpg", "jpeg", "webp"];
    const supportedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/png",
      "image/jpeg",
      "image/webp",
    ];
    if (!supportedExtensions.includes(extension) && !supportedTypes.includes(selected.type)) {
      setError("Choose a PDF, DOC, DOCX, PNG, JPEG, or WebP prescription file. No medicine was added.");
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError("Choose a file that is 10 MB or smaller. No medicine was added.");
      return;
    }

    setScanning(true);
    try {
      const text = await scanPrescriptionFile(selected, (status, progress) => {
        setScanProgress({ status, percentage: Number.isFinite(progress) ? Math.round(progress * 100) : null });
      });
      setExtractedText(text);
      if (!text.trim()) {
        setFields({});
        setScanMessage("No text could be read from this file. Enter the required details below.");
        return;
      }
      const extracted = parsePrescriptionFields(text);
      const expectedSlots = frequencySlotCount[extracted.frequency];
      if (expectedSlots && extracted.timing_slots?.length !== expectedSlots) {
        extracted.timing_slots = [];
      }
      setFields(extracted);
    } catch (scanFailure) {
      setError(getErrorMessage(scanFailure, "The prescription file could not be scanned. Try another supported file."));
    } finally {
      setScanning(false);
      setScanProgress(null);
    }
  }

  async function addMedicine() {
    if (!fields || missing.length || busy) return;
    setBusy(true);
    setError("");
    const startDate = todayString();
    const durationDays = Number(fields.duration_days);
    const initialQuantity = Number(fields.initial_quantity);
    const payload = {
      name: fields.name.trim(),
      medicine_type: fields.medicine_type,
      strength: fields.strength || null,
      category: "Prescription",
      dosage_amount: fields.dosage_amount,
      dosage_unit: fields.dosage_unit,
      units_per_dose: Number(fields.units_per_dose),
      frequency: fields.frequency,
      duration_days: durationDays,
      start_date: startDate,
      end_date: shiftDate(startDate, durationDays - 1),
      timing_slots: fields.timing_slots.map((slot) => ({ ...slot, time: `${slot.time}:00` })),
      initial_quantity: initialQuantity,
      current_stock: Number(fields.current_stock),
      quantity_unit: fields.quantity_unit,
      low_stock_threshold: Number(fields.low_stock_threshold),
      food_instruction: fields.food_instruction,
      reminders_enabled: true,
      notification_preference: "in_app",
      snooze_minutes: 10,
    };

    try {
      const { data: createdMedicine } = await api.post("/medicines", payload);
      const body = new FormData();
      body.append("prescription", file);
      try {
        const { data: savedMedicine } = await api.post(`/medicines/${createdMedicine.medicine_id}/assets`, body, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        onSaved(savedMedicine);
        onClose();
      } catch (uploadError) {
        onSaved(createdMedicine);
        setCreated(true);
        setError(`Medicine added, but its file could not be attached: ${getErrorMessage(uploadError)}. Close this window and attach it by editing the medicine.`);
      }
    } catch (saveError) {
      setError(getErrorMessage(saveError, "The medicine could not be added."));
    } finally {
      setBusy(false);
    }
  }

  function close() {
    if (!busy && !scanning) onClose();
  }

  const times = fields?.timing_slots?.map((slot) => `${periodLabels[slot.period] || slot.period} ${slot.time}`).join(", ");
  const needs = (field) => missing.includes(field);
  const scheduleSlotCount = fields
    ? frequencySlotCount[fields.frequency] || (fields.frequency === "custom" ? fields.timing_slots?.length || 0 : 0)
    : 0;
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section className="details-modal" role="dialog" aria-modal="true" aria-labelledby="prescription-scan-title">
      <header className="modal-header"><div><span className="eyebrow">PRESCRIPTION OCR</span><h2 id="prescription-scan-title">Scan &amp; add medicine</h2><p>Select a PDF, Word document, or prescription image. Review and edit every detected detail before saving.</p></div><IconButton label="Close scan" disabled={busy || scanning} onClick={close}><X size={18} /></IconButton></header>
      {!created && <>
        <div className="prescription-scan-panel">
          <label className="button button-secondary scan-file-control"><ScanLine size={16} /> {file ? "Choose another file" : "Choose prescription file"}<input className="sr-only" type="file" accept="application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp,.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp" disabled={scanning || busy} onChange={selectPrescription} /></label>
          {file && <p className="scan-safety-note">{file.name}</p>}
          {scanning && <div className="scan-progress" role="status"><span className="spinner" />{scanProgress?.status || "Preparing scan"}{scanProgress?.percentage !== null && scanProgress?.percentage !== undefined ? ` · ${scanProgress.percentage}%` : ""}</div>}
          {fields && missing.length > 0 && <p className="scan-safety-note">Not found or needing confirmation: {missing.join(", ")}. Review every field below before saving.</p>}
          {fields && missing.length === 0 && <p className="scan-safety-note"><ShieldCheck size={14} /> Required details are available. Review and edit them below before saving.</p>}
          <Notice kind="success">{scanMessage}</Notice>
          <Notice>{error}</Notice>
        </div>
        {fields && <div className="details-grid">
          <Detail label="Medicine" value={[fields.name, fields.strength, fields.medicine_type].filter(Boolean).join(" · ") || "Not found"} />
          <Detail label="Dose" value={fields.dosage_amount || fields.dosage_unit ? `${fields.dosage_amount || "?"} ${fields.dosage_unit || "?"}` : "Not found"} />
          <Detail label="Frequency" value={frequencyLabels[fields.frequency] || "Not found"} />
          <Detail label="Dose times" value={times || "Not found"} />
          <Detail label="Duration" value={fields.duration_days ? `${fields.duration_days} days, starting today` : "Not found"} />
          <Detail label="Food instructions" value={fields.food_instruction ? ({ before: "Before food", after: "After food", with: "With food", none: "Not specified" }[fields.food_instruction]) : "Not found"} />
          <Detail label="Current stock" value={fields.current_stock !== undefined ? `${fields.current_stock} ${fields.quantity_unit || ""}` : "Not found"} />
        </div>}
        {fields && <div className="details-notes">
          <strong>Verify the extracted details</strong>
          <p>Fields marked for confirmation were not confidently identified from the text. Do not enter a guessed dose or schedule.</p>
          <Field label="Medicine name" className={needs("medicine name") ? "ocr-field-missing" : ""} required maxLength={160} value={fields.name || ""} onChange={(event) => updateField("name", event.target.value)} />
          <div className="form-field-grid">
            <label className={`field ${needs("medicine type") ? "ocr-field-missing" : ""}`}><span>Medicine type</span><select required value={fields.medicine_type || ""} onChange={(event) => updateField("medicine_type", event.target.value)}><option value="">Select type</option>{typeOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
            <Field label="Strength (optional)" value={fields.strength || ""} onChange={(event) => updateField("strength", event.target.value)} placeholder="Not detected" />
          </div>
          <div className="form-field-grid">
            <Field label="Dose amount" className={needs("dose amount") ? "ocr-field-missing" : ""} required type="number" min="0.01" step="any" value={fields.dosage_amount || ""} onChange={(event) => updateField("dosage_amount", event.target.value)} />
            <Field label="Dose unit" className={needs("dose unit") ? "ocr-field-missing" : ""} required maxLength={40} value={fields.dosage_unit || ""} onChange={(event) => updateField("dosage_unit", event.target.value)} placeholder="e.g. tablet, capsule, ml" />
          </div>
          <Field label="Quantity used per dose" className={needs("quantity used per dose") ? "ocr-field-missing" : ""} required type="number" min="0.01" step="any" value={fields.units_per_dose || ""} onChange={(event) => updateField("units_per_dose", event.target.value)} />
          <div className="form-field-grid">
            <label className={`field ${needs("prescribed frequency") ? "ocr-field-missing" : ""}`}><span>Prescribed frequency</span><select required value={fields.frequency || ""} onChange={(event) => updateFrequency(event.target.value)}><option value="">Select frequency</option>{Object.entries(frequencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <Field label="Treatment duration (days)" className={needs("treatment duration") ? "ocr-field-missing" : ""} required type="number" min="1" max="3650" value={fields.duration_days || ""} onChange={(event) => updateField("duration_days", event.target.value)} />
          </div>
          {fields.frequency === "custom" && <Field label="Dose times per day" required type="number" min="1" max="8" value={String(fields.timing_slots?.length || 1)} onChange={(event) => updateCustomSlotCount(event.target.value)} />}
          {scheduleSlotCount > 0 && <div className={`form-field-grid ${needs("the exact dose times") ? "ocr-field-missing" : ""}`}>{Array.from({ length: scheduleSlotCount }, (_, index) => <label className="field" key={index}><span>Exact dose time {index + 1}</span><input required type="time" value={fields.timing_slots?.[index]?.time || ""} onChange={(event) => updateDoseTime(index, event.target.value)} /></label>)}</div>}
          <div className="form-field-grid">
            <Field label="Dispensed quantity" className={needs("dispensed quantity") ? "ocr-field-missing" : ""} required type="number" min="0" step="any" value={fields.initial_quantity ?? ""} onChange={(event) => updateField("initial_quantity", event.target.value)} />
            <Field label="Quantity currently on hand" className={needs("current stock") ? "ocr-field-missing" : ""} required type="number" min="0" step="any" value={fields.current_stock ?? ""} onChange={(event) => updateField("current_stock", event.target.value)} />
          </div>
          <div className="form-field-grid">
            <Field label="Quantity unit" className={needs("quantity unit") ? "ocr-field-missing" : ""} required maxLength={32} value={fields.quantity_unit || ""} onChange={(event) => updateField("quantity_unit", event.target.value)} placeholder="e.g. tablets, capsules, ml" />
            <Field label="Low-stock threshold" className={needs("low-stock threshold") ? "ocr-field-missing" : ""} required type="number" min="0" step="any" value={fields.low_stock_threshold ?? ""} onChange={(event) => updateField("low_stock_threshold", event.target.value)} />
          </div>
          <label className={`field ${needs("food instructions") ? "ocr-field-missing" : ""}`}><span>Food instructions</span><select required value={fields.food_instruction || ""} onChange={(event) => updateField("food_instruction", event.target.value)}><option value="">Select / confirm instruction</option><option value="before">Before food</option><option value="after">After food</option><option value="with">With food</option><option value="none">Not specified on prescription</option></select></label>
        </div>}
        {extractedText && <details className="ocr-text-details"><summary>View extracted prescription text</summary><pre>{extractedText}</pre></details>}
        <p className="scan-safety-note"><ShieldCheck size={14} /> OCR can make mistakes. Check the summary. PillSync will not invent a dose or schedule; it asks only for required details that were not recognized.</p>
        {fields && <p className="scan-safety-note">The schedule starts today. Current stock and refill threshold must be confirmed by you before adding.</p>}
        <footer className="details-actions">
          <Button variant="secondary" disabled={busy || scanning} onClick={close}>Cancel</Button>
          {fields && missing.length === 0 && <Button disabled={busy || scanning} onClick={addMedicine}>{busy ? "Adding…" : "Confirm & add"}</Button>}
        </footer>
      </>}
      {created && <><Notice>{error}</Notice><footer className="details-actions"><Button onClick={close}>Close</Button></footer></>}
    </section>
  </div>;
}

function FilePicker({ label, accept, icon, file, existing, onChange }) {
  return <label className="file-picker"><input type="file" accept={accept} onChange={(event) => { const selectedFile = event.target.files?.[0]; event.target.value = ""; if (selectedFile) onChange(selectedFile); }} /><span className="file-picker-icon">{icon}</span><span className="file-picker-copy"><strong>{file?.name || label}</strong><small>{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB · ready to upload` : existing ? "Attached · choose to replace" : "Optional · click to browse"}</small></span><span className="file-picker-action">{file ? <CheckCircle2 size={17} /> : <Plus size={16} />}</span></label>;
}

function MedicineCard({ medicine, todaySlots, onEdit, onDelete, onDetails, onDose, busyDose }) {
  const medicineSlots = todaySlots.filter((item) => item.medicine_id === medicine.medicine_id).sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for));
  const nextDose = medicineSlots.find((item) => item.status === "upcoming") || medicineSlots.find((item) => item.status === "snoozed") || medicineSlots.find((item) => item.status === "missed");
  const low = medicine.current_stock <= medicine.low_stock_threshold;
  return <article className="medicine-card">
    <button className="medicine-card-main" type="button" onClick={() => onDetails(medicine)} aria-label={`View ${medicine.name} details`}>
      <div className="medicine-card-top"><MedicineImage medicine={medicine} /><span className={`medicine-status ${medicine.status === "completed" ? "completed" : "active"}`}><span />{medicine.status}</span></div>
      <div className="medicine-info"><div className="medicine-category">{medicine.category || medicine.medicine_type}</div><h3>{medicine.name}</h3><p>{formatMedicineDose(medicine)} <span>·</span> {medicine.medicine_type}</p></div>
      <div className="medicine-card-divider" />
      <div className="medicine-card-meta"><div><Clock3 size={14} /><span>{frequencyLabels[medicine.frequency] || medicine.frequency}</span></div><div className={low ? "stock-low" : ""}><PackageCheck size={14} /><span>{medicine.current_stock} {medicine.quantity_unit} left</span></div></div>
      <div className="medicine-next-dose"><span>{nextDose ? "NEXT DOSE" : "SCHEDULE"}</span><strong>{nextDose ? `${formatTime(nextDose.scheduled_for)} · ${periodLabels[nextDose.period]}` : medicine.status === "completed" ? "Course complete" : "No more doses today"}</strong></div>
    </button>
    <div className="medicine-card-actions"><Button variant="secondary" onClick={() => onDetails(medicine)}>Details</Button><IconButton label={`Edit ${medicine.name}`} onClick={() => onEdit(medicine)}><Activity size={16} /></IconButton><IconButton label={`Delete ${medicine.name}`} onClick={() => onDelete(medicine)}><Trash2 size={16} /></IconButton><Button disabled={!nextDose || Boolean(busyDose)} onClick={() => nextDose && onDose(nextDose, "taken")}>{busyDose ? "Saving…" : "Mark taken"}</Button></div>
  </article>;
}

function MedicineTableRow({ medicine, todaySlots, onEdit, onDelete, onDetails, onDose, busyDose }) {
  const medicineSlots = todaySlots.filter((item) => item.medicine_id === medicine.medicine_id).sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for));
  const nextDose = medicineSlots.find((item) => item.status === "upcoming") || medicineSlots.find((item) => item.status === "snoozed") || medicineSlots.find((item) => item.status === "missed");
  const times = medicine.timing_slots?.map((slot) => `${periodLabels[slot.period] || slot.period} ${slot.time.slice(0, 5)}`).join(", ");
  const low = medicine.current_stock <= medicine.low_stock_threshold;

  return <tr>
    <td><div className="medicine-table-name"><MedicineImage medicine={medicine} /><div><strong>{medicine.name}</strong><span>{medicine.category || medicine.medicine_type}</span></div></div></td>
    <td><strong>{formatMedicineDose(medicine) || "Dose not recorded"}</strong><span className="medicine-table-subtext">{medicine.medicine_type}{medicine.strength ? ` · ${medicine.strength}` : ""}</span></td>
    <td><strong>{frequencyLabels[medicine.frequency] || medicine.frequency}</strong><span className="medicine-table-subtext">{times || "No times set"}</span></td>
    <td><strong>{formatDate(medicine.start_date, { month: "short", day: "numeric", year: "numeric" })} – {formatDate(medicine.end_date, { month: "short", day: "numeric", year: "numeric" })}</strong><span className={`medicine-table-subtext ${low ? "stock-low" : ""}`}>{medicine.current_stock} {medicine.quantity_unit} left</span></td>
    <td><span className={`medicine-status ${medicine.status === "completed" ? "completed" : "active"}`}><span />{medicine.status}</span></td>
    <td><div className="medicine-table-actions"><Button variant="secondary" onClick={() => onDetails(medicine)}>Details</Button><Button variant="quiet" onClick={() => onEdit(medicine)}>Edit</Button><IconButton label={`Delete ${medicine.name}`} onClick={() => onDelete(medicine)}><Trash2 size={16} /></IconButton><Button disabled={!nextDose || Boolean(busyDose)} onClick={() => nextDose && onDose(nextDose, "taken")}>{busyDose ? "Saving…" : "Mark taken"}</Button></div></td>
  </tr>;
}

function MedicineDetails({ medicine, todaySlots = [], onClose, onEdit, onDelete }) {
  const [details, setDetails] = useState(medicine);
  const [prescriptionUrl, setPrescriptionUrl] = useState("");
  const [detailError, setDetailError] = useState("");
  useEffect(() => {
    let active = true;
    setDetails(medicine);
    setDetailError("");
    api.get(`/medicines/${medicine.medicine_id}`)
      .then(({ data }) => { if (active) setDetails(data); })
      .catch((error) => { if (active) setDetailError(getErrorMessage(error, "Could not load complete medicine details.")); });
    return () => { active = false; };
  }, [medicine]);
  useEffect(() => {
    let objectUrl;
    if (!details.prescription_available) return undefined;
    api.get(`/medicines/${details.medicine_id}/assets/prescription`, { responseType: "blob" })
      .then(({ data }) => { objectUrl = URL.createObjectURL(data); setPrescriptionUrl(objectUrl); })
      .catch((error) => setDetailError(getErrorMessage(error, "Could not load the attached prescription.")));
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [details.medicine_id, details.prescription_available]);

  const todayDoses = todaySlots.filter((slot) => slot.medicine_id === details.medicine_id);
  const nextDose = todayDoses.find((slot) => slot.status === "upcoming" || slot.status === "snoozed");
  const timing = details.timing_slots?.map((slot) => `${periodLabels[slot.period] || slot.period} ${slot.time.slice(0, 5)}`).join(" · ");
  const foodInstruction = { before: "Before food", after: "After food", with: "With food", none: "No specific instruction" }[details.food_instruction] || details.food_instruction;
  const stockStatus = details.current_stock <= details.low_stock_threshold ? "Low — refill needed" : "In stock";
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="details-modal" role="dialog" aria-modal="true" aria-labelledby="medicine-details-title">
      <header className="modal-header"><div><span className="eyebrow">MEDICINE DETAILS</span><h2 id="medicine-details-title">{details.name}</h2></div><IconButton label="Close details" onClick={onClose}><X size={18} /></IconButton></header>
      <div className="details-hero"><MedicineImage medicine={details} large /><div><span className={`medicine-status ${details.status === "completed" ? "completed" : "active"}`}><span />{details.status}</span><h3>{formatMedicineDose(details)}</h3><p>{details.medicine_type}{details.frequency ? ` · ${frequencyLabels[details.frequency] || details.frequency}` : ""}</p></div></div>
      <Notice>{detailError}</Notice>
      <div className="details-grid">
        <Detail label="Brand name" value={details.brand_name} />
        <Detail label="Generic name" value={details.generic_name} />
        <Detail label="Strength" value={details.strength} />
        <Detail label="Medicine type" value={details.medicine_type} />
        <Detail label="Frequency" value={frequencyLabels[details.frequency] || details.frequency} />
        <Detail label="Scheduled times" value={timing} />
        <Detail label="Start date" value={formatDate(details.start_date, { month: "short", day: "numeric", year: "numeric" })} />
        <Detail label="End date" value={formatDate(details.end_date, { month: "short", day: "numeric", year: "numeric" })} />
        <Detail label="Food instructions" value={foodInstruction} />
        <Detail label="Remaining quantity" value={`${details.current_stock} ${details.quantity_unit}`} />
        <Detail label="Stock status" value={stockStatus} />
        <Detail label="Next dose today" value={nextDose ? `${formatTime(nextDose.snoozed_until || nextDose.scheduled_for)} · ${details.name}` : "No upcoming dose today"} />
        <Detail label="Prescriber" value={details.prescriber_name} />
        <Detail label="Prescriber contact" value={details.prescriber_contact} />
      </div>
      {details.instructions && <div className="details-notes"><strong>Medication instructions</strong><p>{details.instructions}</p></div>}
      {details.notes && <div className="details-notes"><strong>Additional notes</strong><p>{details.notes}</p></div>}
      <section className="details-history"><h3>Recent medication history</h3>{details.history?.length ? <div className="history-list">{details.history.map((record) => <article className="history-row" key={record.dose_id}><span className={`dose-indicator ${record.status}`} /><div className="history-row-main"><strong>{details.name}</strong><small>{formatDate(record.scheduled_for.slice(0, 10), { month: "short", day: "numeric", year: "numeric" })} at {formatTime(record.scheduled_for)}{record.taken_at ? ` · Confirmed ${formatTime(record.taken_at)}` : ""}</small></div><span className={`timeline-status ${record.status}`}>{record.status}</span></article>)}</div> : <p>No dose history has been recorded for this medicine.</p>}</section>
      {details.prescription_available && <a className="prescription-link" href={prescriptionUrl || undefined} target="_blank" rel="noreferrer"><FileText size={16} /> {prescriptionUrl ? "View attached prescription" : "Loading prescription…"}<ArrowRight size={15} /></a>}
      <footer className="details-actions"><Button variant="secondary" onClick={() => onEdit(details)}><Activity size={15} /> Edit medicine</Button><Button variant="quiet" onClick={() => onDelete(details)}><Trash2 size={15} /> Delete</Button></footer>
    </section>
  </div>;
}

function Detail({ label, value }) {
  return <div className="detail-item"><span>{label}</span><strong>{value || "—"}</strong></div>;
}

export function MedicationDashboard() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [dashboard, setDashboard] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [modalMedicine, setModalMedicine] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showScanModal, setShowScanModal] = useState(() => searchParams.has("upload"));
  const [busyDose, setBusyDose] = useState("");

  async function load() {
    try {
      const [summary, list, day] = await Promise.all([api.get("/medicines/dashboard"), api.get("/medicines"), api.get(`/medicines/schedule?date=${todayString()}`)]);
      setDashboard(summary.data);
      setMedicines(list.data.items);
      setSchedule(day.data.items);
      setError("");
    } catch (loadError) { setError(getErrorMessage(loadError)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (searchParams.has("upload")) {
      setModalMedicine(null);
      setShowForm(false);
      setShowScanModal(true);
    } else if (searchParams.has("add")) {
      setModalMedicine(null);
      setShowScanModal(false);
      setShowForm(true);
    }
  }, [searchParams]);
  async function saveDose(slot, status) {
    setBusyDose(slot.medicine_id);
    try {
      await api.post(`/medicines/${slot.medicine_id}/doses`, { scheduled_for: slot.scheduled_for, status });
      await load();
    } catch (doseError) { setError(getErrorMessage(doseError)); }
    finally { setBusyDose(""); }
  }
  async function deleteMedicine(medicine) {
    if (!window.confirm(`Remove ${medicine.name} from your active medicine list? Dose history will be retained.`)) return;
    try { await api.delete(`/medicines/${medicine.medicine_id}`); setModalMedicine(null); await load(); }
    catch (deleteError) { setError(getErrorMessage(deleteError)); }
  }
  const visibleMedicines = medicines.filter((medicine) => {
    const matchesText = `${medicine.name} ${medicine.category || ""}`.toLowerCase().includes(query.toLowerCase());
    return matchesText && (filter === "all" || medicine.status === filter);
  });
  if (loading) return <LoadingState />;

  const activeMedicines = medicines.filter((medicine) => medicine.status === "active");
  const stockMedicines = activeMedicines.slice().sort((first, second) => first.current_stock - second.current_stock).slice(0, 4);
  const adherence = dashboard?.today?.scheduled ? Math.round((dashboard.today.taken / dashboard.today.scheduled) * 100) : 0;
  return <div className="medication-page patient-dashboard">
    <PageTitle eyebrow="PATIENT DASHBOARD" title={`Welcome back, ${user?.full_name?.split(" ")[0] || "there"}`} description="Manage your medicines, schedules and track your health progress." action={<Button onClick={() => { setModalMedicine(null); setShowForm(true); }}><Plus size={16} /> Add medicine</Button>} />
    <Notice>{error}</Notice>
    <section className="metric-grid patient-metric-grid"><MetricCard icon={<Pill size={18} />} label="Total medicines" value={dashboard?.active_medicines ?? 0} note="Active treatment plans" tone="blue" /><MetricCard icon={<CalendarDays size={18} />} label="Today’s doses" value={dashboard?.today?.scheduled ?? 0} note="Scheduled for today" tone="teal" /><MetricCard icon={<CheckCircle2 size={18} />} label="Doses taken" value={dashboard?.today?.taken ?? 0} note="Completed today" tone="green" /><MetricCard icon={<CircleAlert size={18} />} label="Doses missed" value={dashboard?.today?.missed ?? 0} note="Needs your review" tone="red" /></section>
    <section className="patient-overview-grid">
      <Card className="dashboard-panel patient-today-panel"><div className="section-card-heading"><div><span className="card-kicker">TODAY’S PLAN</span><h2>Medication schedule</h2></div><Link className="subtle-link" to="/patient/schedule">Full schedule <ArrowRight size={14} /></Link></div>{schedule.length ? <div className="upcoming-list">{schedule.slice(0, 6).map((slot) => <ScheduleMini key={`${slot.medicine_id}-${slot.scheduled_for}`} slot={slot} onTake={() => saveDose(slot, "taken")} busy={busyDose === slot.medicine_id} />)}</div> : <EmptyState title="Nothing scheduled today">Medicines with a patient-confirmed schedule will appear here.</EmptyState>}</Card>
      <Card className="dashboard-panel adherence-summary-panel"><div><span className="card-kicker">MEDICATION ADHERENCE</span><h2>Today’s progress</h2></div><div className="adherence-summary-content"><ProgressRing value={adherence} /><div className="adherence-numbers"><div><strong>{dashboard?.today?.scheduled ?? 0}</strong><span>Total doses</span></div><div><strong className="text-green">{dashboard?.today?.taken ?? 0}</strong><span>Doses taken</span></div><div><strong className="text-red">{dashboard?.today?.missed ?? 0}</strong><span>Doses missed</span></div></div></div><Link to="/patient/reports" className="subtle-link">View adherence reports <ArrowRight size={14} /></Link></Card>
    </section>
    <section className="dashboard-lower-grid">
      <Card className="dashboard-panel weekly-panel"><div className="section-card-heading"><div><span className="card-kicker">YOUR CONSISTENCY</span><h2>Weekly medication activity</h2></div><span className="chart-legend"><i /> Taken doses</span></div><div className="chart-area">{dashboard?.weekly_adherence?.some((day) => day.scheduled > 0) ? <Suspense fallback={<div className="chart-loading">Preparing chart…</div>}><AdherenceChart data={dashboard.weekly_adherence} /></Suspense> : <EmptyState title="Your week starts here">Your weekly schedule activity will appear here once you add a medicine.</EmptyState>}</div></Card>
      <Card className="dashboard-panel stock-panel"><div className="section-card-heading"><div><span className="card-kicker">STOCK & REFILLS</span><h2>Medicine stock</h2></div><Link className="subtle-link" to="/patient/medicines">All medicines <ArrowRight size={14} /></Link></div>{stockMedicines.length ? <div className="stock-list">{stockMedicines.map((medicine) => <div className="stock-row" key={medicine.medicine_id}><span className="stock-icon"><Pill size={17} /></span><span className="stock-copy"><strong>{medicine.name}</strong><small>{formatMedicineDose(medicine)} · {medicine.current_stock} {medicine.quantity_unit} left</small></span><span className={`stock-badge ${medicine.current_stock <= medicine.low_stock_threshold ? "low" : "healthy"}`}>{medicine.current_stock <= medicine.low_stock_threshold ? "Low stock" : "In stock"}</span></div>)}</div> : <EmptyState title="No active medicines">Add a medicine to keep track of your available stock.</EmptyState>}</Card>
    </section>
    <section className="quick-actions-section"><div className="quick-actions-title"><span className="card-kicker">QUICK ACTIONS</span><h2>What would you like to do?</h2></div><div className="quick-actions-grid"><Link className="quick-action-card" to="/patient/medicines?add=1"><span className="quick-action-icon blue-soft"><Plus size={19} /></span><span><strong>Add medicine</strong><small>Enter prescription details</small></span><ArrowRight size={15} /></Link><Link className="quick-action-card" to="/patient/medicines?upload=1"><span className="quick-action-icon purple-soft"><ScanLine size={19} /></span><span><strong>Scan &amp; add</strong><small>Scan a prescription file with OCR</small></span><ArrowRight size={15} /></Link><Link className="quick-action-card" to="/patient/reports"><span className="quick-action-icon teal-soft"><BarChart3 size={19} /></span><span><strong>View reports</strong><small>Review your weekly activity</small></span><ArrowRight size={15} /></Link><Link className="quick-action-card" to="/patient/schedule?view=history"><span className="quick-action-icon orange-soft"><History size={19} /></span><span><strong>Medication history</strong><small>Review recorded doses</small></span><ArrowRight size={15} /></Link></div></section>
    <section className="medicine-library-section"><div className="library-heading"><div><span className="card-kicker">YOUR MEDICINE CABINET</span><h2>Medicines</h2><p>Personal schedules and stock at a glance.</p></div><div className="library-tools"><label className="medicine-search"><Search size={15} /><input placeholder="Find a medicine" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="medicine-filter"><ListFilter size={15} /><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All medicines</option><option value="active">Active</option><option value="completed">Completed</option></select></label><Button onClick={() => { setModalMedicine(null); setShowForm(true); }}><Plus size={16} /> Add medicine</Button></div></div>
      {visibleMedicines.length ? <div className="medicine-grid">{visibleMedicines.map((medicine) => <MedicineCard key={medicine.medicine_id} medicine={medicine} todaySlots={schedule} onEdit={(item) => { setModalMedicine(item); setShowForm(true); }} onDetails={setModalMedicine} onDelete={deleteMedicine} onDose={saveDose} busyDose={busyDose === medicine.medicine_id} />)}</div> : medicines.length ? <EmptyState title="No medicines match">Try another search or filter.</EmptyState> : <div className="medicine-empty"><div className="empty-cabinet-art"><Pill size={31} /><span /><span /></div><h3>Your medicine list is ready when you are</h3><p>Add the medicines from your own prescription. PillSync will organize the times and stock you enter.</p><Button onClick={() => { setModalMedicine(null); setShowForm(true); }}><Plus size={16} /> Add your first medicine</Button></div>}
    </section>
    <div className="medication-disclaimer"><ShieldCheck size={15} /><span>PillSync organizes the medication details you enter. Always follow your clinician’s prescription and contact them with questions.</span></div>
    {showForm && <MedicineFormModal key={modalMedicine?.medicine_id || "new"} initialMedicine={modalMedicine} onClose={() => setShowForm(false)} onSaved={() => load()} />}
    {showScanModal && <PrescriptionScanModal onClose={() => setShowScanModal(false)} onSaved={() => load()} />}
    {modalMedicine && !showForm && <MedicineDetails medicine={modalMedicine} todaySlots={schedule} onClose={() => setModalMedicine(null)} onEdit={(item) => { setModalMedicine(item); setShowForm(true); }} onDelete={deleteMedicine} />}
  </div>;
}

function MetricCard({ icon, label, value, note, tone }) {
  return <Card className="metric-card"><span className={`metric-icon ${tone}`}>{icon}</span><span className="metric-label">{label}</span><strong className="metric-value">{value}</strong><span className="metric-note">{note}</span></Card>;
}

function ScheduleMini({ slot, onTake, busy }) {
  return <div className="upcoming-item"><span className={`timeline-dot status-dot-${slot.status}`} /><div className="upcoming-time">{formatTime(slot.scheduled_for)}<small>{periodLabels[slot.period]}</small></div><div className="upcoming-name"><strong>{slot.name}</strong><small>{formatMedicineDose(slot)}</small></div>{slot.status === "upcoming" ? <IconButton label={`Mark ${slot.name} taken`} disabled={busy} onClick={onTake}><Check size={15} /></IconButton> : <span className={`dose-status-text ${slot.status}`}>{slot.status === "taken" ? "Taken" : slot.status === "missed" ? "Missed" : "Snoozed"}</span>}</div>;
}

export function MedicinesPage() {
  const [searchParams] = useSearchParams();
  const [medicines, setMedicines] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(() => searchParams.has("add"));
  const [showScanModal, setShowScanModal] = useState(() => searchParams.has("upload"));
  const [selectedMedicine, setSelectedMedicine] = useState(null);
  const [busyDose, setBusyDose] = useState("");

  async function load() {
    try {
      const [list, day] = await Promise.all([
        api.get("/medicines"),
        api.get(`/medicines/schedule?date=${todayString()}`),
      ]);
      setMedicines(list.data.items);
      setSchedule(day.data.items);
      setError("");
    } catch (loadError) { setError(getErrorMessage(loadError)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (searchParams.has("upload")) {
      setSelectedMedicine(null);
      setShowForm(false);
      setShowScanModal(true);
    } else if (searchParams.has("add")) {
      setSelectedMedicine(null);
      setShowScanModal(false);
      setShowForm(true);
    }
  }, [searchParams]);

  async function removeMedicine(medicine) {
    if (!window.confirm(`Remove ${medicine.name} from your active medicine list? Dose history will be retained.`)) return;
    try {
      await api.delete(`/medicines/${medicine.medicine_id}`);
      setSelectedMedicine(null);
      await load();
    } catch (deleteError) { setError(getErrorMessage(deleteError)); }
  }
  async function recordDose(slot, status) {
    setBusyDose(slot.medicine_id);
    try {
      await api.post(`/medicines/${slot.medicine_id}/doses`, { scheduled_for: slot.scheduled_for, status });
      await load();
    } catch (doseError) { setError(getErrorMessage(doseError)); }
    finally { setBusyDose(""); }
  }
  const visible = medicines.filter((medicine) => {
    const matchesText = `${medicine.name} ${medicine.category || ""}`.toLowerCase().includes(query.toLowerCase());
    return matchesText && (filter === "all" || medicine.status === filter);
  });
  if (loading) return <LoadingState />;
  return <div className="medication-page medicine-library-page">  <PageTitle eyebrow="PATIENT SPACE" title="My medicines" description="Your patient-entered medication details, schedules, and stock." action={<div className="medicine-page-actions"><Button variant="secondary" onClick={() => { setSelectedMedicine(null); setShowForm(false); setShowScanModal(true); }}><ScanLine size={16} /> Scan &amp; add</Button><Button onClick={() => { setSelectedMedicine(null); setShowScanModal(false); setShowForm(true); }}><Plus size={16} /> Add medicine</Button></div>} />
    <Notice>{error}</Notice><section className="medicine-library-section"><div className="library-heading"><div><span className="card-kicker">MEDICINE CABINET</span><h2>{medicines.length} {medicines.length === 1 ? "medicine" : "medicines"}</h2><p>Changes here are saved to your patient account.</p></div><div className="library-tools"><label className="medicine-search"><Search size={15} /><input placeholder="Find a medicine" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="medicine-filter"><ListFilter size={15} /><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All medicines</option><option value="active">Active</option><option value="completed">Completed</option></select></label></div></div>
      {visible.length ? <div className="medicine-table-wrap"><table className="medicine-table"><thead><tr><th>Medicine</th><th>Dose</th><th>Schedule</th><th>Treatment &amp; stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visible.map((medicine) => <MedicineTableRow key={medicine.medicine_id} medicine={medicine} todaySlots={schedule} onEdit={(item) => { setSelectedMedicine(item); setShowScanModal(false); setShowForm(true); }} onDetails={setSelectedMedicine} onDelete={removeMedicine} onDose={recordDose} busyDose={busyDose === medicine.medicine_id} />)}</tbody></table></div> : medicines.length ? <EmptyState title="No medicines match">Try another search or filter.</EmptyState> : <div className="medicine-empty"><div className="empty-cabinet-art"><Pill size={31} /><span /><span /></div><h3>Your medicine list is ready when you are</h3><p>Add medicines from your prescription to see their names, schedules, dosage, and stock here.</p><Button onClick={() => { setSelectedMedicine(null); setShowForm(true); }}><Plus size={16} /> Add your first medicine</Button></div>}
    </section><div className="medication-disclaimer"><ShieldCheck size={15} /><span>Enter medicine instructions exactly as confirmed from your prescription. PillSync does not recommend doses.</span></div>
    {showForm && <MedicineFormModal key={selectedMedicine?.medicine_id || "new"} initialMedicine={selectedMedicine} onClose={() => setShowForm(false)} onSaved={(saved) => { if (selectedMedicine) setSelectedMedicine(saved); return load(); }} />}
    {showScanModal && <PrescriptionScanModal onClose={() => setShowScanModal(false)} onSaved={() => load()} />}
    {selectedMedicine && !showForm && <MedicineDetails medicine={selectedMedicine} todaySlots={schedule} onClose={() => setSelectedMedicine(null)} onEdit={(item) => { setSelectedMedicine(item); setShowForm(true); }} onDelete={removeMedicine} />}
  </div>;
}

export function SchedulePage() {
  const [searchParams] = useSearchParams();
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [view, setView] = useState(searchParams.get("view") === "history" ? "history" : "schedule");
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");

  async function load() {
    try {
      const { data } = await api.get(`/medicines/schedule?date=${selectedDate}`);
      setItems(data.items);
      setError("");
    } catch (loadError) { setError(getErrorMessage(loadError)); }
  }
  async function loadHistory() {
    try { const { data } = await api.get("/medicines/history"); setHistory(data.items); }
    catch (loadError) { setError(getErrorMessage(loadError)); }
  }
  useEffect(() => { load(); }, [selectedDate]);
  useEffect(() => { if (view === "history") loadHistory(); }, [view]);
  async function updateDose(item, status) {
    const key = `${item.medicine_id}-${item.scheduled_for}`;
    setBusyKey(key); setError("");
    try {
      await api.post(`/medicines/${item.medicine_id}/doses`, { scheduled_for: item.scheduled_for, status });
      await load();
      if (view === "history") await loadHistory();
    } catch (doseError) { setError(getErrorMessage(doseError)); }
    finally { setBusyKey(""); }
  }
  async function exportCalendar() {
    setError("");
    try {
      const { data } = await api.get("/medicines");
      const calendar = buildMedicineCalendar(data.items, todayString());
      if (!calendar) {
        setError("There are no active medicines with reminders enabled to export.");
        return;
      }
      const file = new Blob([calendar], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = "pillsync-medication-reminders.ics";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (exportError) {
      setError(getErrorMessage(exportError, "Could not export medication reminders."));
    }
  }
  const grouped = items.reduce((result, item) => { (result[item.period] ||= []).push(item); return result; }, {});

  return <div className="schedule-page"><PageTitle eyebrow="YOUR CARE PLAN" title="My schedule" description="A clear daily timeline from the times you entered." action={<div className="schedule-page-actions"><Button variant="secondary" type="button" onClick={exportCalendar}><CalendarDays size={15} /> Export to Google Calendar</Button><Link className="button button-secondary" to="/patient/medicines"><Pill size={15} /> Medicines</Link></div>} /><p className="calendar-export-help">Downloads an .ics file of active medicines with reminders enabled. Import it in Google Calendar under Settings &gt; Import &amp; export. This does not sync automatically.</p><Notice>{error}</Notice>
    <div className="schedule-toolbar"><div className="date-switcher"><IconButton label="Previous day" onClick={() => setSelectedDate((current) => shiftDate(current, -1))}><ChevronLeft size={18} /></IconButton><div><span className="card-kicker">DAILY PLAN</span><strong>{selectedDate === todayString() ? "Today" : formatDate(selectedDate)}</strong><small>{formatDate(selectedDate, { month: "long", day: "numeric", year: "numeric" })}</small></div><IconButton label="Next day" onClick={() => setSelectedDate((current) => shiftDate(current, 1))}><ChevronRight size={18} /></IconButton><button className="today-action" onClick={() => setSelectedDate(todayString())}>Today</button></div><div className="schedule-view-tabs"><button className={view === "schedule" ? "selected" : ""} onClick={() => setView("schedule")}><Clock3 size={15} /> Schedule</button><button className={view === "history" ? "selected" : ""} onClick={() => setView("history")}><Activity size={15} /> Dose history</button></div></div>
    {view === "schedule" ? <section className="timeline-board"><div className="timeline-date-heading"><div><span className="card-kicker">{selectedDate === todayString() ? "TODAY'S DOSES" : "SCHEDULED DOSES"}</span><h2>{items.length} {items.length === 1 ? "dose" : "doses"}</h2></div><span className="schedule-completion"><CheckCircle2 size={16} /> {items.filter((item) => item.status === "taken").length} completed</span></div>{items.length ? <div className="daily-timeline">{periods.filter((period) => grouped[period]?.length).map((period) => <section className={`period-group period-group-${period}`} key={period}><div className="period-heading"><span className={`period-mark period-${period}`}><Clock3 size={15} /></span><div><h3>{periodLabels[period]}</h3><small>{grouped[period].length} scheduled {grouped[period].length === 1 ? "dose" : "doses"}</small></div></div><div className="period-doses">{grouped[period].map((item) => <article className="timeline-dose-card" key={`${item.medicine_id}-${item.scheduled_for}`}><div className="timeline-time-large">{formatTime(item.scheduled_for)}</div><span className={`dose-indicator ${item.status}`} /> <div className="timeline-dose-detail"><div><h4>{item.name}</h4><p>{formatMedicineDose(item)}</p></div><span className={`timeline-status ${item.status}`}>{item.status}</span></div>{item.snoozed_until && item.status === "snoozed" && <div className="snooze-until"><AlarmClock size={13} /> Snoozed until {formatTime(item.snoozed_until)}</div>}{item.status !== "taken" && <div className="dose-actions"><Button disabled={busyKey === `${item.medicine_id}-${item.scheduled_for}`} onClick={() => updateDose(item, "taken")}><Check size={15} /> Mark taken</Button><Button variant="secondary" disabled={busyKey === `${item.medicine_id}-${item.scheduled_for}`} onClick={() => updateDose(item, "snoozed")}><AlarmClock size={15} /> Snooze {item.snooze_minutes}m</Button><Button variant="quiet" disabled={busyKey === `${item.medicine_id}-${item.scheduled_for}`} onClick={() => updateDose(item, "missed")}>Mark missed</Button></div>}</article>)}</div></section>)}</div> : <EmptyState title="Nothing scheduled for this date">Add a medicine to place patient-confirmed times on this timeline.</EmptyState>}</section> : <section className="history-board"><div className="timeline-date-heading"><div><span className="card-kicker">DOSE RECORDS</span><h2>Medication history</h2></div><span className="schedule-completion"><ShieldCheck size={16} /> Private to you</span></div>{history.length ? <div className="history-list">{history.map((item) => <article className="history-row" key={item.dose_id}><span className={`dose-indicator ${item.status}`} /><div className="history-row-main"><strong>{item.medicine_name}</strong><small>{formatMedicineDose(item)} · {formatDate(item.scheduled_for.slice(0, 10), { month: "short", day: "numeric", year: "numeric" })} at {formatTime(item.scheduled_for)}</small></div><span className={`timeline-status ${item.status}`}>{item.status}</span></article>)}</div> : <EmptyState title="No dose history yet">Dose records appear here when you mark a scheduled dose taken, missed, or snoozed.</EmptyState>}</section>}
    <div className="medication-disclaimer"><ShieldCheck size={15} /><span>Schedule times are for organization only. Follow your prescribed instructions and contact your clinician if anything is unclear.</span></div>
  </div>;
}

export function RefillModal({ medicine, onClose, onRefilled }) {
  const [added, setAdded] = useState("");
  const [threshold, setThreshold] = useState(String(medicine.low_stock_threshold ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    if (Number(added) <= 0) {
      setError("Please enter a valid quantity greater than 0.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.post(`/medicines/${medicine.medicine_id}/refill`, {
        added_quantity: Number(added),
        new_low_stock_threshold: Number(threshold),
      });
      onRefilled();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not update stock."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="medicine-modal" style={{ maxWidth: 460 }}>
        <header className="modal-header">
          <div>
            <span className="eyebrow">MEDICATION STOCK</span>
            <h2>Refill {medicine.name}</h2>
            <p>Add purchased quantity to your current remaining stock.</p>
          </div>
          <IconButton label="Close" onClick={onClose}><X size={18} /></IconButton>
        </header>
        <form onSubmit={submit} style={{ padding: "20px 24px" }}>
          <div style={{ background: "#f0f6ff", padding: "12px 14px", borderRadius: 10, marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "#4f6a92" }}>Current stock:</span>
            <strong style={{ fontSize: 16, color: "#1e3a63" }}>{medicine.current_stock} {medicine.quantity_unit}</strong>
          </div>
          <div style={{ display: "grid", gap: 14 }}>
            <Field
              label={`Quantity to add (${medicine.quantity_unit})`}
              type="number"
              min="0.01"
              step="any"
              required
              value={added}
              onChange={(e) => setAdded(e.target.value)}
              placeholder="e.g. 30"
            />
            <Field
              label="Low-stock alert threshold"
              type="number"
              min="0"
              step="any"
              required
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder="e.g. 5"
            />
          </div>
          <div style={{ fontSize: 11, color: "#76869b", marginTop: 8 }}>
            New total stock will be: <strong>{Number(medicine.current_stock) + (Number(added) || 0)} {medicine.quantity_unit}</strong>
          </div>
          <Notice>{error}</Notice>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
            <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
            <Button disabled={busy} type="submit">{busy ? "Refilling…" : "Confirm Refill"}</Button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function RefillManagementPage() {
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refillMed, setRefillMed] = useState(null);

  async function load() {
    try {
      const { data } = await api.get("/medicines");
      setMedicines(data.items);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  if (loading) return <LoadingState />;

  const lowStockMeds = medicines.filter((medicine) => medicine.stock_status !== "sufficient" && medicine.status === "active");

  return (
    <div className="medication-page">
      <PageTitle
        eyebrow="PATIENT SPACE"
        title="Refill Management"
        description="Monitor medicine inventory, estimated days remaining, and record new purchases."
        action={<Link className="button button-secondary" to="/patient/medicines"><Plus size={15} /> Add Medicine</Link>}
      />
      <Notice>{error}</Notice>

      {lowStockMeds.length > 0 && (
        <div style={{ background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: 14, padding: "16px 20px", marginBottom: 20, display: "flex", alignItems: "center", gap: 12 }}>
          <CircleAlert size={22} style={{ color: "#e53e3e", flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <strong style={{ color: "#9b2c2c", fontSize: 13, display: "block" }}>Refill Alert: {lowStockMeds.length} {lowStockMeds.length === 1 ? "medicine is" : "medicines are"} running low!</strong>
            <span style={{ color: "#742a2a", fontSize: 11 }}>Please replenish stock soon so you don't miss scheduled doses.</span>
          </div>
        </div>
      )}

      <section className="metric-grid" style={{ marginBottom: 24 }}>
        <Card className="metric-card">
          <span className="metric-icon blue"><PackageCheck size={18} /></span>
          <span className="metric-label">Medicines tracked</span>
          <strong className="metric-value">{medicines.length}</strong>
          <span className="metric-note">Total active prescriptions</span>
        </Card>
        <Card className="metric-card">
          <span className="metric-icon red" style={{ background: "#fff5f5", color: "#e53e3e" }}><CircleAlert size={18} /></span>
          <span className="metric-label">Low stock alerts</span>
          <strong className="metric-value" style={{ color: lowStockMeds.length ? "#e53e3e" : "inherit" }}>{lowStockMeds.length}</strong>
          <span className="metric-note">At or below threshold</span>
        </Card>
        <Card className="metric-card">
          <span className="metric-icon green" style={{ background: "#f0fff4", color: "#38a169" }}><CheckCircle2 size={18} /></span>
          <span className="metric-label">Healthy supply</span>
          <strong className="metric-value">{medicines.length - lowStockMeds.length}</strong>
          <span className="metric-note">Above minimum threshold</span>
        </Card>
      </section>

      <Card>
        <div className="section-card-heading" style={{ marginBottom: 16 }}>
          <div>
            <span className="card-kicker">INVENTORY & RUNTIME</span>
            <h2>Current Medication Stock</h2>
          </div>
        </div>
        {medicines.length ? (
          <div style={{ display: "grid", gap: 12 }}>
            {medicines.map((m) => {
              const isLow = m.stock_status !== "sufficient";
              const daysLeft = m.estimated_remaining_days;
              const pct = m.initial_quantity > 0 ? Math.min(100, Math.round((m.current_stock / m.initial_quantity) * 100)) : 0;

              return (
                <div key={m.medicine_id} style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr 120px", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 12, border: `1px solid ${isLow ? "#fecaca" : "#edf2f7"}`, background: isLow ? "#fffaf0" : "#fff" }}>
                  <div>
                    <strong style={{ fontSize: 13, color: "#1a202c", display: "block" }}>{m.name}</strong>
                    <small style={{ color: "#718096", fontSize: 11 }}>{m.dosage_amount} · {m.frequency}</small>
                  </div>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 4 }}>
                      <span style={{ color: isLow ? "#c53030" : "#2d3748", fontWeight: 700 }}>{m.current_stock} {m.quantity_unit} left</span>
                      <span style={{ color: "#a0aec0" }}>Threshold: {m.low_stock_threshold}</span>
                    </div>
                    <div style={{ width: "100%", height: 6, borderRadius: 3, background: "#edf2f7", overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: isLow ? "#e53e3e" : "#3182ce", borderRadius: 3 }} />
                    </div>
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <span style={{ fontSize: 10, color: "#718096", textTransform: "uppercase", letterSpacing: 0.5, display: "block" }}>Est. Duration</span>
                    <strong style={{ fontSize: 13, color: isLow ? "#c53030" : "#2b6cb0" }}>
                      {typeof daysLeft === "number" ? `${daysLeft} days` : "Unavailable"}
                    </strong>
                    <small style={{ display: "block", marginTop: 4, color: "#718096", fontSize: 10 }}>
                      Refill by {m.expected_refill_date || "Unavailable"} · Runs out {m.expected_depletion_date || "Unavailable"}
                    </small>
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <Button variant={isLow ? "primary" : "secondary"} style={{ minHeight: 34, fontSize: 11, padding: "0 12px" }} onClick={() => setRefillMed(m)}>
                      <PackageCheck size={14} /> Refill
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState title="No medicines added yet">
            Add medicines to monitor stock, calculate duration, and get refill alerts.
          </EmptyState>
        )}
      </Card>

      {refillMed && (
        <RefillModal
          medicine={refillMed}
          onClose={() => setRefillMed(null)}
          onRefilled={() => load()}
        />
      )}
    </div>
  );
}

export function MedicationHistoryPage() {
  const [history, setHistory] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedMed, setSelectedMed] = useState("all");
  const [selectedPeriod, setSelectedPeriod] = useState("all");
  const [selectedDate, setSelectedDate] = useState(todayString());

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "200", period: selectedPeriod });
        if (selectedPeriod !== "all") params.set("date", selectedDate);
        const [histRes, medRes] = await Promise.all([
          api.get(`/medicines/history?${params}`),
          api.get("/medicines"),
        ]);
        if (!active) return;
        setHistory(histRes.data.items);
        setMedicines(medRes.data.items);
        setError("");
      } catch (err) {
        if (active) setError(getErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [selectedPeriod, selectedDate]);

  if (loading) return <LoadingState />;

  const filtered = history.filter((item) => {
    if (selectedMed !== "all" && item.medicine_id !== selectedMed) return false;
    return true;
  });

  return (
    <div className="schedule-page">
      <PageTitle
        eyebrow="PATIENT SPACE"
        title="Medication History"
        description="Comprehensive log of your confirmed and past medication doses."
      />
      <Notice>{error}</Notice>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginBottom: 20, background: "#fff", padding: "14px 18px", borderRadius: 14, border: "1px solid #e2e8f0" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: "#4a5568" }}>
          <span>Filter by Medicine:</span>
          <select
            value={selectedMed}
            onChange={(e) => setSelectedMed(e.target.value)}
            style={{ height: 36, padding: "0 10px", borderRadius: 8, border: "1px solid #cbd5e0", fontSize: 12 }}
          >
            <option value="all">All Medicines ({medicines.length})</option>
            {medicines.map((m) => (
              <option key={m.medicine_id} value={m.medicine_id}>{m.name}</option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: "#4a5568" }}>
          <span>Time range:</span>
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            style={{ height: 36, padding: "0 10px", borderRadius: 8, border: "1px solid #cbd5e0", fontSize: 12 }}
          >
            <option value="all">All history</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>

        {selectedPeriod !== "all" && <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: "#4a5568" }}>
          <span>Through date:</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            style={{ height: 36, padding: "0 10px", borderRadius: 8, border: "1px solid #cbd5e0", fontSize: 12 }}
          />
        </label>}

        {(selectedMed !== "all" || selectedPeriod !== "all") && (
          <Button variant="quiet" style={{ minHeight: 34, fontSize: 11 }} onClick={() => { setSelectedMed("all"); setSelectedPeriod("all"); setSelectedDate(todayString()); }}>
            Reset Filters
          </Button>
        )}
      </div>

      <Card className="history-board">
        <div className="timeline-date-heading" style={{ marginBottom: 12 }}>
          <div>
            <span className="card-kicker">RECORDED LOGS</span>
            <h2>{filtered.length} {filtered.length === 1 ? "Record" : "Records"} Found</h2>
          </div>
        </div>

        {filtered.length ? (
          <div className="history-list">
            {filtered.map((item) => (
              <article className="history-row" key={item.dose_id}>
                <span className={`dose-indicator ${item.status}`} />
                <div className="history-row-main">
                  <strong>{item.medicine_name}</strong>
                  <small>
                    Dosage: {item.dosage_amount} · Scheduled: {formatDate(item.scheduled_for.slice(0, 10), { month: "short", day: "numeric", year: "numeric" })} at {formatTime(item.scheduled_for)}
                    {item.taken_at && ` · Confirmed Taken: ${formatTime(item.taken_at)}`}
                    {item.snoozed_until && ` · Snoozed until: ${formatTime(item.snoozed_until)}`}
                  </small>
                </div>
                <span className={`timeline-status ${item.status}`}>{item.status}</span>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title="No dose records match your filter">
            Try choosing a different date or medicine filter.
          </EmptyState>
        )}
      </Card>
    </div>
  );
}