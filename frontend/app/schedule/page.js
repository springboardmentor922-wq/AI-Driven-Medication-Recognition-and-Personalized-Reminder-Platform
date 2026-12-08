"use client";
import React, { useState } from "react";
import { useSchedule } from "@/hooks";
import { DoseCheckRow } from "@/components/patient";
import { GovBreadcrumbs, GovNoticeBanner, GovStatCard } from "@/components/common";
import { GovButton, GovModal, GovTextarea } from "@/components/forms";
import { Clock, Calendar, CheckCircle, XCircle, AlertCircle, Info, Download, ExternalLink } from "lucide-react";
import { downloadMedicationICS } from "@/lib/googleCalendar";

export default function SchedulePage() {
  const { todayDoses, markTaken, markMissed, snooze } = useSchedule();
  const [selectedDoseForNote, setSelectedDoseForNote] = useState(null);
  const [noteText, setNoteText] = useState("");

  const morningDoses = todayDoses.filter((d) => {
    const hour = parseInt(d.scheduledTime?.split(":")[0] || "0", 10);
    return hour < 12;
  });

  const afternoonDoses = todayDoses.filter((d) => {
    const hour = parseInt(d.scheduledTime?.split(":")[0] || "0", 10);
    return hour >= 12 && hour < 17;
  });

  const eveningDoses = todayDoses.filter((d) => {
    const hour = parseInt(d.scheduledTime?.split(":")[0] || "0", 10);
    return hour >= 17;
  });

  const handleOpenNoteModal = (dose) => {
    setSelectedDoseForNote(dose);
    setNoteText(dose.notes || "");
  };

  const handleSaveNote = () => {
    if (selectedDoseForNote) {
      markTaken(selectedDoseForNote.id, noteText);
      setSelectedDoseForNote(null);
    }
  };

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Patient Portal", href: "/dashboard" },
          { label: "Daily Medication Schedule & Intake Logging" },
        ]}
      />

      {/* Missed-Dose Clinical Advisory */}
      <GovNoticeBanner
        type="warning"
        title="Important Reminder on Missed Doses"
      >
        <strong>Never double a dose:</strong> If you miss a scheduled medicine, do not take two doses at once.
        Continue with your next scheduled dose or contact your doctor/pharmacist if unsure.
      </GovNoticeBanner>

      {/* Header bar */}
      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Today's Medication Schedule
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="text-sm font-medium text-slate-600 bg-slate-50 border border-slate-200 px-3.5 py-1.5 rounded-lg">
              Timezone: Indian Standard Time (IST)
            </div>
            <button
              type="button"
              onClick={() => downloadMedicationICS(todayDoses)}
              disabled={todayDoses.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#0b386b] hover:bg-blue-900 disabled:opacity-50 rounded-lg shadow-xs transition-colors cursor-pointer"
              title="Download .ics file with daily recurring alerts for Google Calendar"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export All to Google Calendar (.ics)</span>
            </button>
            <a
              href="https://calendar.google.com/calendar/u/0/r/settings/export"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0b386b] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
              title="Open Google Calendar Import page"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Import in Google Calendar</span>
            </a>
          </div>
        </div>
      </div>

      {/* Morning Doses Slot */}
      <div className="gov-card border border-slate-300">
        <div className="gov-card-header bg-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#0b386b]" />
            Morning Regimen (06:00 - 12:00)
          </h3>
          <span className="text-xs text-slate-600 font-semibold">
            {morningDoses.length} dose(s)
          </span>
        </div>
        <div className="p-4">
          {morningDoses.length > 0 ? (
            morningDoses.map((dose) => (
              <DoseCheckRow
                key={dose.id}
                dose={dose}
                onTake={(id) => markTaken(id)}
                onMiss={(id) => markMissed(id)}
                onSnooze={(id, min) => snooze(id, min)}
              />
            ))
          ) : (
            <div className="text-slate-500 text-xs italic py-2">
              No morning medications scheduled.
            </div>
          )}
        </div>
      </div>

      {/* Afternoon Doses Slot */}
      <div className="gov-card border border-slate-300">
        <div className="gov-card-header bg-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#0b386b]" />
            Afternoon Regimen (12:00 - 17:00)
          </h3>
          <span className="text-xs text-slate-600 font-semibold">
            {afternoonDoses.length} dose(s)
          </span>
        </div>
        <div className="p-4">
          {afternoonDoses.length > 0 ? (
            afternoonDoses.map((dose) => (
              <DoseCheckRow
                key={dose.id}
                dose={dose}
                onTake={(id) => markTaken(id)}
                onMiss={(id) => markMissed(id)}
                onSnooze={(id, min) => snooze(id, min)}
              />
            ))
          ) : (
            <div className="text-slate-500 text-xs italic py-2">
              No afternoon medications scheduled.
            </div>
          )}
        </div>
      </div>

      {/* Evening & Night Doses Slot */}
      <div className="gov-card border border-slate-300">
        <div className="gov-card-header bg-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#0b386b]" />
            Evening & Bedtime Regimen (17:00 - 23:59)
          </h3>
          <span className="text-xs text-slate-600 font-semibold">
            {eveningDoses.length} dose(s)
          </span>
        </div>
        <div className="p-4">
          {eveningDoses.length > 0 ? (
            eveningDoses.map((dose) => (
              <DoseCheckRow
                key={dose.id}
                dose={dose}
                onTake={(id) => markTaken(id)}
                onMiss={(id) => markMissed(id)}
                onSnooze={(id, min) => snooze(id, min)}
              />
            ))
          ) : (
            <div className="text-slate-500 text-xs italic py-2">
              No evening medications scheduled.
            </div>
          )}
        </div>
      </div>

      {/* Technical Specification Explanation */}
      <div className="p-4 bg-slate-50 border border-slate-300 text-xs text-slate-600 space-y-1">
        <div className="font-bold text-slate-800 uppercase tracking-wider">
          Compliance Architecture Notes:
        </div>
        <div>
          • Pending doses within active window remain pending until marked or until the 60-minute grace period elapses.
        </div>
        <div>
          • Snoozing an alert defers notifications without creating redundant duplicate dose records in the database.
        </div>
      </div>
    </div>
  );
}
