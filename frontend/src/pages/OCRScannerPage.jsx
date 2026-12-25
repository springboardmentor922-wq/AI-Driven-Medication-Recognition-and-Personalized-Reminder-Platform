import { useEffect, useState } from "react";
import { Camera, Check, FileText, Sparkles, Upload, X } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

const SLOT_TIMES = {
  morning: "08:00",
  afternoon: "13:00",
  night: "21:00",
};

export default function OCRScannerPage() {
  const { activeProfileId } = useAuth();
  const { showToast } = useNotifications();
  const [rawText, setRawText] = useState(
    "Dr. Priya Nair, MD\nCity Care Clinic - Valid Until: 2027-06-30\n1. Amlodipine 5mg - Qty: 30 Tablets - 1-0-0 (Morning after breakfast)\n2. Metformin 500mg - Qty: 60 Tablets - 1-0-1 (Twice daily with meals)"
  );
  const [ocrResult, setOcrResult] = useState(null);
  const [extracting, setExtracting] = useState(false);
  const [savedIndices, setSavedIndices] = useState([]);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [selectedFileName, setSelectedFileName] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const updatePreview = (blobOrFile, name) => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(blobOrFile);
    });
    setSelectedFileName(name);
  };

  const clearPreview = () => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSelectedFileName("");
    setOcrResult(null);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    updatePreview(file, file.name);
    setExtracting(true);
    setSavedIndices([]);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (activeProfileId) formData.append("patient_profile_id", String(activeProfileId));
      const res = await api.post("/ocr/extract-image", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setOcrResult(res.data);
      setRawText(res.data.raw_text || "");
      showToast(`Extracted ${res.data.medicines.length} medicine(s) via OCR!`);
    } catch (err) {
      showToast(err.response?.data?.detail || "OCR extraction failed", "error");
    } finally {
      setExtracting(false);
      e.target.value = "";
    }
  };

  const handleSamplePrescriptionTest = async () => {
    setExtracting(true);
    setSavedIndices([]);
    try {
      const imgRes = await api.get("/ocr/sample-prescription.png", { responseType: "blob" });
      updatePreview(imgRes.data, "sample_prescription.png");
      const formData = new FormData();
      formData.append("file", imgRes.data, "sample_prescription.png");
      if (activeProfileId) formData.append("patient_profile_id", String(activeProfileId));
      const res = await api.post("/ocr/extract-image", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setOcrResult(res.data);
      setRawText(res.data.raw_text || "");
      showToast("Sample prescription scanned and extracted!");
    } catch (err) {
      showToast(err.response?.data?.detail || "Sample scan failed", "error");
    } finally {
      setExtracting(false);
    }
  };

  const handleTextExtract = async () => {
    setExtracting(true);
    setSavedIndices([]);
    try {
      const res = await api.post("/ocr/extract-text", {
        raw_text: rawText,
        patient_profile_id: activeProfileId,
      });
      setOcrResult(res.data);
      showToast(`Parsed ${res.data.medicines.length} medicine(s) from text!`);
    } catch (err) {
      showToast(err.response?.data?.detail || "Text parsing failed", "error");
    } finally {
      setExtracting(false);
    }
  };

  const saveExtractedMedicine = async (med, idx) => {
    if (!activeProfileId) {
      showToast("Select a patient profile first", "warning");
      return;
    }
    try {
      await api.post("/medicines", {
        patient_profile_id: activeProfileId,
        prescription_id: ocrResult?.prescription_id || null,
        name: med.medicine_name,
        dosage: med.dosage,
        disease_category: med.disease_category,
        initial_quantity: med.quantity || 30,
        quantity_per_dose: 1,
        instructions: med.instructions || med.frequency,
        schedules: (med.time_slots || ["morning"]).map((slot) => ({
          time_slot: slot,
          scheduled_time: SLOT_TIMES[slot] || "08:00",
        })),
      });
      setSavedIndices((prev) => [...prev, idx]);
      showToast(`${med.medicine_name} saved to Medications & Reminders!`);
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to save medicine", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Medicine & Prescription OCR Scanner</h1>
        <p className="text-sm text-slate-500">
          Upload prescription or medicine bottle images to auto-extract medicine name, dosage,
          quantity, frequency, and disease category.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload & Text Input */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="border-2 border-dashed border-teal-200 rounded-2xl p-5 text-center bg-teal-50/30">
            {previewUrl ? (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                  <img
                    src={previewUrl}
                    alt={selectedFileName || "Uploaded prescription"}
                    className="w-full max-h-64 object-contain mx-auto bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={clearPreview}
                    title="Clear image"
                    className="absolute top-2 right-2 h-7 w-7 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white flex items-center justify-center"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="text-xs font-medium text-slate-600 truncate">
                  {selectedFileName}
                  {extracting && " • Scanning prescription image..."}
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <label className="cursor-pointer rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
                    <Upload className="h-4 w-4" /> Change Image
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={handleSamplePrescriptionTest}
                    disabled={extracting}
                    className="rounded-xl border border-teal-200 bg-white hover:bg-teal-50 text-teal-700 px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="h-4 w-4" /> Test Sample
                  </button>
                </div>
              </div>
            ) : (
              <>
                <Camera className="h-8 w-8 text-teal-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-800">
                  Upload Prescription or Medicine Label Image
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  PNG, JPG supported • Automatic prescription scanning
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <label className="cursor-pointer rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
                    <Upload className="h-4 w-4" /> Choose Image
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={handleSamplePrescriptionTest}
                    disabled={extracting}
                    className="rounded-xl border border-teal-200 bg-white hover:bg-teal-50 text-teal-700 px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="h-4 w-4" /> Test with Sample Prescription
                  </button>
                </div>
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-slate-500" /> Extracted / Prescription Text
            </label>
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              type="button"
              onClick={handleTextExtract}
              disabled={extracting}
              className="mt-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold"
            >
              {extracting ? "Extracting..." : "Extract Details from Text"}
            </button>
          </div>
        </div>

        {/* Extracted Output */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Extracted Prescription Details</h2>
          {!ocrResult ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Upload an image or run text extraction to view structured medicines here.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 flex flex-wrap gap-3 justify-between">
                <span>
                  Medicines Found: <strong>{ocrResult.medicines.length}</strong>
                </span>
                <span>
                  Scan Confidence: <strong>{Math.round(ocrResult.confidence * 100)}%</strong>
                </span>
                {ocrResult.doctor_name && (
                  <span>
                    Doctor: <strong>{ocrResult.doctor_name}</strong>
                  </span>
                )}
                {ocrResult.expiry_date && (
                  <span>
                    Expires: <strong>{ocrResult.expiry_date}</strong>
                  </span>
                )}
              </div>

              <div className="space-y-3 max-h-[380px] overflow-y-auto">
                {ocrResult.medicines.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                    No structured medicine lines detected yet. Check or edit the extracted text on the left and click{" "}
                    <strong>Extract Details from Text</strong>.
                  </div>
                ) : (
                  ocrResult.medicines.map((med, idx) => {
                  const isSaved = savedIndices.includes(idx);
                  return (
                    <div
                      key={`${med.medicine_name}-${idx}`}
                      className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="font-bold text-sm text-slate-900">
                          {med.medicine_name}{" "}
                          <span className="font-normal text-slate-500">({med.dosage})</span>
                        </div>
                        <div className="text-xs text-slate-600">
                          Qty: <strong>{med.quantity}</strong> • {med.frequency} •{" "}
                          <span className="text-teal-700 font-semibold">{med.disease_category}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Slots: {med.time_slots.join(", ")}
                          {med.instructions ? ` • ${med.instructions}` : ""}
                        </div>
                      </div>

                      <button
                        disabled={isSaved}
                        onClick={() => saveExtractedMedicine(med, idx)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 flex items-center gap-1 ${
                          isSaved
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-teal-600 hover:bg-teal-700 text-white"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {isSaved ? "Saved" : "Save"}
                      </button>
                    </div>
                  );
                }))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
