"use client";
import React, { useState } from "react";
import { useMedications, useRefills, useSchedule } from "@/hooks";
import { GovBreadcrumbs, GovNoticeBanner, GovBadge, GovModal } from "@/components/common";
import { GovButton, GovInput } from "@/components/forms";
import {
  RefreshCw,
  AlertTriangle,
  Pill,
  Calendar,
  CheckCircle,
  HelpCircle,
  TrendingDown,
  ShieldAlert,
} from "lucide-react";

export default function RefillsPage() {
  const { refills, lowStockCount, criticalCount } = useRefills();
  const { updateStock } = useMedications();
  const [selectedMed, setSelectedMed] = useState(null);
  const [newCount, setNewCount] = useState("");

  const handleOpenUpdate = (refill) => {
    setSelectedMed(refill);
    setNewCount(refill.currentStock);
  };

  const handleSaveStock = async () => {
    if (selectedMed) {
      await updateStock(selectedMed.medicineId, Number(newCount));
      setSelectedMed(null);
    }
  };

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Patient Portal", href: "/dashboard" },
          { label: "Medication Inventory & Refill Projection" },
        ]}
      />

      {/* Safety Banner */}
      <GovNoticeBanner
        type="info"
        title="How Refills Are Estimated"
      >
        Remaining days are calculated automatically from your current pill count divided by your daily dosage.
        <strong> Clinical Note:</strong> Never skip or reduce doses to stretch your medication supply.
      </GovNoticeBanner>

      {/* Top Header */}
      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Medicine Inventory & Refills
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Track remaining supplies and plan refills ahead of time.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm bg-slate-50 border border-slate-200 px-3.5 py-1.5 rounded-lg font-semibold text-slate-700">
              Low Stock Items: <span className="font-bold text-red-600">{lowStockCount}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Refills Table */}
      <div className="gov-card border border-slate-300">
        <div className="gov-card-header flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider font-serif">
            Active Medication Stock Ledger
          </h3>
          <span className="text-xs text-slate-500">
            Real-time consumption calculations
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full gov-table text-left text-xs">
            <thead>
              <tr>
                <th>Medicine Name & Strength</th>
                <th>Daily Consumption</th>
                <th>Current Stock</th>
                <th>Alert Threshold</th>
                <th>Estimated Days Left</th>
                <th>Depletion Date</th>
                <th>Stock Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {refills.map((refill) => (
                <tr
                  key={refill.medicineId}
                  className={
                    refill.isCritical
                      ? "bg-red-50/50"
                      : refill.isLowStock
                      ? "bg-amber-50/40"
                      : "hover:bg-slate-50"
                  }
                >
                  <td className="font-bold text-slate-900">
                    {refill.name}{" "}
                    {refill.strength && (
                      <span className="font-mono text-slate-600 text-[11px]">
                        ({refill.strength})
                      </span>
                    )}
                  </td>
                  <td className="font-mono text-slate-700">
                    {refill.dailyConsumption} {refill.dosageUnit}(s)/day
                  </td>
                  <td className="font-mono font-bold text-sm text-slate-900">
                    {refill.currentStock} {refill.dosageUnit}(s)
                  </td>
                  <td className="font-mono text-slate-600">
                    ≤ {refill.lowStockThreshold} days
                  </td>
                  <td className="font-mono font-bold">
                    {refill.remainingDays === Infinity
                      ? "N/A"
                      : `${refill.remainingDays} days`}
                  </td>
                  <td className="font-medium text-slate-800 whitespace-nowrap">
                    {refill.depletionDate}
                  </td>
                  <td>
                    <GovBadge
                      status={
                        refill.isCritical
                          ? "critical"
                          : refill.isLowStock
                          ? "low stock"
                          : "active"
                      }
                      label={
                        refill.isCritical
                          ? "CRITICAL (≤3 DAYS)"
                          : refill.isLowStock
                          ? "LOW STOCK"
                          : "SUFFICIENT"
                      }
                    />
                  </td>
                  <td className="text-right">
                    <button
                      onClick={() => handleOpenUpdate(refill)}
                      className="gov-btn-secondary text-xs py-1 px-2.5"
                      title="Adjust in-hand quantity after purchasing refill"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Adjust Stock</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Stock Update Modal */}
      <GovModal
        isOpen={!!selectedMed}
        onClose={() => setSelectedMed(null)}
        title={`Physical Stock Adjustment: ${selectedMed?.name}`}
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-700">
            Specify the actual physical count of {selectedMed?.dosageUnit}(s) after refilling your prescription.
          </p>
          <GovInput
            label={`In-Hand Quantity (${selectedMed?.dosageUnit}s)`}
            type="number"
            min="0"
            value={newCount}
            onChange={(e) => setNewCount(e.target.value)}
            required
            helpText="This directly recalibrates your run-out dates and alert triggers."
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <GovButton variant="secondary" onClick={() => setSelectedMed(null)}>
              Cancel
            </GovButton>
            <GovButton variant="primary" onClick={handleSaveStock}>
              Save Stock Adjustment
            </GovButton>
          </div>
        </div>
      </GovModal>
    </div>
  );
}
