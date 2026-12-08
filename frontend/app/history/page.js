"use client";
import React, { useState } from "react";
import { useSchedule } from "@/hooks";
import { GovBreadcrumbs, GovNoticeBanner, GovBadge } from "@/components/common";
import { GovButton } from "@/components/forms";
import { Calendar, Search, Printer, FileText, CheckCircle, XCircle, Clock } from "lucide-react";

export default function HistoryPage() {
  const { history } = useSchedule();
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredHistory = history.filter((item) => {
    const matchesStatus = filterStatus === "all" ? true : item.status === filterStatus;
    const matchesSearch =
      item.medicineName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.notes && item.notes.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  const handlePrint = () => {
    if (typeof window !== "undefined") window.print();
  };

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Patient Portal", href: "/dashboard" },
          { label: "Medication Intake Audit History" },
        ]}
      />

      {/* Top Header */}
      <div className="gov-card p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Dose Intake History
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              View past taken, missed, and snoozed medication records.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <GovButton
              variant="secondary"
              icon={Printer}
              onClick={handlePrint}
              className="text-sm py-2 px-4"
            >
              Print History
            </GovButton>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-1 max-w-sm">
            <input
              type="text"
              placeholder="Search by medicine or note..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-sm text-xs focus:outline-none focus:ring-1 focus:ring-[#0b386b]"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Filter Outcome:</span>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="border border-slate-300 bg-white px-2.5 py-1.5 rounded-sm text-xs focus:outline-none"
            >
              <option value="all">All Recorded Doses</option>
              <option value="taken">Taken Doses</option>
              <option value="missed">Missed Doses</option>
              <option value="pending">Pending Doses</option>
            </select>
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="gov-card border border-slate-300">
        <div className="gov-card-header flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider font-serif">
            Intake Records ({filteredHistory.length})
          </h3>
          <span className="text-xs text-slate-500">
            Exportable for Physician Review
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full gov-table text-left text-xs">
            <thead>
              <tr>
                <th>Scheduled Date</th>
                <th>Scheduled Time</th>
                <th>Medicine Name & Strength</th>
                <th>Outcome Status</th>
                <th>Actual Intake Timestamp</th>
                <th>Citizen Annotation / Reason</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="font-mono text-slate-800 font-bold whitespace-nowrap">
                    {item.date}
                  </td>
                  <td className="font-mono text-slate-700 whitespace-nowrap">
                    {item.scheduledTime}
                  </td>
                  <td className="font-bold text-slate-900">
                    {item.medicineName}{" "}
                    {item.strength && (
                      <span className="font-mono text-slate-600 text-[11px]">
                        ({item.strength})
                      </span>
                    )}
                  </td>
                  <td>
                    <GovBadge status={item.status} />
                  </td>
                  <td className="font-mono text-slate-600 whitespace-nowrap">
                    {item.takenAt ? new Date(item.takenAt).toLocaleTimeString() : "—"}
                  </td>
                  <td className="text-slate-700 italic">
                    {item.notes || "—"}
                  </td>
                </tr>
              ))}
              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan="6" className="p-6 text-center text-slate-500 text-xs italic">
                    No medication intake records found for the selected filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
