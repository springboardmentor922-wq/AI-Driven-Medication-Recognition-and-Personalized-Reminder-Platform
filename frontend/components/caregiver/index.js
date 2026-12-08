"use client";
import React from "react";
import Link from "next/link";
import { User, Shield, AlertTriangle, CheckCircle, Clock, Pill, Eye } from "lucide-react";
import { GovBadge } from "@/components/common";

// ----------------------------------------------------
// Caregiver Patient Overview Card (Section 2.2 & 3.8)
// ----------------------------------------------------
export function PatientOverviewCard({ patient, onSelect }) {
  return (
    <div className="gov-card border border-slate-300 mb-4 hover:border-slate-400 transition-colors">
      <div className="gov-card-header flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-slate-200 border border-slate-300 rounded-sm flex items-center justify-center text-[#0b386b] font-bold text-xs">
            {patient.name.charAt(0)}
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-serif">
              {patient.name}
            </h3>
            <span className="text-[11px] text-slate-500 font-mono">
              Patient ID: {patient.patientId}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-xs bg-blue-50 text-[#0b386b] border border-[#0b386b]/30 px-2 py-0.5 rounded-sm font-semibold">
            Authorized Read-Only Access
          </span>
        </div>
      </div>

      <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-slate-200">
        <div className="bg-slate-50 p-2.5 border border-slate-200">
          <div className="text-slate-500 uppercase text-[10px] font-bold">Active Medicines</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5">
            {patient.activeMedicineCount}
          </div>
        </div>

        <div className="bg-slate-50 p-2.5 border border-slate-200">
          <div className="text-slate-500 uppercase text-[10px] font-bold">7-Day Adherence</div>
          <div className="text-lg font-bold text-green-800 mt-0.5">
            {patient.adherencePercentage}%
          </div>
        </div>

        <div className="bg-slate-50 p-2.5 border border-slate-200">
          <div className="text-slate-500 uppercase text-[10px] font-bold">Missed Doses (7d)</div>
          <div
            className={`text-lg font-bold mt-0.5 ${
              patient.missedDosesLast7Days > 0 ? "text-red-700 font-mono" : "text-slate-900"
            }`}
          >
            {patient.missedDosesLast7Days}
          </div>
        </div>

        <div className="bg-slate-50 p-2.5 border border-slate-200">
          <div className="text-slate-500 uppercase text-[10px] font-bold">Low Stock Alerts</div>
          <div
            className={`text-lg font-bold mt-0.5 ${
              patient.lowStockCount > 0 ? "text-amber-700 font-mono" : "text-slate-900"
            }`}
          >
            {patient.lowStockCount}
          </div>
        </div>
      </div>

      <div className="p-3 bg-slate-50 flex items-center justify-between text-xs">
        <span className="text-slate-500">
          Authorized on: {new Date(patient.authorizedDate).toLocaleDateString("en-IN")}
        </span>
        <button
          onClick={() => onSelect(patient)}
          className="gov-btn-primary text-xs py-1.5 px-3"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Monitor Regimen & Doses</span>
        </button>
      </div>
    </div>
  );
}
