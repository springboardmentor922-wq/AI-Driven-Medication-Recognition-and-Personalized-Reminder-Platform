"use client";
import React, { useState, useEffect } from "react";
import { useAdmin } from "@/hooks";
import { GovBreadcrumbs, GovNoticeBanner } from "@/components/common";
import { GovButton, GovInput, GovCheckbox } from "@/components/forms";
import { Sliders, Shield, RefreshCw, CheckCircle, Save } from "lucide-react";

export default function AdminSettingsPage() {
  const { settings, updatePlatformSettings } = useAdmin();

  const [formData, setFormData] = useState({
    systemName: "PillSync Digital Health Platform",
    nodalAgency: "National Digital Health Authority (Govt. of India)",
    defaultLowStockDays: 7,
    missedDoseGracePeriodMinutes: 60,
    ocrConfidenceThreshold: 0.75,
    reminderWindowMinutes: 15,
    maxSnoozeMinutes: 30,
    enableBrowserAlerts: true,
    enableCaregiverMissedAlerts: true,
    enableRefillAlerts: true,
    maintenanceMode: false,
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (settings) {
      setFormData({
        systemName: settings.systemName || "PillSync Digital Health Platform",
        nodalAgency: settings.nodalAgency || "National Digital Health Authority (Govt. of India)",
        defaultLowStockDays: settings.defaultLowStockDays || settings.lowStockThresholdDays || 7,
        missedDoseGracePeriodMinutes: settings.missedDoseGracePeriodMinutes || settings.gracePeriodMinutes || 60,
        ocrConfidenceThreshold: settings.ocrConfidenceThreshold || 0.75,
        reminderWindowMinutes: settings.reminderWindowMinutes || 15,
        maxSnoozeMinutes: settings.maxSnoozeMinutes || 30,
        enableBrowserAlerts: settings.enableBrowserAlerts !== false,
        enableCaregiverMissedAlerts: settings.enableCaregiverMissedAlerts !== false,
        enableRefillAlerts: settings.enableRefillAlerts !== false,
        maintenanceMode: !!settings.maintenanceMode,
      });
    }
  }, [settings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await updatePlatformSettings(formData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Admin Console", href: "/admin/dashboard" },
          { label: "Platform Operational Configuration" },
        ]}
      />

      {savedSuccess && (
        <GovNoticeBanner
          type="success"
          title="Configuration Updated Successfully"
        >
          Administrative parameters have been persisted and logged to the security audit ledger.
        </GovNoticeBanner>
      )}

      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <h2 className="text-2xl font-bold text-slate-900">
          Platform System Configuration
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Tune operational thresholds for notification triggers and OCR review tolerances.
        </p>
      </div>

      <div className="gov-card border border-slate-300">
        <div className="gov-card-header">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider font-serif">
            Operational Policy Parameters
          </h3>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <GovInput
              label="Platform Designation"
              value={formData.systemName}
              onChange={(e) => setFormData({ ...formData, systemName: e.target.value })}
              required
            />
            <GovInput
              label="Nodal Administrative Agency"
              value={formData.nodalAgency}
              onChange={(e) => setFormData({ ...formData, nodalAgency: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <GovInput
              label="Missed Dose Grace Period (Minutes)"
              type="number"
              min="15"
              max="240"
              value={formData.missedDoseGracePeriodMinutes}
              onChange={(e) =>
                setFormData({ ...formData, missedDoseGracePeriodMinutes: Number(e.target.value) })
              }
              required
              helpText="Doses past due by this interval are transitioned from Pending to Missed."
            />

            <GovInput
              label="Default Low-Stock Alert Threshold (Days)"
              type="number"
              min="1"
              max="30"
              value={formData.defaultLowStockDays}
              onChange={(e) =>
                setFormData({ ...formData, defaultLowStockDays: Number(e.target.value) })
              }
              required
              helpText="Refill warnings trigger when remaining days reach this threshold."
            />

            <GovInput
              label="OCR Confidence Strict Review Bar (0.0 - 1.0)"
              type="number"
              step="0.05"
              min="0.5"
              max="0.95"
              value={formData.ocrConfidenceThreshold}
              onChange={(e) =>
                setFormData({ ...formData, ocrConfidenceThreshold: Number(e.target.value) })
              }
              required
              helpText="Candidate fields below this score are prominently flagged."
            />
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-4">
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
              Notification & Reminder Settings
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <GovInput
                label="Reminder Lead Window (Minutes)"
                type="number"
                min="5"
                max="60"
                value={formData.reminderWindowMinutes}
                onChange={(e) =>
                  setFormData({ ...formData, reminderWindowMinutes: Number(e.target.value) })
                }
                helpText="Advance window before scheduled dose time."
              />
              <GovInput
                label="Maximum Snooze Interval (Minutes)"
                type="number"
                min="5"
                max="120"
                value={formData.maxSnoozeMinutes}
                onChange={(e) =>
                  setFormData({ ...formData, maxSnoozeMinutes: Number(e.target.value) })
                }
                helpText="Maximum allowed snooze duration for pending doses."
              />
            </div>

            <div className="space-y-2">
              <GovCheckbox
                id="notif-browser"
                label="Enable On-Site & Browser Pop-up Dosage Reminders"
                checked={formData.enableBrowserAlerts}
                onChange={(e) => setFormData({ ...formData, enableBrowserAlerts: e.target.checked })}
              />
              <GovCheckbox
                id="notif-caregiver"
                label="Enable Caregiver Missed-Dose Alerts"
                checked={formData.enableCaregiverMissedAlerts}
                onChange={(e) =>
                  setFormData({ ...formData, enableCaregiverMissedAlerts: e.target.checked })
                }
              />
              <GovCheckbox
                id="notif-refill"
                label="Enable Low-Stock Refill Notifications"
                checked={formData.enableRefillAlerts}
                onChange={(e) => setFormData({ ...formData, enableRefillAlerts: e.target.checked })}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200">
            <GovCheckbox
              id="maint"
              label="Activate System Maintenance Mode (Freeze Citizen Ingestion)"
              checked={formData.maintenanceMode}
              onChange={(e) => setFormData({ ...formData, maintenanceMode: e.target.checked })}
              helpText="Enables read-only maintenance window across all non-admin terminals."
            />
          </div>

          <div className="flex items-center justify-end pt-4 border-t border-slate-200">
            <GovButton type="submit" variant="primary" icon={Save}>
              Save Platform Configuration
            </GovButton>
          </div>
        </form>
      </div>
    </div>
  );
}
