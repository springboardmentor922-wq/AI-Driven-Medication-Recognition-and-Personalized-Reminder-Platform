import Tesseract from "tesseract.js";
import { api } from "../api.js";
import { escapeHtml, iconSvg } from "../utils.js";

/**
 * Prescription Upload & Camera OCR Scanner (Tesseract server + tesseract.js browser fallback).
 * @param {HTMLElement} container
 * @param {{
 *   activePatientId: number | null,
 *   onSaved: () => Promise<void>,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderOcrView(container, state) {
  let rawText = "";
  let previewUrl = "";
  let extraction = null;
  let scanning = false;
  let cameraStream = null;

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
  }

  async function runExtractionOnText(text, engine = "manual-text") {
    if (!text.trim()) return;
    scanning = true;
    draw();
    try {
      const res = await api.extractPrescription({ raw_text: text, engine });
      extraction = res.extraction;
      state.showToast("Prescription parsed — review fields before saving", "success");
    } catch (err) {
      state.showToast(err?.message || "Failed to parse prescription text", "error");
    } finally {
      scanning = false;
      draw();
    }
  }

  async function runOcrOnDataUrl(dataUrl) {
    scanning = true;
    draw();
    try {
      const base64 = dataUrl.split(",")[1] || dataUrl;
      try {
        const res = await api.extractPrescription({ image_base64: base64 });
        extraction = res.extraction;
        rawText = extraction.raw_text || "";
        state.showToast("Extracted via server Tesseract OCR", "success");
      } catch {
        const workerRes = await Tesseract.recognize(dataUrl, "eng");
        const ocrText = workerRes?.data?.text || "";
        rawText = ocrText;
        if (!ocrText.trim()) {
          throw new Error("Could not read text from image. Please paste or type the prescription label.");
        }
        const parsed = await api.extractPrescription({
          raw_text: ocrText,
          engine: "tesseract-js",
        });
        extraction = parsed.extraction;
        state.showToast("Extracted via browser Tesseract.js OCR", "success");
      }
    } catch (err) {
      state.showToast(err?.message || "OCR extraction failed", "error");
    } finally {
      scanning = false;
      draw();
    }
  }

  function draw() {
    container.innerHTML = `
      <div class="space-y-6">
        <div>
          <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Upload Prescription &amp; OCR Scanner</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Upload a prescription photo, capture using your camera, or paste label text to auto-populate medicine details.
          </p>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <!-- Left: Image Upload / Camera / Text -->
          <section class="lg:col-span-6 ps-card p-5 space-y-4">
            <div class="flex flex-wrap gap-2">
              <label class="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                ${iconSvg("upload", "w-4 h-4")} Upload Image
                <input id="ocr-file-input" type="file" accept="image/*" class="hidden" />
              </label>
              <button type="button" id="ocr-camera-btn"
                class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                ${iconSvg("camera", "w-4 h-4")} ${cameraStream ? "Close Camera" : "Use Camera"}
              </button>
            </div>

            ${
              cameraStream
                ? `
                  <div class="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-black space-y-2 p-2">
                    <video id="ocr-video" autoplay playsinline class="w-full max-h-64 object-contain rounded-lg"></video>
                    <button type="button" id="ocr-capture-btn" class="w-full py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer">
                      Capture Photo &amp; Run OCR
                    </button>
                  </div>
                `
                : ""
            }

            ${
              previewUrl
                ? `<img src="${escapeHtml(previewUrl)}" alt="Prescription preview" class="w-full max-h-52 object-contain rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950" />`
                : ""
            }

            <div>
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Prescription Label Text / Transcript</label>
              <textarea id="ocr-raw-text" rows="5" placeholder="Example: Metformin 500 mg&#10;Take 1 tablet twice daily after meals&#10;Qty: 60 tablets"
                class="ps-input font-mono text-xs">${escapeHtml(rawText)}</textarea>
            </div>

            <button type="button" id="ocr-parse-btn" ${scanning ? "disabled" : ""}
              class="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-teal-700 hover:opacity-90 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
              ${scanning ? "Scanning & Parsing..." : "Parse Prescription Text"}
            </button>
          </section>

          <!-- Right: Structured Review & Save -->
          <section class="lg:col-span-6 ps-card p-5">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">Extracted Medicine Fields</h3>

            ${
              !extraction
                ? `<div class="py-12 text-center text-sm text-slate-500">Upload a prescription image or parse label text on the left to preview extracted medication fields.</div>`
                : `
                  <form id="ocr-save-form" class="space-y-3.5">
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label class="block text-xs font-semibold mb-1">Medicine Name</label>
                        <input name="name" required value="${escapeHtml(extraction.name || "")}" class="ps-input" />
                      </div>
                      <div>
                        <label class="block text-xs font-semibold mb-1">Dosage</label>
                        <input name="dosage" required value="${escapeHtml(extraction.dosage || "")}" class="ps-input" />
                      </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label class="block text-xs font-semibold mb-1">Total Quantity</label>
                        <input name="initial_quantity" type="number" min="1" value="${escapeHtml(extraction.quantity ?? 30)}" class="ps-input" />
                      </div>
                      <div>
                        <label class="block text-xs font-semibold mb-1">Unit</label>
                        <input name="unit" value="${escapeHtml(extraction.unit || "tablets")}" class="ps-input" />
                      </div>
                      <div>
                        <label class="block text-xs font-semibold mb-1">Frequency / Day</label>
                        <input name="frequency_per_day" type="number" min="1" max="3" value="${escapeHtml(extraction.frequency_per_day ?? 1)}" class="ps-input" />
                      </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label class="block text-xs font-semibold mb-1">Health Condition</label>
                        <input name="condition_category" value="${escapeHtml(extraction.condition_category || "General Wellness")}" class="ps-input" />
                      </div>
                      <div>
                        <label class="block text-xs font-semibold mb-1">Expiry Date</label>
                        <input name="prescription_expiry" type="date" value="${escapeHtml(extraction.prescription_expiry || "2027-08-31")}" class="ps-input" />
                      </div>
                    </div>

                    <div>
                      <label class="block text-xs font-semibold mb-1">Instructions</label>
                      <textarea name="instructions" rows="2" class="ps-input">${escapeHtml(extraction.instructions || "")}</textarea>
                    </div>

                    <button type="submit" class="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer">
                      Save Extracted Medicine to My Medicines
                    </button>
                  </form>
                `
            }
          </section>
        </div>
      </div>
    `;

    const videoEl = /** @type {HTMLVideoElement | null} */ (container.querySelector("#ocr-video"));
    if (videoEl && cameraStream) {
      videoEl.srcObject = cameraStream;
    }

    container.querySelector("#ocr-file-input")?.addEventListener("change", (e) => {
      const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        previewUrl = String(reader.result || "");
        stopCamera();
        runOcrOnDataUrl(previewUrl);
      };
      reader.readAsDataURL(file);
    });

    container.querySelector("#ocr-camera-btn")?.addEventListener("click", async () => {
      if (cameraStream) {
        stopCamera();
        draw();
        return;
      }
      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        draw();
      } catch {
        state.showToast("Camera permission unavailable. Use image upload or text input.", "error");
      }
    });

    container.querySelector("#ocr-capture-btn")?.addEventListener("click", () => {
      const v = /** @type {HTMLVideoElement | null} */ (container.querySelector("#ocr-video"));
      if (!v) return;
      const canvas = document.createElement("canvas");
      canvas.width = v.videoWidth || 640;
      canvas.height = v.videoHeight || 480;
      const ctx2d = canvas.getContext("2d");
      if (ctx2d) {
        ctx2d.drawImage(v, 0, 0, canvas.width, canvas.height);
        previewUrl = canvas.toDataURL("image/png");
        stopCamera();
        runOcrOnDataUrl(previewUrl);
      }
    });

    container.querySelector("#ocr-raw-text")?.addEventListener("input", (e) => {
      rawText = /** @type {HTMLTextAreaElement} */ (e.currentTarget).value;
    });

    container.querySelector("#ocr-parse-btn")?.addEventListener("click", () => {
      runExtractionOnText(rawText, "manual-text");
    });

    container.querySelector("#ocr-save-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(/** @type {HTMLFormElement} */ (e.currentTarget));
      const freq = Number(fd.get("frequency_per_day") || 1);
      const slots =
        freq >= 3
          ? ["morning", "afternoon", "night"]
          : freq === 2
          ? ["morning", "night"]
          : extraction?.schedule_slots || ["morning"];

      try {
        await api.createMedication({
          patient_id: state.activePatientId,
          name: String(fd.get("name") || "").trim(),
          dosage: String(fd.get("dosage") || "").trim(),
          initial_quantity: Number(fd.get("initial_quantity") || 30),
          unit: String(fd.get("unit") || "tablets"),
          frequency_per_day: freq,
          schedule_slots: slots,
          condition_category: String(fd.get("condition_category") || "General Wellness"),
          prescription_expiry: String(fd.get("prescription_expiry") || "2027-08-31"),
          instructions: String(fd.get("instructions") || "").trim(),
          ocr_source_text: rawText || null,
        });
        state.showToast("Medication saved from prescription", "success");
        extraction = null;
        await state.onSaved();
      } catch (err) {
        state.showToast(err?.message || "Failed to save medication", "error");
      }
    });
  }

  draw();
  return () => stopCamera();
}
