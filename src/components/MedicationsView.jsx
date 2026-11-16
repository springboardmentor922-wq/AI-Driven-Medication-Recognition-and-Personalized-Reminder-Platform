import React, { useMemo, useState } from "react";
import { Edit2, PackagePlus, Plus, Search, Trash2, X } from "lucide-react";

const CONDITIONS = [
  "All",
  "Blood Pressure",
  "Diabetes",
  "Thyroid",
  "Heart Medications",
  "Antibiotics",
  "Vitamins",
];

const DEFAULT_FORM = {
  name: "",
  dosage: "",
  condition_category: "Blood Pressure",
  initial_quantity: 30,
  remaining_stock: 30,
  unit: "tablets",
  qty_per_dose: 1,
  schedule_slots: ["morning"],
  morning_time: "08:00",
  afternoon_time: "13:30",
  night_time: "21:00",
  instructions: "",
  prescription_expiry: "2027-12-31",
  lead_time_days: 5,
};

export default function MedicationsView({
  medications,
  activePatientId,
  onCreateMedication,
  onUpdateMedication,
  onRefillMedication,
  onDeleteMedication,
  onAddPatient,
}) {
  const [conditionFilter, setConditionFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [refillTarget, setRefillTarget] = useState(null);
  const [refillAmount, setRefillAmount] = useState(30);
  const [submitting, setSubmitting] = useState(false);

  const filteredMeds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return medications.filter((m) => {
      const matchCond = conditionFilter === "All" || m.condition_category === conditionFilter;
      const matchSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.dosage.toLowerCase().includes(q) ||
        m.condition_category.toLowerCase().includes(q);
      return matchCond && matchSearch;
    });
  }, [medications, conditionFilter, searchQuery]);

  function openCreateModal() {
    if (!activePatientId) {
      onAddPatient?.();
      return;
    }
    setEditingMed(null);
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  }

  function openEditModal(med) {
    setEditingMed(med);
    setForm({
      name: med.name,
      dosage: med.dosage,
      condition_category: med.condition_category,
      initial_quantity: med.initial_quantity,
      remaining_stock: med.remaining_stock,
      unit: med.unit,
      qty_per_dose: med.qty_per_dose,
      schedule_slots: med.schedule_slots || ["morning"],
      morning_time: med.morning_time || "08:00",
      afternoon_time: med.afternoon_time || "13:30",
      night_time: med.night_time || "21:00",
      instructions: med.instructions || "",
      prescription_expiry: med.prescription_expiry || "2027-12-31",
      lead_time_days: med.lead_time_days || 5,
    });
    setModalOpen(true);
  }

  function toggleSlot(slot) {
    setForm((prev) => {
      const exists = prev.schedule_slots.includes(slot);
      const next = exists
        ? prev.schedule_slots.filter((s) => s !== slot)
        : [...prev.schedule_slots, slot];
      return { ...prev, schedule_slots: next.length ? next : [slot] };
    });
  }

  async function handleSaveForm(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        patient_id: activePatientId,
        frequency_per_day: form.schedule_slots.length,
        initial_quantity: Number(form.initial_quantity),
        remaining_stock: Number(form.remaining_stock),
        qty_per_dose: Number(form.qty_per_dose),
        lead_time_days: Number(form.lead_time_days),
      };
      if (editingMed) {
        await onUpdateMedication(editingMed.id, payload);
      } else {
        await onCreateMedication(payload);
      }
      setModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmRefill(e) {
    e.preventDefault();
    if (!refillTarget) return;
    setSubmitting(true);
    try {
      await onRefillMedication(refillTarget.id, Number(refillAmount));
      setRefillTarget(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Toolbar: Disease Filter Tabs + Search + Add Action */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg overflow-x-auto">
          {CONDITIONS.map((cond) => (
            <button
              key={cond}
              type="button"
              onClick={() => setConditionFilter(cond)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                conditionFilter === cond
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {cond}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search medications..."
              className="pl-9 pr-3 py-2 w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Medication
          </button>
        </div>
      </div>

      {/* Medication Grid */}
      {!activePatientId ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Create a patient profile first
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Select or create a patient profile in the sidebar before adding medications.
          </p>
          {onAddPatient && (
            <button
              type="button"
              onClick={onAddPatient}
              className="mt-4 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
            >
              Create Patient Profile
            </button>
          )}
        </div>
      ) : filteredMeds.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            No matching medications found
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Adjust the condition filter or add a new prescription to start tracking stock and refill predictions.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
          >
            Add Medication
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredMeds.map((med) => {
            const pred = med.refill_prediction || {};
            const urgencyColor =
              pred.urgency === "critical"
                ? "text-rose-700 dark:text-rose-400"
                : pred.urgency === "warning"
                ? "text-amber-700 dark:text-amber-400"
                : "text-emerald-700 dark:text-emerald-400";
            const barColor =
              pred.urgency === "critical"
                ? "bg-rose-600"
                : pred.urgency === "warning"
                ? "bg-amber-500"
                : "bg-teal-600";

            return (
              <article
                key={med.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                        {med.condition_category}
                      </p>
                      <h3 className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                        {med.name}
                      </h3>
                    </div>
                    <span className={`text-xs font-semibold whitespace-nowrap ${urgencyColor}`}>
                      {pred.status_label}
                    </span>
                  </div>

                  {/* Unboxed Metadata Line */}
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
                      {med.dosage}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {med.qty_per_dose} {med.unit} × {med.frequency_per_day}/day
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{(med.schedule_slots || []).join(", ")}</span>
                  </div>

                  {med.instructions && (
                    <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {med.instructions}
                    </p>
                  )}
                </div>

                {/* Stock Runway & Refill Prediction */}
                <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">
                      Remaining:{" "}
                      <strong className="font-mono-tabular text-slate-900 dark:text-white">
                        {med.remaining_stock} / {med.initial_quantity} {med.unit}
                      </strong>
                    </span>
                    <span className={`font-mono-tabular font-semibold ${urgencyColor}`}>
                      {pred.days_remaining}d left
                    </span>
                  </div>

                  <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${Math.max(5, pred.stock_percent || 0)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    <span>Refill by {pred.recommended_refill_date}</span>
                    <span>Exp {med.prescription_expiry || "—"}</span>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRefillTarget(med);
                        setRefillAmount(30);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-teal-800 dark:hover:text-teal-300 transition-colors whitespace-nowrap"
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      Refill Stock
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(med)}
                        aria-label={`Edit ${med.name}`}
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMedication(med.id)}
                        aria-label={`Delete ${med.name}`}
                        className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Medication Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingMed ? `Edit ${editingMed.name}` : "Add New Medication"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Medicine Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Lisinopril"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Dosage Strength
                  </label>
                  <input
                    type="text"
                    required
                    value={form.dosage}
                    onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                    placeholder="10 mg"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Condition
                  </label>
                  <select
                    value={form.condition_category}
                    onChange={(e) => setForm({ ...form, condition_category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    {CONDITIONS.filter((c) => c !== "All").map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Current Stock
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    value={form.remaining_stock}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        remaining_stock: e.target.value,
                        initial_quantity: editingMed ? form.initial_quantity : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Unit
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="tablets">tablets</option>
                    <option value="capsules">capsules</option>
                    <option value="ml">ml</option>
                    <option value="drops">drops</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Daily Reminder Windows
                </label>
                <div className="flex flex-wrap gap-2">
                  {["morning", "afternoon", "night"].map((slot) => {
                    const active = form.schedule_slots.includes(slot);
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => toggleSlot(slot)}
                        className={`px-3.5 py-1.5 rounded-lg border text-xs font-semibold capitalize transition-colors ${
                          active
                            ? "border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300"
                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Qty per Dose
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    step="0.5"
                    value={form.qty_per_dose}
                    onChange={(e) => setForm({ ...form, qty_per_dose: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Refill Alert Lead (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={form.lead_time_days}
                    onChange={(e) => setForm({ ...form, lead_time_days: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Prescription Expiry
                  </label>
                  <input
                    type="date"
                    value={form.prescription_expiry}
                    onChange={(e) => setForm({ ...form, prescription_expiry: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Administration Instructions
                </label>
                <input
                  type="text"
                  value={form.instructions}
                  onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                  placeholder="Take with food and a full glass of water."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
                >
                  {submitting ? "Saving..." : editingMed ? "Save Changes" : "Create Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Refill Stock Modal */}
      {refillTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Log Prescription Refill
              </h3>
              <button
                type="button"
                onClick={() => setRefillTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Add newly dispensed inventory for{" "}
              <strong className="text-slate-900 dark:text-white">
                {refillTarget.name} ({refillTarget.dosage})
              </strong>
              . Current balance: {refillTarget.remaining_stock} {refillTarget.unit}.
            </p>
            <form onSubmit={handleConfirmRefill} className="space-y-4">
              <div className="flex gap-2">
                {[30, 60, 90].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRefillAmount(preset)}
                    className={`flex-1 py-2 rounded-lg border text-xs font-mono-tabular font-semibold ${
                      Number(refillAmount) === preset
                        ? "border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    +{preset} {refillTarget.unit}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                value={refillAmount}
                onChange={(e) => setRefillAmount(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRefillTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
                >
                  {submitting ? "Updating..." : "Confirm Refill"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
