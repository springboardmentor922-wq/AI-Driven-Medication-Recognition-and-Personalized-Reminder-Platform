import React, { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, FileText, RefreshCw, ScanLine, Upload, X } from "lucide-react";
import Tesseract from "tesseract.js";
import { api } from "../api/client";

export default function OcrScannerView({ activePatientId, onSaveMedication, onAddPatient }) {
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [previewUrl, setPreviewUrl] = useState("");
  const [scanning, setScanning] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const [rawText, setRawText] = useState("");
  const [ocrEngine, setOcrEngine] = useState("");
  const [confidence, setConfidence] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [facingMode, setFacingMode] = useState("environment");

  const [form, setForm] = useState({
    name: "",
    dosage: "",
    initial_quantity: 30,
    unit: "tablets",
    qty_per_dose: 1,
    frequency_per_day: 1,
    schedule_slots: ["morning"],
    condition_category: "Blood Pressure",
    instructions: "",
    prescription_expiry: "2027-12-31",
  });

  function stopCameraStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    async function initCamera() {
      setError("");
      setCameraReady(false);
      stopCameraStream();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError("Camera access is not supported in this browser. Please upload a photo instead.");
        setCameraOpen(false);
        return;
      }

      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.name === "NotAllowedError"
              ? "Camera permission denied. Please allow camera access in your browser settings or upload an image."
              : "Unable to access camera. Make sure a webcam is connected and not used by another app."
          );
          setCameraOpen(false);
        }
      }
    }

    initCamera();
    return () => {
      cancelled = true;
    };
  }, [cameraOpen, facingMode]);

  async function runOcrPipeline(dataUrl) {
    setPreviewUrl(dataUrl);
    setScanning(true);
    setError("");
    setSavedNotice(false);
    setProgressMsg("Running Tesseract OCR on prescription image...");

    try {
      const res = await api.extractOcr({ image_base64: dataUrl });
      applyExtraction(res.extraction);
    } catch {
      try {
        setProgressMsg("Initializing client Tesseract.js OCR worker...");
        const workerResult = await Tesseract.recognize(dataUrl, "eng", {
          logger: (m) => {
            if (m.status === "recognizing text") {
              setProgressMsg(`Tesseract.js scanning... ${Math.round((m.progress || 0) * 100)}%`);
            }
          },
        });
        const text = workerResult?.data?.text || "";
        const parsedRes = await api.extractOcr({
          raw_text: text,
          engine: "tesseract.js-wasm",
        });
        applyExtraction(parsedRes.extraction);
      } catch (fallbackErr) {
        setError(
          fallbackErr?.response?.data?.error ||
            "Could not extract text from image. Try a sharper prescription label photo."
        );
      }
    } finally {
      setScanning(false);
      setProgressMsg("");
    }
  }

  function handleCaptureFromCamera() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError("Camera frame is not ready yet. Please wait a moment and try again.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/png");
    setCameraOpen(false);
    stopCameraStream();
    runOcrPipeline(dataUrl);
  }

  async function handleParseTranscriptText() {
    if (!rawText.trim()) return;
    setScanning(true);
    setError("");
    setSavedNotice(false);
    try {
      const parsedRes = await api.extractOcr({
        raw_text: rawText,
        engine: "manual-transcript",
      });
      applyExtraction(parsedRes.extraction);
    } catch (err) {
      setError(err?.response?.data?.error || "Unable to parse transcript text.");
    } finally {
      setScanning(false);
    }
  }

  function applyExtraction(ext) {
    if (!ext) return;
    setRawText(ext.raw_text || "");
    setOcrEngine(ext.ocr_engine || "tesseract");
    setConfidence(ext.confidence ?? null);
    setForm({
      name: ext.name || "",
      dosage: ext.dosage || "",
      initial_quantity: ext.quantity || 30,
      unit: ext.unit || "tablets",
      qty_per_dose: ext.qty_per_dose || 1,
      frequency_per_day: ext.frequency_per_day || 1,
      schedule_slots: ext.schedule_slots || ["morning"],
      condition_category: ext.condition_category || "Vitamins",
      instructions: ext.instructions || "",
      prescription_expiry: ext.prescription_expiry || "2027-12-31",
    });
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCameraOpen(false);
        runOcrPipeline(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function toggleSlot(slot) {
    setForm((prev) => {
      const exists = prev.schedule_slots.includes(slot);
      const next = exists
        ? prev.schedule_slots.filter((s) => s !== slot)
        : [...prev.schedule_slots, slot];
      return {
        ...prev,
        schedule_slots: next.length ? next : [slot],
        frequency_per_day: (next.length ? next : [slot]).length,
      };
    });
  }

  async function handleSaveToSchedule(e) {
    e.preventDefault();
    if (!activePatientId) {
      setError("Create or select a patient profile first before saving a medication.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSaveMedication({
        ...form,
        patient_id: activePatientId,
        remaining_stock: Number(form.initial_quantity),
        initial_quantity: Number(form.initial_quantity),
        qty_per_dose: Number(form.qty_per_dose),
        frequency_per_day: form.schedule_slots.length,
        ocr_source_text: rawText,
      });
      setSavedNotice(true);
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to save scanned medication.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {!activePatientId && (
        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-amber-900 dark:text-amber-200">
            No patient profile is selected yet. Create a patient profile so scanned medications can be saved to a schedule.
          </p>
          {onAddPatient && (
            <button
              type="button"
              onClick={onAddPatient}
              className="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Create Patient Profile
            </button>
          )}
        </div>
      )}

      {/* Upload & Live Camera Header Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Tesseract OCR Prescription Recognition
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Capture a prescription label directly using your camera or upload an image file to
              extract medicine name, dosage, quantity, and reminder slots.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={scanning}
              onClick={() => setCameraOpen((prev) => !prev)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                cameraOpen
                  ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                  : "bg-teal-700 hover:bg-teal-800 text-white"
              } disabled:opacity-50`}
            >
              <Camera className="w-4 h-4" />
              {cameraOpen ? "Close Camera" : "Scan with Camera"}
            </button>
            <button
              type="button"
              disabled={scanning}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-teal-600 text-slate-800 dark:text-slate-200 disabled:opacity-50 text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Upload Image
            </button>
          </div>
        </div>

        {/* Live Camera Viewfinder */}
        {cameraOpen && (
          <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Live Camera Scanner
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hold the medicine strip or prescription label steady and well-lit inside the frame.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Switch Camera
                </button>
                <button
                  type="button"
                  onClick={() => setCameraOpen(false)}
                  aria-label="Close camera"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800 max-h-96 flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-96 object-contain"
              />
              {!cameraReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 text-xs text-slate-200">
                  Starting camera...
                </div>
              )}
              <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-teal-400/70 rounded-lg" />
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!cameraReady || scanning}
                onClick={handleCaptureFromCamera}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold"
              >
                <Camera className="w-4 h-4" />
                Capture &amp; Extract Text
              </button>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {savedNotice && (
        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          Medication saved to schedule and today&apos;s reminder slots have been generated.
        </div>
      )}

      {/* Split Workspace: Image + Raw OCR Output vs. Structured Review Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Scanned Image Preview
              </h3>
              {ocrEngine && (
                <span className="text-xs font-mono-tabular text-teal-700 dark:text-teal-400">
                  {ocrEngine}
                </span>
              )}
            </div>

            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Prescription label preview"
                referrerPolicy="no-referrer"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 object-contain max-h-64 bg-white"
              />
            ) : (
              <div className="h-48 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-center p-6 text-slate-500 dark:text-slate-400">
                <FileText className="w-7 h-7 mb-2 text-slate-400" />
                <p className="text-sm font-medium">No label loaded yet</p>
                <p className="text-xs mt-1">
                  Use Scan with Camera or Upload Image above
                </p>
              </div>
            )}

            {scanning && (
              <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                {progressMsg || "Extracting prescription text..."}
              </p>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Raw Tesseract Transcript
                </label>
                {confidence !== null && (
                  <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                    Parse confidence {Math.round(confidence * 100)}%
                  </span>
                )}
              </div>
              <textarea
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Scan with camera, upload an image, or paste prescription label text here..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono-tabular text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  disabled={scanning || !rawText.trim()}
                  onClick={handleParseTranscriptText}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-teal-600 disabled:opacity-40"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  Parse Transcript Text
                </button>
              </div>
            </div>
          </section>
        </div>

        <div className="lg:col-span-7">
          <form
            onSubmit={handleSaveToSchedule}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Extracted Medication Details
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Review and adjust fields extracted by Tesseract before saving to your schedule.
                </p>
              </div>
            </div>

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
                  placeholder="Enter medicine name"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Dosage
                </label>
                <input
                  type="text"
                  required
                  value={form.dosage}
                  onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                  placeholder="e.g. 20 mg"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Dispensed Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.initial_quantity}
                  onChange={(e) => setForm({ ...form, initial_quantity: e.target.value })}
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
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Condition Category
                </label>
                <select
                  value={form.condition_category}
                  onChange={(e) => setForm({ ...form, condition_category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                >
                  <option value="Blood Pressure">Blood Pressure</option>
                  <option value="Diabetes">Diabetes</option>
                  <option value="Thyroid">Thyroid</option>
                  <option value="Heart Medications">Heart Medications</option>
                  <option value="Antibiotics">Antibiotics</option>
                  <option value="Vitamins">Vitamins</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Extracted Reminder Slots
                </label>
                <div className="flex gap-2">
                  {["morning", "afternoon", "night"].map((slot) => {
                    const active = form.schedule_slots.includes(slot);
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => toggleSlot(slot)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold capitalize transition-colors ${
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
                Directions / Instructions
              </label>
              <input
                type="text"
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                placeholder="Enter dosage directions"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving || scanning || !form.name || !activePatientId}
                className="px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {saving ? "Saving to Schedule..." : "Save Medication & Create Reminders"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
