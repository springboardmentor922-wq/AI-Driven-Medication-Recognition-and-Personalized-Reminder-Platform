import { useCallback, useEffect, useState } from "react";
import { Calendar, Pill, Plus, Trash2, UserPlus, PackagePlus } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

const CATEGORIES = [
  "All",
  "Blood Pressure",
  "Diabetes",
  "Thyroid",
  "Antibiotics",
  "Vitamins",
  "Heart Medications",
  "Other",
];

const DEFAULT_SLOT_TIMES = {
  morning: "08:00",
  afternoon: "13:00",
  night: "21:00",
};

export default function MedicationsPage() {
  const { activeProfileId, profiles, refreshProfiles } = useAuth();
  const { showToast } = useNotifications();
  const [medicines, setMedicines] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [showAddMed, setShowAddMed] = useState(false);
  const [showAddProfile, setShowAddProfile] = useState(false);

  const [medForm, setMedForm] = useState({
    name: "",
    dosage: "",
    form: "tablet",
    disease_category: "Blood Pressure",
    initial_quantity: 30,
    quantity_per_dose: 1,
    low_stock_threshold_days: 5,
    instructions: "",
    slots: ["morning"],
  });

  const [profileForm, setProfileForm] = useState({
    full_name: "",
    relationship_label: "Parent",
    age: "",
    blood_group: "O+",
    chronic_conditions: "",
  });

  const loadData = useCallback(async () => {
    if (!activeProfileId) return;
    try {
      const catParam =
        selectedCategory !== "All" ? `&disease_category=${encodeURIComponent(selectedCategory)}` : "";
      const [medRes, rxRes] = await Promise.all([
        api.get(`/medicines?patient_profile_id=${activeProfileId}${catParam}`),
        api.get(`/prescriptions?patient_profile_id=${activeProfileId}`),
      ]);
      setMedicines(medRes.data);
      setPrescriptions(rxRes.data);
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to load medications", "error");
    }
  }, [activeProfileId, selectedCategory, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleSlot = (slot) => {
    setMedForm((prev) => {
      const exists = prev.slots.includes(slot);
      const next = exists ? prev.slots.filter((s) => s !== slot) : [...prev.slots, slot];
      return { ...prev, slots: next.length ? next : ["morning"] };
    });
  };

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    if (!activeProfileId) return;
    try {
      await api.post("/medicines", {
        patient_profile_id: activeProfileId,
        name: medForm.name,
        dosage: medForm.dosage,
        form: medForm.form,
        disease_category: medForm.disease_category,
        initial_quantity: Number(medForm.initial_quantity),
        quantity_per_dose: Number(medForm.quantity_per_dose),
        low_stock_threshold_days: Number(medForm.low_stock_threshold_days),
        instructions: medForm.instructions,
        schedules: medForm.slots.map((slot) => ({
          time_slot: slot,
          scheduled_time: DEFAULT_SLOT_TIMES[slot] || "09:00",
        })),
      });
      showToast(`${medForm.name} added to schedule!`);
      setShowAddMed(false);
      setMedForm({
        name: "",
        dosage: "",
        form: "tablet",
        disease_category: "Blood Pressure",
        initial_quantity: 30,
        quantity_per_dose: 1,
        low_stock_threshold_days: 5,
        instructions: "",
        slots: ["morning"],
      });
      loadData();
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to add medicine", "error");
    }
  };

  const handleQuickRefill = async (med) => {
    try {
      await api.post(`/medicines/${med.id}/stock`, {
        quantity_added: 30,
        notes: "Quick +30 refill added",
      });
      showToast(`Added +30 stock to ${med.name}`);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.detail || "Refill failed", "error");
    }
  };

  const handleDeleteMed = async (med) => {
    try {
      await api.delete(`/medicines/${med.id}`);
      showToast(`${med.name} removed`);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.detail || "Delete failed", "error");
    }
  };

  const handleAddProfile = async (e) => {
    e.preventDefault();
    try {
      await api.post("/profiles", {
        full_name: profileForm.full_name,
        relationship_label: profileForm.relationship_label,
        age: profileForm.age ? Number(profileForm.age) : null,
        blood_group: profileForm.blood_group,
        chronic_conditions: profileForm.chronic_conditions
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      showToast("Family patient profile created!");
      setShowAddProfile(false);
      setProfileForm({
        full_name: "",
        relationship_label: "Parent",
        age: "",
        blood_group: "O+",
        chronic_conditions: "",
      });
      refreshProfiles();
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to create profile", "error");
    }
  };

  const activeProfile = profiles.find((p) => p.id === activeProfileId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Medications & Family Profiles</h1>
          <p className="text-sm text-slate-500">
            Organize medicines by disease, manage dosage schedules, and track family profiles.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowAddProfile((v) => !v)}
            className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700 flex items-center gap-1.5"
          >
            <UserPlus className="h-4 w-4 text-teal-600" /> Add Family Profile
          </button>
          <button
            onClick={() => setShowAddMed((v) => !v)}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-sm font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="h-4 w-4" /> Add Medicine
          </button>
        </div>
      </div>

      {/* Active Patient Profile Banner */}
      {activeProfile && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-slate-900">
              {activeProfile.full_name}{" "}
              <span className="ml-2 px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold">
                {activeProfile.relationship_label}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Age: {activeProfile.age || "N/A"} • Blood Group: {activeProfile.blood_group || "N/A"} •
              Conditions:{" "}
              {activeProfile.chronic_conditions?.length
                ? activeProfile.chronic_conditions.join(", ")
                : "None listed"}
            </div>
          </div>
          <div className="text-xs text-slate-500">
            Total Profiles Linked: <strong>{profiles.length}</strong>
          </div>
        </div>
      )}

      {/* Add Family Profile Form */}
      {showAddProfile && (
        <form
          onSubmit={handleAddProfile}
          className="bg-white rounded-2xl border border-teal-200 p-5 space-y-4 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">Create Family / Patient Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              placeholder="Patient Full Name"
              value={profileForm.full_name}
              onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Relationship (e.g., Mother)"
              value={profileForm.relationship_label}
              onChange={(e) => setProfileForm({ ...profileForm, relationship_label: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="Age"
              value={profileForm.age}
              onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Conditions (comma-separated)"
              value={profileForm.chronic_conditions}
              onChange={(e) => setProfileForm({ ...profileForm, chronic_conditions: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddProfile(false)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-semibold"
            >
              Save Profile
            </button>
          </div>
        </form>
      )}

      {/* Add Medicine Form */}
      {showAddMed && (
        <form
          onSubmit={handleAddMedicine}
          className="bg-white rounded-2xl border border-teal-200 p-5 space-y-4 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">Add New Medicine & Dosage Schedule</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Medicine Name (e.g., Amlodipine)"
              value={medForm.name}
              onChange={(e) => setMedForm({ ...medForm, name: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Dosage (e.g., 5mg)"
              value={medForm.dosage}
              onChange={(e) => setMedForm({ ...medForm, dosage: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={medForm.disease_category}
              onChange={(e) => setMedForm({ ...medForm, disease_category: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              {CATEGORIES.filter((c) => c !== "All").map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              placeholder="Initial Stock Qty"
              value={medForm.initial_quantity}
              onChange={(e) => setMedForm({ ...medForm, initial_quantity: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.5"
              min="0.5"
              placeholder="Qty Per Dose"
              value={medForm.quantity_per_dose}
              onChange={(e) => setMedForm({ ...medForm, quantity_per_dose: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Instructions (e.g., After meals)"
              value={medForm.instructions}
              onChange={(e) => setMedForm({ ...medForm, instructions: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-600">Schedule Slots:</span>
            {["morning", "afternoon", "night"].map((slot) => (
              <button
                type="button"
                key={slot}
                onClick={() => toggleSlot(slot)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize border transition ${
                  medForm.slots.includes(slot)
                    ? "bg-teal-600 text-white border-teal-600"
                    : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
              >
                {slot} ({DEFAULT_SLOT_TIMES[slot]})
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddMed(false)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-semibold"
            >
              Save Medicine
            </button>
          </div>
        </form>
      )}

      {/* Disease Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
              selectedCategory === cat
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Medicines Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {medicines.map((med) => (
          <div
            key={med.id}
            className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                    <Pill className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">
                      {med.name} <span className="text-sm font-medium text-slate-500">{med.dosage}</span>
                    </h3>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {med.disease_category}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteMed(med)}
                  className="text-slate-400 hover:text-rose-600 p-1"
                  title="Delete medicine"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 text-xs text-slate-600 space-y-1.5">
                <div>
                  Remaining Stock: <strong className="text-slate-900">{med.current_stock}</strong> /{" "}
                  {med.initial_quantity} {med.form}s
                </div>
                <div>
                  Dose: <strong>{med.quantity_per_dose}</strong> per intake
                </div>
                {med.instructions && <div className="text-slate-500">{med.instructions}</div>}
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {med.schedules.map((s) => (
                  <span
                    key={s.id}
                    className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-800 text-[11px] font-semibold capitalize flex items-center gap-1"
                  >
                    <Calendar className="h-3 w-3" /> {s.time_slot} ({s.scheduled_time})
                  </span>
                ))}
              </div>
            </div>

            <button
              onClick={() => handleQuickRefill(med)}
              className="w-full rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <PackagePlus className="h-4 w-4" /> +30 Refill Stock
            </button>
          </div>
        ))}
      </div>

      {/* Prescriptions History */}
      {prescriptions.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-base font-bold text-slate-900 mb-3">Saved Prescriptions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {prescriptions.map((rx) => (
              <div key={rx.id} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-1">
                <div className="font-bold text-slate-800">
                  {rx.doctor_name || "Prescription"} • {rx.clinic_name || "Clinic"}
                </div>
                <div className="text-slate-500">
                  Issued: {rx.issued_date || "N/A"} | Expires: {rx.expiry_date || "N/A"}
                  {Array.isArray(rx.extracted_json) && rx.extracted_json.length > 0
                    ? ` | ${rx.extracted_json.length} medicine(s)`
                    : ""}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
