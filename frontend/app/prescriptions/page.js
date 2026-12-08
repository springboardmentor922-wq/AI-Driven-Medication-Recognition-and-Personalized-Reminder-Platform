"use client";
import React, { useState } from "react";
import { usePrescriptions } from "@/hooks";
import { OCRReviewModal } from "@/components/patient";
import { GovBreadcrumbs, GovNoticeBanner, GovBadge } from "@/components/common";
import { GovButton, GovInput } from "@/components/forms";
import {
  Upload,
  FileText,
  CheckCircle,
  Clock,
  AlertTriangle,
  Eye,
  ShieldCheck,
  FileCheck,
  Trash2,
} from "lucide-react";

export default function PrescriptionsPage() {
  const { prescriptions, uploadPrescription, confirmPrescription, deletePrescription } = usePrescriptions();
  const [selectedRx, setSelectedRx] = useState(null);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [documentLabel, setDocumentLabel] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (rx) => {
    if (!window.confirm(`Are you sure you want to delete this prescription record (${rx.fileName})?`)) {
      return;
    }
    try {
      setDeletingId(rx.id);
      await deletePrescription(rx.id);
    } catch (err) {
      if (err?.response?.status !== 404) {
        alert("Failed to delete prescription: " + (err?.response?.data?.error || err.message || "Unknown error"));
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (selected) {
      if (!selected.type.startsWith("image/")) {
        setUploadError("Please select a valid image file (PNG, JPG, JPEG, WebP).");
        return;
      }
      if (selected.size > 10 * 1024 * 1024) {
        setUploadError("File size exceeds 10 MB limit.");
        return;
      }
      setUploadError("");
      setFile(selected);
      setFilePreview(URL.createObjectURL(selected));
      if (!documentLabel) {
        setDocumentLabel(selected.name);
      }
    }
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setUploadError("Please choose a prescription image or medicine photo before processing.");
      return;
    }
    setUploading(true);
    setUploadError("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (documentLabel) {
        formData.append("fileName", documentLabel);
      }

      const newRx = await uploadPrescription(formData);
      setFile(null);
      setFilePreview(null);
      setDocumentLabel("");

      // Automatically open review & confirmation dialog
      if (newRx) {
        setSelectedRx(newRx);
        setIsReviewOpen(true);
      }
    } catch (err) {
      setUploadError(err.message || "Failed to upload or analyze prescription document.");
    } finally {
      setUploading(false);
    }
  };

  const handleOpenReview = (rx) => {
    setSelectedRx(rx);
    setIsReviewOpen(true);
  };

  return (
    <div className="space-y-6">
      <GovBreadcrumbs
        items={[
          { label: "Patient Portal", href: "/dashboard" },
          { label: "Prescription OCR Verification Gateway" },
        ]}
      />

      {/* Mandatory Statutory Notice */}
      <GovNoticeBanner
        type="warning"
        title="Prescription OCR Verification Notice"
      >
        Extracted prescription text is preliminary. For your safety, please review and confirm
        all medicine names, dosages, and schedules against your physical doctor's slip before activating.
      </GovNoticeBanner>

      {/* Upload Box */}
      <div className="gov-card border border-slate-300">
        <div className="gov-card-header">
          <h2 className="text-base font-bold font-serif text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#0b386b]" />
            Upload Prescription Document or Medicine Image
          </h2>
          <span className="text-[11px] text-slate-500">
            Accepts: JPG, JPEG, PNG, WebP (Max File Size: 10 MB)
          </span>
        </div>

        <div className="p-6">
          {uploadError && (
            <div className="mb-4 p-3 bg-red-50 border-l-4 border-red-600 text-xs text-red-800 rounded-r">
              <strong>Upload Notice:</strong> {uploadError}
            </div>
          )}

          <form onSubmit={handleFileUpload} className="space-y-4">
            <div className="border-2 border-dashed border-slate-400 bg-slate-50 p-6 text-center rounded-sm">
              {filePreview ? (
                <div className="max-w-xs mx-auto mb-4">
                  <img
                    src={filePreview}
                    alt="Prescription preview"
                    className="max-h-52 mx-auto rounded border border-slate-300 shadow-sm object-contain"
                  />
                  <div className="mt-2 text-xs font-mono font-bold text-slate-800 truncate">
                    {file.name} ({(file.size / 1024).toFixed(1)} KB)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      setFilePreview(null);
                    }}
                    className="mt-1 text-xs text-red-600 hover:underline font-semibold"
                  >
                    Remove and choose another image
                  </button>
                </div>
              ) : (
                <>
                  <FileText className="w-10 h-10 text-[#0b386b] mx-auto mb-2" />
                  <div className="text-sm font-bold text-slate-900">
                    Select or Drag & Drop Prescription / Medicine Image
                  </div>
                  <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
                    Take a clear photo of your doctor slip, clinic prescription, or medicine package showing dosage instructions.
                  </p>
                </>
              )}

              <div className="mt-4 flex flex-col items-center justify-center gap-3">
                <label
                  htmlFor="prescription-file-input"
                  className="gov-btn-secondary text-xs py-2 px-4 cursor-pointer inline-flex items-center gap-2"
                >
                  <Upload className="w-4 h-4 text-[#0b386b]" />
                  <span>{file ? "Change Selected Image" : "Browse Image from Computer"}</span>
                </label>
                <input
                  id="prescription-file-input"
                  type="file"
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="w-full max-w-sm">
                  <GovInput
                    placeholder="Document Reference Label (optional)"
                    value={documentLabel}
                    onChange={(e) => setDocumentLabel(e.target.value)}
                    helpText="e.g. AIIMS_Cardiology_Prescription_Slip.jpg"
                  />
                </div>

                <GovButton
                  type="submit"
                  variant="primary"
                  loading={uploading}
                  disabled={!file || uploading}
                  icon={Upload}
                  onClick={handleFileUpload}
                  className="mt-2 text-xs py-2.5 px-6 shadow-sm"
                >
                  {uploading ? "Analyzing Image with OCR..." : "Process Prescription Image with OCR"}
                </GovButton>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Uploaded Prescriptions & Review Table */}
      <div className="gov-card border border-slate-300">
        <div className="gov-card-header flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider font-serif">
            Prescription Extraction Audit & Review History ({prescriptions.length})
          </h3>
          <span className="text-xs text-slate-500">
            Verified under Digital Health Data Standards
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full gov-table text-left text-xs">
            <thead>
              <tr>
                <th>Document File</th>
                <th>Uploaded At</th>
                <th>Candidate Medicine</th>
                <th>OCR Status</th>
                <th>Verification State</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {prescriptions.map((rx) => {
                const ext = rx.extractedData || {};
                const isConfirmed = rx.status === "confirmed";

                return (
                  <tr key={rx.id} className="hover:bg-slate-50">
                    <td className="font-semibold text-slate-900">
                      <div className="flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-[#0b386b]" />
                        <span>{rx.fileName}</span>
                      </div>
                    </td>
                    <td className="text-slate-600 whitespace-nowrap">
                      {new Date(rx.uploadedAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="font-bold text-slate-800">
                      {(() => {
                        const rawList = rx.extractedMedicines && rx.extractedMedicines.length > 0
                          ? rx.extractedMedicines
                          : (rx.extractedData?.medicines && rx.extractedData.medicines.length > 0 ? rx.extractedData.medicines : null);

                        if (rawList && rawList.length > 1) {
                          return (
                            <div className="space-y-1">
                              <span className="inline-block bg-blue-100 text-[#0b386b] px-1.5 py-0.5 text-[10px] font-bold rounded">
                                {rawList.length} Prescribed Medicines
                              </span>
                              <div className="space-y-0.5">
                                {rawList.map((m, i) => {
                                  const getVal = (f) => (typeof f === "object" && f !== null ? f.value : f) || "";
                                  const mName = getVal(m.medicine_name) || getVal(m.name) || `Item ${i + 1}`;
                                  const mStr = getVal(m.strength);
                                  const mUsage = getVal(m.usage);
                                  return (
                                    <div key={i} className="text-[11px] font-semibold text-slate-800">
                                      <div className="flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#0b386b]"></span>
                                        <span>{mName}</span>
                                        {mStr && <span className="text-slate-500 font-normal font-mono">({mStr})</span>}
                                      </div>
                                      {mUsage && (
                                        <div className="text-[10px] text-slate-500 pl-2.5 font-normal line-clamp-1 italic">
                                          Usage: {mUsage}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }

                        const singleName = ext.medicine_name?.value || ext.name || "Unidentified";
                        const singleStr = ext.strength?.value || ext.strength || "N/A";
                        const singleUsage = ext.usage || ext.medicine_name?.usage || "";
                        return (
                          <div>
                            <span>
                              {singleName} <span className="text-slate-500 font-normal font-mono">({singleStr})</span>
                            </span>
                            {singleUsage && (
                              <div className="text-[10px] text-slate-500 font-normal italic mt-0.5 line-clamp-1">
                                Usage: {singleUsage}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td>
                      {(() => {
                        const rawList = rx.extractedMedicines || rx.extractedData?.medicines || [];
                        const confs = rawList.map((m) => (typeof m.medicine_name === "object" ? m.medicine_name?.confidence : null)).filter(Boolean);
                        const avgConf = confs.length > 0 ? confs.reduce((a, b) => a + b, 0) / confs.length : ext.medicine_name?.confidence;

                        return (
                          <span className="font-mono text-green-800 bg-green-50 border border-green-200 px-1 py-0.5 text-[11px] font-bold">
                            {avgConf ? `${Math.round(avgConf * 100)}% Conf` : "Processed"}
                          </span>
                        );
                      })()}
                    </td>
                    <td>
                      <GovBadge
                        status={isConfirmed ? "confirmed" : "pending_review"}
                        label={isConfirmed ? "CONFIRMED & ACTIVE" : "PENDING CITIZEN REVIEW"}
                      />
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        {!isConfirmed ? (
                          <button
                            onClick={() => handleOpenReview(rx)}
                            className="gov-btn-primary text-xs py-1 px-3 inline-flex items-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-xs text-green-800 font-bold flex items-center gap-1 mr-1">
                            <CheckCircle className="w-3.5 h-3.5" /> Verified
                          </span>
                        )}
                        <button
                          onClick={() => handleDelete(rx)}
                          disabled={deletingId === rx.id}
                          className="gov-btn-danger text-xs py-1 px-2.5 inline-flex items-center gap-1 shadow-sm disabled:opacity-50 cursor-pointer"
                          title="Delete this prescription record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* OCR Review & Confirmation Modal */}
      {selectedRx && (
        <OCRReviewModal
          isOpen={isReviewOpen}
          onClose={() => setIsReviewOpen(false)}
          prescription={selectedRx}
          onConfirm={(id, details) => confirmPrescription(id, details)}
        />
      )}
    </div>
  );
}
