"use client";
import React, { useState } from "react";
import { useMedications, useSchedule } from "@/hooks";
import { MedicationCard } from "@/components/patient";
import { GovModal, GovBreadcrumbs, GovNoticeBanner } from "@/components/common";
import { GovButton, GovInput, GovSelect, GovTextarea } from "@/components/forms";
import { Plus, Search, Filter, Pill, FileText, Calendar } from "lucide-react";
import { downloadMedicationICS } from "@/lib/googleCalendar";

export default function MedicationsPage() {
  const {
    medications,
    addMedication,
    updateMedication,
    archiveMedication,
    updateStock,
  } = useMedications();
  const { schedules } = useSchedule();

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const initialForm = {
    name: "",
    strength: "",
    usage: "",
    dosagePerIntake: 1,
    dosageUnit: "tablet",
    frequency: "once_daily",
    instructions: "",
    startDate: new Date().toISOString().split("T")[0],
    endDate: "",
    initialStock: 30,
    currentStock: 30,
    lowStockThreshold: 7,
    notes: "",
  };

  const [formData, setFormData] = useState(initialForm);

  const handleOpenAdd = () => {
    setEditingMed(null);
    setFormError("");
    setFormData(initialForm);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (med) => {
    setEditingMed(med);
    setFormError("");
    setFormData({
      name: med.name || "",
      strength: med.strength || "",
      usage: med.usage || "",
      dosagePerIntake: med.dosagePerIntake || 1,
      dosageUnit: med.dosageUnit || "tablet",
      frequency: med.frequency || "once_daily",
      instructions: med.instructions || "",
      startDate: med.startDate || "",
      endDate: med.endDate || "",
      initialStock: med.initialStock ?? 30,
      currentStock: med.currentStock ?? 30,
      lowStockThreshold: med.lowStockThreshold ?? 7,
      notes: med.notes || "",
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      if (editingMed) {
        await updateMedication(editingMed.id || editingMed._id, formData);
      } else {
        await addMedication(formData);
      }
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err?.message || "Failed to save medicine record. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const filteredMeds = medications.filter((m) => {
    const matchesSearch =
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.strength && m.strength.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesStatus = statusFilter === "all" ? true : m.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Patient Portal", href: "/dashboard" },
          { label: "Prescribed Medications Directory" },
        ]}
      />

      {/* Header and Toolbar */}
      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              My Prescribed Medicines
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              View, add, and organize your prescribed medication courses.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <GovButton
              variant="secondary"
              icon={Calendar}
              onClick={() => {
                const active = medications.filter((m) => m.status === "active");
                const items = active.flatMap((med) => {
                  const sch = schedules.find(
                    (s) => (s.medicineId === med.id || s.medicineId === med._id) && s.status === "active"
                  );
                  const times = sch?.times?.length ? sch.times : ["08:30"];
                  return times.map((t, idx) => ({
                    id: `${med.id}_${idx}`,
                    medicineName: med.name,
                    strength: med.strength,
                    dosagePerIntake: med.dosagePerIntake,
                    dosageUnit: med.dosageUnit,
                    scheduledTime: t,
                    instructions: med.instructions,
                    usage: med.usage,
                    startDate: med.startDate,
                    endDate: med.endDate,
                  }));
                });
                downloadMedicationICS(items);
              }}
              disabled={medications.filter((m) => m.status === "active").length === 0}
            >
              Export Google Calendar (.ics)
            </GovButton>
            <GovButton variant="primary" icon={Plus} onClick={handleOpenAdd}>
              Add Medicine
            </GovButton>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative w-full">
              <input
                type="text"
                placeholder="Search by medicine name or strength (e.g. Metformin)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0b386b]/20 focus:border-[#0b386b]"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700 text-sm">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-slate-300 bg-white px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-[#0b386b]"
            >
              <option value="active">Active Prescriptions</option>
              <option value="completed">Completed Courses</option>
              <option value="archived">Archived Records</option>
              <option value="all">All Records</option>
            </select>
          </div>
        </div>
      </div>

      {/* Medication List */}
      <div>
        {filteredMeds.length > 0 ? (
          <div>
            {filteredMeds.map((med) => (
              <MedicationCard
                key={med.id}
                medicine={med}
                schedules={schedules}
                onEdit={handleOpenEdit}
                onArchive={archiveMedication}
                onUpdateStock={updateStock}
              />
            ))}
          </div>
        ) : (
          <div className="gov-card p-8 text-center text-slate-500 text-xs">
            <Pill className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="font-bold text-slate-700">No matching medicines found.</p>
            <p className="mt-1">
              Click "Add Medicine Record" or upload an official prescription image to ingest candidate details.
            </p>
          </div>
        )}
      </div>

      {/* Add / Edit Medicine Modal */}
      <GovModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingMed ? `Edit Prescription: ${editingMed.name}` : "Add Prescribed Medication Record"}
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="bg-blue-50 border-l-4 border-[#0b386b] p-2.5 text-slate-800">
            <strong>Clinical Safety Protocol:</strong> Ensure all dosage parameters match your written prescription.
            The system will not guess or infer missing dosages.
          </div>

          {formError && (
            <div className="bg-red-50 border-l-4 border-red-600 p-2.5 text-red-800">
              <strong>Update Error:</strong> {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <GovInput
              label="Medicine Name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              placeholder="e.g. Metformin Hydrochloride"
            />
            <GovInput
              label="Strength (e.g. 500 mg, 5 mg)"
              value={formData.strength}
              onChange={(e) => setFormData({ ...formData, strength: e.target.value })}
              placeholder="e.g. 500 mg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <GovInput
              label="Dosage per Intake"
              type="number"
              min="1"
              value={formData.dosagePerIntake}
              onChange={(e) => setFormData({ ...formData, dosagePerIntake: e.target.value })}
              required
            />
            <GovSelect
              label="Dosage Unit"
              value={formData.dosageUnit}
              onChange={(e) => setFormData({ ...formData, dosageUnit: e.target.value })}
              options={[
                { value: "tablet", label: "Tablet" },
                { value: "capsule", label: "Capsule" },
                { value: "ml", label: "Milliliter (ml)" },
                { value: "drop", label: "Drop" },
                { value: "sachet", label: "Sachet" },
                { value: "puff", label: "Inhaler Puff" },
              ]}
              required
            />
            <GovSelect
              label="Prescription Frequency"
              value={formData.frequency}
              onChange={(e) => setFormData({ ...formData, frequency: e.target.value })}
              options={[
                { value: "once_daily", label: "Once Daily (OD)" },
                { value: "twice_daily", label: "Twice Daily (BD)" },
                { value: "three_times_daily", label: "Three Times Daily (TDS)" },
                { value: "four_times_daily", label: "Four Times Daily (QID)" },
              ]}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <GovInput
              label="Initial Dispensed Stock"
              type="number"
              min="0"
              value={formData.initialStock}
              onChange={(e) => setFormData({ ...formData, initialStock: e.target.value })}
              required
            />
            <GovInput
              label="Current In-Hand Stock"
              type="number"
              min="0"
              value={formData.currentStock}
              onChange={(e) => setFormData({ ...formData, currentStock: e.target.value })}
              required
            />
            <GovInput
              label="Low Stock Alert Threshold (Days/Count)"
              type="number"
              min="1"
              value={formData.lowStockThreshold}
              onChange={(e) => setFormData({ ...formData, lowStockThreshold: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <GovInput
              label="Prescription Start Date"
              type="date"
              value={formData.startDate}
              onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
              required
            />
            <GovInput
              label="Course End Date (Optional if ongoing)"
              type="date"
              value={formData.endDate}
              onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
            />
          </div>

          <GovTextarea
            label="Specific Doctor Instructions (e.g. Take after breakfast and dinner)"
            value={formData.instructions}
            onChange={(e) => setFormData({ ...formData, instructions: e.target.value })}
            placeholder="Type verified instructions from prescription slip"
          />

          <GovInput
            label="Medical Usage / Indication (Optional)"
            value={formData.usage}
            onChange={(e) => setFormData({ ...formData, usage: e.target.value })}
            placeholder="e.g. For fever and pain relief"
          />

          <GovInput
            label="OPD / Hospital / Doctor Reference Notes (Optional)"
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            placeholder="e.g. Dr. K. Patel, Cardiology OPD"
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <GovButton variant="secondary" onClick={() => setIsModalOpen(false)} disabled={saving}>
              Cancel
            </GovButton>
            <GovButton type="submit" variant="primary" disabled={saving}>
              {saving ? "Saving..." : editingMed ? "Update Record" : "Save Prescribed Medicine"}
            </GovButton>
          </div>
        </form>
      </GovModal>
    </div>
  );
}
