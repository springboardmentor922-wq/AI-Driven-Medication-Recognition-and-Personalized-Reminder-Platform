"use client";
import React, { useState, useEffect } from "react";
import {
  Pill,
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle,
  XCircle,
  RefreshCw,
  Edit2,
  Archive,
  Eye,
  FileText,
  ShieldCheck,
  ChevronRight,
  Plus,
  Trash2,
} from "lucide-react";
import { GovBadge, GovModal } from "@/components/common";
import { GovButton, GovInput, GovSelect, GovTextarea } from "@/components/forms";
import { calculateRefillEstimate } from "@/lib";
import { buildGoogleCalendarDoseUrl } from "@/lib/googleCalendar";

// ----------------------------------------------------
// Medication Details Card (Section 3.3)
// ----------------------------------------------------
export function MedicationCard({
  medicine,
  schedules = [],
  onEdit,
  onArchive,
  onUpdateStock,
}) {
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [newStockVal, setNewStockVal] = useState(medicine.currentStock);
  const refillInfo = calculateRefillEstimate(medicine, schedules);
  const medSchedule = (schedules || []).find(
    (s) => (s.medicineId === medicine.id || s.medicineId === medicine._id) && s.status === "active"
  );
  const primaryTime = medSchedule?.times?.[0] || "08:30";
  const googleCalUrl = buildGoogleCalendarDoseUrl({
    medicineName: medicine.name,
    strength: medicine.strength,
    dosagePerIntake: medicine.dosagePerIntake,
    dosageUnit: medicine.dosageUnit,
    scheduledTime: primaryTime,
    instructions: medicine.instructions,
    usage: medicine.usage,
    startDate: medicine.startDate,
    endDate: medicine.endDate,
  });

  const handleStockSave = () => {
    onUpdateStock(medicine.id, Number(newStockVal));
    setStockModalOpen(false);
  };

  return (
    <div className="gov-card border border-slate-300 mb-4 hover:border-slate-400 transition-colors">
      <div className="gov-card-header flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 bg-[#0b386b]"></span>
          <h3 className="font-bold text-slate-900 text-base font-serif">
            {medicine.name}
          </h3>
          {medicine.strength && (
            <span className="bg-slate-200 text-slate-800 text-xs px-2 py-0.5 font-mono font-bold rounded-sm">
              {medicine.strength}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <GovBadge status={medicine.status} />
          {refillInfo.isLowStock && (
            <GovBadge status="low stock" label="LOW STOCK ALERT" />
          )}
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div>
          <div className="text-slate-500 font-semibold uppercase tracking-wider mb-1">
            Prescribed Dosage & Regimen
          </div>
          <div className="text-slate-900 font-medium space-y-0.5">
            <div>
              Dosage: <span className="font-bold">{medicine.dosagePerIntake} {medicine.dosageUnit}(s)</span>
            </div>
            <div>
              Frequency:{" "}
              <span className="font-bold capitalize">
                {medicine.frequency ? medicine.frequency.replace(/_/g, " ") : "As Prescribed"}
              </span>
            </div>
            {medicine.instructions && (
              <div className="text-slate-700 italic mt-1 bg-slate-50 p-1.5 border border-slate-200">
                Instruction: "{medicine.instructions}"
              </div>
            )}
            {medicine.usage && (
              <div className="text-slate-700 text-xs mt-1 bg-blue-50/70 p-1.5 border border-blue-200 rounded">
                <span className="font-bold text-[#0b386b]">Medical Usage:</span> {medicine.usage}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="text-slate-500 font-semibold uppercase tracking-wider mb-1">
            Course & Inventory Status
          </div>
          <div className="text-slate-900 font-medium space-y-0.5">
            <div>
              Current In-Hand Stock:{" "}
              <span
                className={`font-bold ${refillInfo.isCritical
                  ? "text-red-700 font-mono text-sm"
                  : refillInfo.isLowStock
                    ? "text-amber-700 font-mono text-sm"
                    : "text-slate-900 font-mono"
                  }`}
              >
                {medicine.currentStock} {medicine.dosageUnit}(s)
              </span>
            </div>
            <div>
              Daily Consumption: <span className="font-bold">{refillInfo.dailyConsumption} / day</span>
            </div>
            <div>
              Estimated Depletion:{" "}
              <span className="font-bold text-slate-800">
                {refillInfo.remainingDays === Infinity
                  ? "N/A"
                  : `${refillInfo.remainingDays} days (${refillInfo.depletionDate})`}
              </span>
            </div>
          </div>
        </div>

        <div>
          <div className="text-slate-500 font-semibold uppercase tracking-wider mb-1">
            Medical Record Reference
          </div>
          <div className="text-slate-700 space-y-0.5">
            <div>Start Date: {medicine.startDate || "N/A"}</div>
            <div>End Date: {medicine.endDate || "Ongoing Treatment"}</div>
            {medicine.notes && (
              <div className="text-slate-600 truncate mt-1">Ref: {medicine.notes}</div>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-500">
          ID: <span className="font-mono">{medicine.id}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={googleCalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="gov-btn-secondary text-xs py-1 px-2.5 text-[#0b386b] border-blue-200 bg-blue-50/70 hover:bg-blue-100"
            title="Add recurring daily reminder to Google Calendar"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Google Calendar</span>
          </a>
          <button
            onClick={() => setStockModalOpen(true)}
            className="gov-btn-secondary text-xs py-1 px-2.5"
            title="Adjust physical stock quantity"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Update Stock</span>
          </button>
          {onEdit && (
            <button
              onClick={() => onEdit(medicine)}
              className="gov-btn-secondary text-xs py-1 px-2.5"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Details</span>
            </button>
          )}
          {onArchive && medicine.status === "active" && (
            <button
              onClick={() => onArchive(medicine.id)}
              className="gov-btn-secondary text-xs py-1 px-2.5 text-slate-700"
              title="Archive completed or discontinued medication"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Archive</span>
            </button>
          )}
        </div>
      </div>

      {/* Stock Adjustment Modal */}
      <GovModal
        isOpen={stockModalOpen}
        onClose={() => setStockModalOpen(false)}
        title={`Update Physical Stock: ${medicine.name}`}
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-700">
            Enter the exact count of remaining {medicine.dosageUnit}(s) in your physical possession.
            The system recalculates refill timelines based on this verified quantity.
          </p>
          <GovInput
            label={`Current Stock Quantity (${medicine.dosageUnit}s)`}
            type="number"
            min="0"
            value={newStockVal}
            onChange={(e) => setNewStockVal(e.target.value)}
            required
            helpText="Stock updates are logged into your inventory audit history."
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <GovButton variant="secondary" onClick={() => setStockModalOpen(false)}>
              Cancel
            </GovButton>
            <GovButton variant="primary" onClick={handleStockSave}>
              Save Stock Level
            </GovButton>
          </div>
        </div>
      </GovModal>
    </div>
  );
}

// ----------------------------------------------------
// Today's Scheduled Dose Item (Section 3.5)
// ----------------------------------------------------
export function DoseCheckRow({ dose, onTake, onMiss, onSnooze }) {
  const [snoozeMenu, setSnoozeMenu] = useState(false);

  return (
    <div
      className={`p-3.5 border mb-2 rounded-sm flex flex-wrap items-center justify-between gap-3 ${dose.status === "taken"
        ? "bg-green-50/40 border-green-300"
        : dose.status === "missed"
          ? "bg-red-50/40 border-red-300"
          : "bg-white border-slate-300"
        }`}
    >
      <div className="flex items-start gap-3">
        <div className="text-center px-2 py-1 bg-slate-100 border border-slate-300 rounded shrink-0">
          <Clock className="w-4 h-4 text-[#0b386b] mx-auto mb-0.5" />
          <span className="font-mono font-bold text-xs text-slate-900">
            {dose.scheduledTime}
          </span>
        </div>

        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-slate-900 font-serif">
              {dose.medicineName}
            </span>
            {dose.strength && (
              <span className="text-xs text-slate-600 bg-slate-100 border border-slate-200 px-1 font-mono">
                {dose.strength}
              </span>
            )}
            <GovBadge status={dose.status} />
          </div>

          <div className="text-xs text-slate-600 mt-0.5">
            Dose: <span className="font-medium text-slate-800">{dose.dosagePerIntake || 1} {dose.dosageUnit || "tablet"}(s)</span>
            {dose.instructions && <span> • {dose.instructions}</span>}
          </div>

          {dose.takenAt && (
            <div className="text-[11px] text-green-800 font-semibold mt-1">
              ✓ Recorded as taken at {new Date(dose.takenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          )}
          {dose.notes && (
            <div className="text-[11px] text-slate-500 italic mt-0.5">
              Note: {dose.notes}
            </div>
          )}
          {dose.snoozedUntil && dose.status === "pending" && (
            <div className="text-[11px] text-amber-800 font-semibold mt-0.5">
              ⏱ Snoozed until {new Date(dose.snoozedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          )}
        </div>
      </div>

      {/* Action Buttons for Dose */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <a
          href={buildGoogleCalendarDoseUrl({
            medicineName: dose.medicineName,
            strength: dose.strength,
            dosagePerIntake: dose.dosagePerIntake,
            dosageUnit: dose.dosageUnit,
            scheduledTime: dose.scheduledTime,
            instructions: dose.instructions,
          })}
          target="_blank"
          rel="noopener noreferrer"
          className="gov-btn-secondary text-xs py-1.5 px-2.5 text-[#0b386b] border-blue-200 bg-blue-50/70 hover:bg-blue-100"
          title={`Add ${dose.scheduledTime} daily reminder to Google Calendar`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Google Calendar</span>
        </a>

        {dose.status === "pending" && (
          <>
            <button
              onClick={() => onTake(dose.id)}
              className="gov-btn-success text-xs py-1.5 px-3"
              title="Record this scheduled dose as taken"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Mark Taken</span>
            </button>

            <button
              onClick={() => onMiss(dose.id)}
              className="gov-btn-secondary text-xs py-1.5 px-3 text-red-700 hover:bg-red-50 border-red-300"
              title="Record dose as missed"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Missed</span>
            </button>

            <div className="relative">
              <button
                onClick={() => setSnoozeMenu(!snoozeMenu)}
                className="gov-btn-secondary text-xs py-1.5 px-2.5"
                title="Defer reminder by 15 or 30 minutes"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Snooze</span>
              </button>

              {snoozeMenu && (
                <div className="absolute right-0 mt-1 w-32 bg-white border border-slate-300 shadow-md z-20 py-1 text-xs">
                  <button
                    onClick={() => {
                      onSnooze(dose.id, 15);
                      setSnoozeMenu(false);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-100"
                  >
                    15 minutes
                  </button>
                  <button
                    onClick={() => {
                      onSnooze(dose.id, 30);
                      setSnoozeMenu(false);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-100"
                  >
                    30 minutes
                  </button>
                  <button
                    onClick={() => {
                      onSnooze(dose.id, 60);
                      setSnoozeMenu(false);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-100"
                  >
                    1 hour
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {dose.status === "taken" && (
          <span className="text-xs font-bold text-green-700 flex items-center gap-1">
            <CheckCircle className="w-4 h-4" /> Intake Logged
          </span>
        )}

        {dose.status === "missed" && (
          <span className="text-xs font-bold text-red-700 flex items-center gap-1">
            <XCircle className="w-4 h-4" /> Missed Occurrence
          </span>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------
// OCR Prescription Verification & Confirmation Modal
// Compliant with Section 3.4 & 9.6 of MVP Requirements
// Supports reviewing and adding multiple extracted medicines
// ----------------------------------------------------
function parseExtractedMedicines(rx) {
  if (!rx) return [];

  let rawList = rx.extractedMedicines;
  if ((!rawList || rawList.length === 0) && Array.isArray(rx.extractedData?.medicines)) {
    rawList = rx.extractedData.medicines;
  }
  if (!rawList || rawList.length === 0) {
    if (rx.extractedData && (rx.extractedData.medicine_name?.value || rx.extractedData.name)) {
      rawList = [rx.extractedData];
    }
  }

  const getVal = (f) => (typeof f === "object" && f !== null ? f.value : f) || "";
  const getConf = (f) => (typeof f === "object" && f !== null ? f.confidence : null);

  if (!rawList || rawList.length === 0) {
    return [
      {
        id: "med_1",
        selected: true,
        name: "",
        strength: "",
        dosagePerIntake: 1,
        dosageUnit: "tablet",
        frequency: "once_daily",
        quantity: 30,
        instructions: "",
        usage: "",
        startDate: new Date().toISOString().split("T")[0],
        confidence: null,
      },
    ];
  }

  return rawList.map((m, idx) => {
    const name = getVal(m.medicine_name) || getVal(m.name) || "";
    const strength = getVal(m.strength) || "";
    const dosageStr = getVal(m.dosage) || "";
    const dosagePerIntake = parseInt(dosageStr, 10) || 1;
    const dLower = dosageStr.toLowerCase();
    const dosageUnit = dLower.includes("capsule")
      ? "capsule"
      : dLower.includes("ml")
      ? "ml"
      : dLower.includes("drop")
      ? "drop"
      : dLower.includes("sachet")
      ? "sachet"
      : "tablet";

    const freqRaw = getVal(m.frequency) || "";
    let frequency = "once_daily";
    const fLower = freqRaw.toLowerCase();
    if (fLower === "1-0-1" || fLower.includes("twice") || fLower === "bd") frequency = "twice_daily";
    else if (fLower === "1-1-1" || fLower.includes("three") || fLower === "tds") frequency = "three_times_daily";
    else if (fLower === "1-1-1-1" || fLower.includes("four") || fLower === "qid") frequency = "four_times_daily";
    else if (fLower === "1-0-0" || fLower === "0-1-0" || fLower === "0-0-1" || fLower.includes("once") || fLower === "od") frequency = "once_daily";

    const qtyStr = getVal(m.quantity) || "";
    const quantity = parseInt(qtyStr, 10) || 30;
    const instructions = getVal(m.instructions) || "";
    const usage = getVal(m.usage) || "";
    const conf = getConf(m.medicine_name);

    return {
      id: `med_${idx + 1}_${Date.now()}`,
      selected: true,
      name,
      strength,
      usage,
      dosagePerIntake,
      dosageUnit,
      frequency,
      quantity,
      instructions,
      startDate: new Date().toISOString().split("T")[0],
      confidence: conf,
    };
  });
}

export function OCRReviewModal({
  isOpen,
  onClose,
  prescription,
  onConfirm,
}) {
  const [medicines, setMedicines] = useState([]);
  const [agreementChecked, setAgreementChecked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (prescription) {
      setMedicines(parseExtractedMedicines(prescription));
      setAgreementChecked(false);
      setIsSubmitting(false);
    }
  }, [prescription]);

  if (!isOpen || !prescription) return null;

  const handleUpdateMedicine = (id, field, value) => {
    setMedicines((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: value } : m))
    );
  };

  const handleToggleSelect = (id) => {
    setMedicines((prev) =>
      prev.map((m) => (m.id === id ? { ...m, selected: !m.selected } : m))
    );
  };

  const handleRemoveMedicine = (id) => {
    setMedicines((prev) => prev.filter((m) => m.id !== id));
  };

  const handleAddMedicine = () => {
    setMedicines((prev) => [
      ...prev,
      {
        id: `med_${Date.now()}`,
        selected: true,
        name: "",
        strength: "",
        dosagePerIntake: 1,
        dosageUnit: "tablet",
        frequency: "once_daily",
        quantity: 30,
        instructions: "",
        usage: "",
        startDate: new Date().toISOString().split("T")[0],
        confidence: null,
      },
    ]);
  };

  const selectedMedicines = medicines.filter((m) => m.selected);
  const selectedCount = selectedMedicines.length;
  const hasValidSelection =
    selectedCount > 0 && selectedMedicines.every((m) => m.name && m.name.trim().length > 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!agreementChecked) {
      alert("Please confirm you have verified the details with your prescription document.");
      return;
    }
    const toConfirm = medicines.filter((m) => m.selected && m.name.trim());
    if (toConfirm.length === 0) {
      alert("Please select and fill at least one medicine to confirm.");
      return;
    }
    try {
      setIsSubmitting(true);
      await onConfirm(prescription.id, { medicines: toConfirm, agreementChecked: true });
      onClose();
    } catch (err) {
      alert("Failed to confirm prescription: " + (err?.message || "Unknown error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <GovModal
      isOpen={isOpen}
      onClose={onClose}
      title="Statutory Prescription OCR Verification & Confirmation"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Government Safety Banner */}
        <div className="bg-amber-50 border-l-4 border-amber-600 p-3 text-slate-800">
          <div className="font-bold text-amber-900 mb-1 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            Mandatory Verification Notice (Section 3.4 & 9.6)
          </div>
          <p className="leading-relaxed">
            OCR-extracted fields are unverified candidate data produced by optical character recognition.
            In accordance with digital health regulations, extracted medications will <strong>NOT</strong> become active
            medication schedules until you manually review, edit any discrepancies, and submit explicit confirmation.
          </p>
        </div>

        {/* Side-by-side: Document Image + OCR Overview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border border-slate-300 p-3 bg-slate-50">
          <div>
            <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1">
              <FileText className="w-4 h-4 text-[#0b386b]" /> Uploaded Prescription Document
            </h4>
            <div className="border border-slate-300 bg-white p-3 rounded text-center">
              {prescription.fileUrl && prescription.fileUrl !== "/placeholder-prescription.png" ? (
                <div className="mb-2">
                  <img
                    src={prescription.fileUrl}
                    alt={prescription.fileName}
                    className="max-h-44 max-w-full object-contain mx-auto rounded border border-slate-200 shadow-sm"
                  />
                  <div className="text-[11px] text-slate-600 font-mono mt-1.5">{prescription.fileName}</div>
                </div>
              ) : (
                <div className="h-36 bg-slate-100 flex flex-col items-center justify-center border border-dashed border-slate-400 p-2 text-slate-500">
                  <FileText className="w-7 h-7 text-slate-400 mb-1" />
                  <span className="font-mono text-xs">{prescription.fileName}</span>
                  <span className="text-[10px] text-slate-400 mt-1">Prescription Document Image</span>
                </div>
              )}
            </div>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-[#0b386b]" /> OCR Extraction Overview
            </h4>
            <div className="space-y-2 bg-white p-3 border border-slate-300 rounded">
              <div className="flex justify-between items-center text-xs pb-1.5 border-b border-slate-200 font-semibold text-slate-800">
                <span>Medicines Detected:</span>
                <span className="bg-blue-100 text-[#0b386b] px-2 py-0.5 rounded-full font-bold">
                  {medicines.length} Item(s)
                </span>
              </div>
              <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                {medicines.map((m, idx) => (
                  <div
                    key={m.id}
                    className="flex justify-between items-center text-[11px] py-1 px-1.5 bg-slate-50 border border-slate-200 rounded"
                  >
                    <span className="font-medium text-slate-800 truncate max-w-[180px]">
                      {idx + 1}. {m.name || "Unidentified Medicine"} {m.strength && `(${m.strength})`}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-green-700 bg-green-50 px-1 py-0.5 border border-green-200 rounded">
                      {m.confidence ? `${Math.round(m.confidence * 100)}% Conf` : "Extracted"}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                You can review, adjust dosages, or uncheck any item below before adding to your active schedule.
              </p>
            </div>
          </div>
        </div>

        {/* Multi-Medicine Review & Confirmation Cards */}
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-1 border-b-2 border-[#0b386b]">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-xs flex items-center gap-1.5">
              <Pill className="w-4 h-4 text-[#0b386b]" />
              Candidate Medicines to Activate ({selectedCount} of {medicines.length} Selected)
            </h4>
            <button
              type="button"
              onClick={handleAddMedicine}
              className="text-xs bg-slate-100 hover:bg-slate-200 text-[#0b386b] font-semibold py-1 px-2.5 rounded border border-slate-300 inline-flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Another Medicine</span>
            </button>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {medicines.map((med, idx) => (
              <div
                key={med.id}
                className={`border rounded transition-all ${
                  med.selected ? "border-slate-300 bg-white shadow-xs" : "border-slate-200 bg-slate-100 opacity-60"
                }`}
              >
                {/* Card Header with Select Checkbox & Remove */}
                <div className="flex items-center justify-between p-2.5 bg-slate-50 border-b border-slate-200">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800 text-xs">
                    <input
                      type="checkbox"
                      checked={med.selected}
                      onChange={() => handleToggleSelect(med.id)}
                      className="h-4 w-4 rounded border-slate-300 text-[#0b386b]"
                    />
                    <span className="flex items-center gap-1.5">
                      <span className="w-5 h-5 bg-[#0b386b] text-white rounded-full inline-flex items-center justify-center text-[11px]">
                        {idx + 1}
                      </span>
                      <span>{med.name || `Medicine #${idx + 1}`}</span>
                      {med.strength && <span className="text-slate-500 font-normal">({med.strength})</span>}
                    </span>
                  </label>

                  <div className="flex items-center gap-2">
                    {med.confidence && (
                      <span className="text-[10px] font-mono font-bold bg-green-50 text-green-700 border border-green-200 px-1.5 py-0.5 rounded">
                        {Math.round(med.confidence * 100)}% Conf
                      </span>
                    )}
                    {medicines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMedicine(med.id)}
                        className="text-slate-400 hover:text-red-600 p-1"
                        title="Remove this medicine"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Card Body Inputs (Only active if selected) */}
                {med.selected && (
                  <div className="p-3 space-y-2.5">
                    {/* Clinical Purpose & Medical Usage */}
                    {med.usage ? (
                      <div className="bg-blue-50/90 border border-blue-200 p-2.5 rounded text-xs text-blue-950 flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#0b386b] shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold text-[#0b386b]">Clinical Purpose & Medical Usage (AI Verified):</span>
                          <p className="mt-0.5 text-slate-700 leading-relaxed font-sans">{med.usage}</p>
                        </div>
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <GovInput
                        label="Medicine Trade or Generic Name *"
                        value={med.name}
                        onChange={(e) => handleUpdateMedicine(med.id, "name", e.target.value)}
                        placeholder="e.g. Calpol, Paracetamol"
                        required
                      />
                      <GovInput
                        label="Strength (e.g. 500mg, 10 mg) *"
                        value={med.strength}
                        onChange={(e) => handleUpdateMedicine(med.id, "strength", e.target.value)}
                        placeholder="e.g. 500mg"
                        required
                      />
                    </div>

                    <GovInput
                      label="General Medical Usage / Clinical Purpose"
                      value={med.usage || ""}
                      onChange={(e) => handleUpdateMedicine(med.id, "usage", e.target.value)}
                      placeholder="e.g. Relieves mild-to-moderate pain and reduces fever"
                      helpText="Medical purpose retrieved via AI for this medicine"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <GovInput
                        label="Dosage per Intake *"
                        type="number"
                        min="1"
                        value={med.dosagePerIntake}
                        onChange={(e) => handleUpdateMedicine(med.id, "dosagePerIntake", e.target.value)}
                        required
                      />
                      <GovSelect
                        label="Dosage Unit *"
                        value={med.dosageUnit}
                        onChange={(e) => handleUpdateMedicine(med.id, "dosageUnit", e.target.value)}
                        options={[
                          { value: "tablet", label: "Tablet" },
                          { value: "capsule", label: "Capsule" },
                          { value: "ml", label: "Milliliter (ml)" },
                          { value: "drop", label: "Drop" },
                          { value: "sachet", label: "Sachet" },
                        ]}
                        required
                      />
                      <GovSelect
                        label="Prescribed Frequency *"
                        value={med.frequency}
                        onChange={(e) => handleUpdateMedicine(med.id, "frequency", e.target.value)}
                        options={[
                          { value: "once_daily", label: "Once Daily (OD / 1-0-0)" },
                          { value: "twice_daily", label: "Twice Daily (BD / 1-0-1)" },
                          { value: "three_times_daily", label: "Three Times Daily (TDS / 1-1-1)" },
                          { value: "four_times_daily", label: "Four Times Daily (QID / 1-1-1-1)" },
                        ]}
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <GovInput
                        label="Dispensed Initial Stock Quantity *"
                        type="number"
                        min="1"
                        value={med.quantity}
                        onChange={(e) => handleUpdateMedicine(med.id, "quantity", e.target.value)}
                        required
                      />
                      <GovInput
                        label="Course Start Date *"
                        type="date"
                        value={med.startDate}
                        onChange={(e) => handleUpdateMedicine(med.id, "startDate", e.target.value)}
                        required
                      />
                    </div>

                    <GovInput
                      label="Doctor Instructions (Verbatim)"
                      value={med.instructions}
                      onChange={(e) => handleUpdateMedicine(med.id, "instructions", e.target.value)}
                      placeholder="e.g. Take after meals, with lukewarm water"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Statutory Declaration */}
          <div className="p-3 bg-slate-50 border border-slate-300 rounded">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={agreementChecked}
                onChange={(e) => setAgreementChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 border-slate-400 text-[#0b386b] rounded-sm"
                required
              />
              <span className="text-slate-800 font-semibold leading-normal text-xs">
                I hereby declare that I have verified the above extracted medication details ({selectedCount} item{selectedCount === 1 ? "" : "s"})
                against my original physical prescription signed by a certified medical practitioner.
              </span>
            </label>
          </div>
        </div>

        {/* Modal Action Buttons */}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-300">
          <GovButton variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </GovButton>
          <GovButton
            type="submit"
            variant="primary"
            disabled={!agreementChecked || !hasValidSelection || isSubmitting}
          >
            {isSubmitting
              ? "Activating Medicines..."
              : `Confirm & Add ${selectedCount} Medicine${selectedCount === 1 ? "" : "s"} to Schedule`}
          </GovButton>
        </div>
      </form>
    </GovModal>
  );
}
