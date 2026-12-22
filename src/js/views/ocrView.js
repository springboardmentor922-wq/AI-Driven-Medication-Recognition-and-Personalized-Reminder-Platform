import Tesseract from "tesseract.js";
import { api } from "../api.js";
import { escapeHtml, iconSvg, medicineFormIcon } from "../utils.js";

const SAMPLE_MULTI_RX = `Rx Clinic Prescription
1. Metformin 500 mg Tablet
Take 1 tablet twice daily after meals
Qty: 60 tablets

2. Amlodipine 5 mg Tablet
Take 1 tablet once daily in the morning
Qty: 30 tablets

3. Atorvastatin 20 mg Tablet
Take 1 tablet once daily at night
Qty: 30 tablets`;

/**
 * Multi-medicine text parser — extracts multiple medicines from a single prescription
 * (e.g. numbered lists or blank-line separated entries) alongside the server OCR fallback.
 */
function parseMultipleMedicines(text) {
  const raw = String(text || "").trim();
  if (!raw) return [];

  // Split by numbered lines like "1. " / "2) " or blank-line paragraphs
  const chunks = raw
    .split(/\n(?=\s*\d+[\.\)]\s*)|\n{2,}/)
    .map((c) => c.trim())
    .filter((c) => c.length > 4);

  const results = [];
  for (const chunk of chunks) {
    const cleanChunk = chunk.replace(/^\s*\d+[\.\)]\s*/, "").trim();
    if (/^(rx|clinic|patient|doctor|dr\.|date|prescription|name\s*:)/i.test(cleanChunk) && cleanChunk.split("\n").length === 1) {
      continue;
    }
    const doseMatch = cleanChunk.match(/\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units?))\b/i);
    if (!doseMatch && !/(tablet|capsule|syrup|drops|inhaler|injection)/i.test(cleanChunk)) {
      continue;
    }

    const lines = cleanChunk.split("\n").map((l) => l.trim()).filter(Boolean);
    const firstLine = lines[0] || cleanChunk;
    const nameRaw = firstLine
      .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units?)\b/i, "")
      .replace(/\b(tablet|tablets|capsule|capsules|syrup|injection|inhaler|drops|tab|cap|rx)\b/gi, "")
      .replace(/^\s*\d+[\.\)]\s*/, "")
      .replace(/[-–:,]+$/, "")
      .trim();

    if (!nameRaw || nameRaw.length < 2) continue;

    const lower = cleanChunk.toLowerCase();
    let frequency = 1;
    let slots = ["morning"];
    if (/(three|3\s*times|thrice|tid)/i.test(lower)) {
      frequency = 3;
      slots = ["morning", "afternoon", "night"];
    } else if (/(twice|2\s*times|bid|morning\s+and\s+night)/i.test(lower)) {
      frequency = 2;
      slots = ["morning", "night"];
    } else if (/(at night|bedtime|evening|hs)/i.test(lower)) {
      frequency = 1;
      slots = ["night"];
    }

    const qtyMatch = cleanChunk.match(/(?:qty|quantity|count|dispense)\s*[:\-]?\s*(\d+)/i);
    const formMatch = cleanChunk.match(/\b(tablet|capsule|syrup|injection|inhaler|drops|ointment)\b/i);
    const medicineType = formMatch
      ? formMatch[1].charAt(0).toUpperCase() + formMatch[1].slice(1).toLowerCase()
      : "Tablet";
    const unit =
      medicineType === "Capsule"
        ? "capsules"
        : medicineType === "Syrup"
        ? "ml"
        : medicineType === "Drops"
        ? "drops"
        : medicineType === "Inhaler"
        ? "puffs"
        : "tablets";

    let condition = "General Wellness";
    if (/metformin|glimepiride|insulin|sugar/i.test(lower)) condition = "Diabetes";
    else if (/amlodipine|lisinopril|losartan|telmisartan|pressure/i.test(lower)) condition = "Blood Pressure";
    else if (/atorvastatin|rosuvastatin|aspirin|cholesterol|heart/i.test(lower)) condition = "Heart Medications";
    else if (/levothyroxine|thyroid/i.test(lower)) condition = "Thyroid";
    else if (/amoxicillin|azithromycin|antibiotic/i.test(lower)) condition = "Antibiotics";
    else if (/vitamin/i.test(lower)) condition = "Vitamins";

    results.push({
      id: `rx-${results.length}-${Date.now()}`,
      selected: true,
      name: nameRaw,
      medicine_type: medicineType,
      dosage: doseMatch ? doseMatch[1].replace(/\s+/g, " ") : "1 dose",
      quantity: qtyMatch ? Number(qtyMatch[1]) : 30,
      unit,
      frequency_per_day: frequency,
      schedule_slots: slots,
      condition_category: condition,
      prescription_expiry: "2027-08-31",
      instructions: lines.slice(1).join(" · ").replace(/(?:qty|quantity)\s*[:\-]?\s*\d+\s*\w*/i, "").trim() || "Take as prescribed.",
    });
  }
  return results;
}

/**
 * Interactive Prescription OCR Scanner:
 * - Drag & drop image upload with animated scan beam
 * - Multi-medicine extraction checklist (e.g. 3 medicines from one Rx)
 * - Save selected medicines + direct "Transfer to Schedule" action
 * @param {HTMLElement} container
 * @param {{
 *   activePatientId: number | null,
 *   onSaved: (transferMedId?: number | null) => Promise<void>,
 *   showToast: (msg: string, type?: string) => void,
 * }} state
 */
export function renderOcrView(container, state) {
  let rawText = "";
  let previewUrl = "";
  let extractedList = [];
  let scanning = false;
  let saving = false;
  let dragOver = false;
  let cameraStream = null;

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
  }

  function mergeParsed(text, serverExtraction = null) {
    const multi = parseMultipleMedicines(text);
    if (multi.length > 0) {
      extractedList = multi;
      return;
    }
    if (serverExtraction && serverExtraction.name) {
      extractedList = [
        {
          id: `rx-0-${Date.now()}`,
          selected: true,
          name: serverExtraction.name || "",
          medicine_type: serverExtraction.medicine_type || "Tablet",
          dosage: serverExtraction.dosage || "",
          quantity: Number(serverExtraction.quantity ?? 30),
          unit: serverExtraction.unit || "tablets",
          frequency_per_day: Number(serverExtraction.frequency_per_day ?? 1),
          schedule_slots: serverExtraction.schedule_slots || ["morning"],
          condition_category: serverExtraction.condition_category || "General Wellness",
          prescription_expiry: serverExtraction.prescription_expiry || "2027-08-31",
          instructions: serverExtraction.instructions || "",
        },
      ];
    } else {
      extractedList = [];
    }
  }

  async function runExtractionOnText(text, engine = "manual-text") {
    if (!text.trim()) {
      state.showToast("Paste or load a prescription label first", "info");
      return;
    }
    scanning = true;
    draw();
    try {
      let serverExt = null;
      try {
        const res = await api.extractPrescription({ raw_text: text, engine });
        serverExt = res.extraction;
      } catch {
        // local multi-parser still handles it cleanly
      }
      mergeParsed(text, serverExt);
      if (extractedList.length > 0) {
        state.showToast(
          `Detected ${extractedList.length} medicine${extractedList.length === 1 ? "" : "s"} — review & save`,
          "success"
        );
      } else {
        state.showToast("Could not detect medicine names. Check dosage lines (e.g. 'Metformin 500 mg').", "info");
      }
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
      let serverExt = null;
      try {
        const res = await api.extractPrescription({ image_base64: base64 });
        serverExt = res.extraction;
        rawText = serverExt?.raw_text || "";
        mergeParsed(rawText, serverExt);
        state.showToast(`Extracted ${extractedList.length || 1} medicine(s) via server Tesseract OCR`, "success");
      } catch {
        const workerRes = await Tesseract.recognize(dataUrl, "eng");
        const ocrText = workerRes?.data?.text || "";
        rawText = ocrText;
        if (!ocrText.trim()) {
          throw new Error("Could not read text from image. Try a clearer photo or paste the label text.");
        }
        try {
          const parsed = await api.extractPrescription({ raw_text: ocrText, engine: "tesseract-js" });
          serverExt = parsed.extraction;
        } catch {
          // ignore
        }
        mergeParsed(ocrText, serverExt);
        state.showToast(`Extracted ${extractedList.length} medicine(s) via browser OCR`, "success");
      }
    } catch (err) {
      state.showToast(err?.message || "OCR extraction failed", "error");
    } finally {
      scanning = false;
      draw();
    }
  }

  function readImageFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      previewUrl = String(reader.result || "");
      stopCamera();
      runOcrOnDataUrl(previewUrl);
    };
    reader.readAsDataURL(file);
  }

  async function saveSelected(transferFirst = false) {
    const picked = extractedList.filter((item) => item.selected && item.name.trim());
    if (!picked.length) {
      state.showToast("Select at least one medicine to save", "info");
      return;
    }
    saving = true;
    draw();
    try {
      let firstCreatedId = null;
      for (const item of picked) {
        const freq = Math.max(1, Math.min(3, Number(item.frequency_per_day || 1)));
        const slots =
          freq >= 3
            ? ["morning", "afternoon", "night"]
            : freq === 2
            ? ["morning", "night"]
            : item.schedule_slots || ["morning"];
        const res = await api.createMedication({
          patient_id: state.activePatientId,
          name: item.name.trim(),
          medicine_type: item.medicine_type || "Tablet",
          dosage: item.dosage.trim() || "1 dose",
          initial_quantity: Number(item.quantity || 30),
          unit: item.unit || "tablets",
          frequency_per_day: freq,
          schedule_slots: slots,
          condition_category: item.condition_category || "General Wellness",
          prescription_expiry: item.prescription_expiry || "2027-08-31",
          instructions: item.instructions || "",
          ocr_source_text: rawText || null,
        });
        if (!firstCreatedId) {
          firstCreatedId = res?.medication?.id || res?.id || null;
        }
      }
      state.showToast(
        transferFirst
          ? `Saved ${picked.length} medicine(s) — opening Schedule`
          : `Saved ${picked.length} medicine(s) to My Medicines`,
        "success"
      );
      extractedList = [];
      await state.onSaved(transferFirst ? firstCreatedId : null);
    } catch (err) {
      state.showToast(err?.message || "Failed to save scanned medicines", "error");
    } finally {
      saving = false;
      draw();
    }
  }

  function draw() {
    const selectedCount = extractedList.filter((i) => i.selected).length;

    container.innerHTML = `
      <div class="space-y-6 ps-view-enter">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Prescription OCR Scanner</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Drop a prescription image, capture with your camera, or parse multi-medicine text and transfer directly into scheduling.
            </p>
          </div>
          <button type="button" id="ocr-sample-btn"
            class="px-3.5 py-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 text-teal-800 dark:text-teal-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
            ${iconSvg("list", "w-3.5 h-3.5")} Load Sample (3 Medicines)
          </button>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <!-- Left: Drag & Drop + Camera + Text -->
          <section class="lg:col-span-5 ps-card p-5 space-y-4">
            <div id="ocr-dropzone"
              class="ps-dropzone relative rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-6 text-center space-y-3 overflow-hidden ${
                dragOver ? "ps-dropzone-active" : ""
              }">
              ${scanning ? `<div class="ps-scan-beam"></div>` : ""}
              ${
                previewUrl
                  ? `<img src="${escapeHtml(previewUrl)}" alt="Prescription preview" class="mx-auto max-h-48 object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />`
                  : `
                    <div class="mx-auto h-12 w-12 rounded-2xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                      ${iconSvg("upload", "w-6 h-6")}
                    </div>
                    <div>
                      <p class="text-sm font-semibold text-slate-900 dark:text-white">Drag &amp; drop a prescription image</p>
                      <p class="text-xs text-slate-500 mt-0.5">PNG, JPG, or camera snapshot</p>
                    </div>
                  `
              }
              <div class="flex flex-wrap justify-center gap-2 pt-1">
                <label class="px-4 py-2 rounded-xl ps-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  ${iconSvg("upload", "w-3.5 h-3.5")} Browse Image
                  <input id="ocr-file-input" type="file" accept="image/*" class="hidden" />
                </label>
                <button type="button" id="ocr-camera-btn"
                  class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  ${iconSvg("camera", "w-3.5 h-3.5")} ${cameraStream ? "Close Camera" : "Camera"}
                </button>
              </div>
            </div>

            ${
              cameraStream
                ? `
                  <div class="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-black space-y-2 p-2">
                    <video id="ocr-video" autoplay playsinline class="w-full max-h-56 object-contain rounded-lg"></video>
                    <button type="button" id="ocr-capture-btn" class="w-full py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer">
                      Capture Photo &amp; Scan
                    </button>
                  </div>
                `
                : ""
            }

            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-xs font-semibold text-slate-700 dark:text-slate-300" for="ocr-raw-text">Prescription Text / OCR Output</label>
                ${
                  rawText
                    ? `<button type="button" id="ocr-clear-text" class="text-[11px] font-semibold text-slate-400 hover:text-slate-700 cursor-pointer">Clear</button>`
                    : ""
                }
              </div>
              <textarea id="ocr-raw-text" rows="6"
                placeholder="1. Metformin 500 mg Tablet&#10;Take 1 tablet twice daily after meals&#10;Qty: 60 tablets"
                class="ps-input font-mono text-xs">${escapeHtml(rawText)}</textarea>
            </div>

            <button type="button" id="ocr-parse-btn" ${scanning ? "disabled" : ""}
              class="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-teal-700 hover:opacity-95 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
              ${scanning ? "Scanning & Extracting..." : "Extract Medicines"}
            </button>
          </section>

          <!-- Right: Multi-Medicine Selectable Review & Transfer -->
          <section class="lg:col-span-7 ps-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">
                  Extracted Medicines ${extractedList.length ? `(${extractedList.length})` : ""}
                </h3>
                <p class="text-xs text-slate-500">Review detected fields, edit inline, save selected, or transfer right into scheduling.</p>
              </div>
              ${
                extractedList.length > 0
                  ? `<button type="button" id="ocr-toggle-all" class="text-xs font-semibold ps-accent-text hover:underline cursor-pointer">
                      ${selectedCount === extractedList.length ? "Uncheck All" : "Select All"}
                    </button>`
                  : ""
              }
            </div>

            ${
              extractedList.length === 0
                ? `
                  <div class="py-16 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                    <div class="mx-auto h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
                      ${iconSvg("pill", "w-5 h-5")}
                    </div>
                    <p class="text-sm text-slate-500 max-w-xs mx-auto">
                      Upload a prescription image or click <strong class="text-slate-700 dark:text-slate-200">Load Sample (3 Medicines)</strong> to preview extraction.
                    </p>
                  </div>
                `
                : `
                  <div class="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                    ${extractedList
                      .map(
                        (item, idx) => `
                      <div class="rounded-xl border p-4 space-y-3 transition ${
                        item.selected
                          ? "border-teal-400/70 bg-teal-50/30 dark:bg-teal-950/20"
                          : "border-slate-200 dark:border-slate-800 opacity-70"
                      }">
                        <div class="flex items-center justify-between gap-2">
                          <label class="inline-flex items-center gap-2.5 cursor-pointer">
                            <input type="checkbox" data-rx-check="${idx}" ${item.selected ? "checked" : ""} class="h-4 w-4 accent-teal-700 rounded" />
                            <span class="h-8 w-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                              ${medicineFormIcon(item.medicine_type, "w-4 h-4")}
                            </span>
                            <span class="font-display text-sm font-bold text-slate-900 dark:text-white">
                              ${escapeHtml(item.name)} <span class="font-normal text-slate-500">${escapeHtml(item.dosage)}</span>
                            </span>
                          </label>
                          <button type="button" data-rx-remove="${idx}" class="text-xs font-semibold text-rose-600 hover:underline cursor-pointer">Remove</button>
                        </div>

                        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                          <div>
                            <label class="block text-[11px] text-slate-500 mb-0.5">Name</label>
                            <input data-rx-field="name" data-rx-idx="${idx}" value="${escapeHtml(item.name)}" class="ps-input !py-1.5 text-xs" />
                          </div>
                          <div>
                            <label class="block text-[11px] text-slate-500 mb-0.5">Dosage</label>
                            <input data-rx-field="dosage" data-rx-idx="${idx}" value="${escapeHtml(item.dosage)}" class="ps-input !py-1.5 text-xs" />
                          </div>
                          <div>
                            <label class="block text-[11px] text-slate-500 mb-0.5">Qty (${escapeHtml(item.unit)})</label>
                            <input data-rx-field="quantity" data-rx-idx="${idx}" type="number" min="1" value="${escapeHtml(item.quantity)}" class="ps-input !py-1.5 text-xs tabular-nums" />
                          </div>
                          <div>
                            <label class="block text-[11px] text-slate-500 mb-0.5">Freq / Day</label>
                            <select data-rx-field="frequency_per_day" data-rx-idx="${idx}" class="ps-input !py-1.5 text-xs">
                              <option value="1" ${Number(item.frequency_per_day) === 1 ? "selected" : ""}>1x daily</option>
                              <option value="2" ${Number(item.frequency_per_day) === 2 ? "selected" : ""}>2x daily</option>
                              <option value="3" ${Number(item.frequency_per_day) >= 3 ? "selected" : ""}>3x daily</option>
                            </select>
                          </div>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div>
                            <label class="block text-[11px] text-slate-500 mb-0.5">Condition</label>
                            <input data-rx-field="condition_category" data-rx-idx="${idx}" value="${escapeHtml(item.condition_category)}" class="ps-input !py-1.5 text-xs" />
                          </div>
                          <div>
                            <label class="block text-[11px] text-slate-500 mb-0.5">Instructions</label>
                            <input data-rx-field="instructions" data-rx-idx="${idx}" value="${escapeHtml(item.instructions)}" class="ps-input !py-1.5 text-xs" />
                          </div>
                        </div>
                      </div>
                    `
                      )
                      .join("")}
                  </div>

                  <div class="flex flex-wrap gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button type="button" id="ocr-save-selected" ${saving || selectedCount === 0 ? "disabled" : ""}
                      class="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white disabled:opacity-50 cursor-pointer">
                      ${saving ? "Saving..." : `Save Selected (${selectedCount})`}
                    </button>
                    <button type="button" id="ocr-transfer-schedule" ${saving || selectedCount === 0 ? "disabled" : ""}
                      class="flex-1 py-2.5 px-4 rounded-xl ps-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer">
                      ${iconSvg("calendar", "w-4 h-4")} Save &amp; Transfer to Schedule
                    </button>
                  </div>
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

    const dropzone = container.querySelector("#ocr-dropzone");
    dropzone?.addEventListener("dragover", (e) => {
      e.preventDefault();
      if (!dragOver) {
        dragOver = true;
        dropzone.classList.add("ps-dropzone-active");
      }
    });
    dropzone?.addEventListener("dragleave", () => {
      dragOver = false;
      dropzone.classList.remove("ps-dropzone-active");
    });
    dropzone?.addEventListener("drop", (e) => {
      e.preventDefault();
      dragOver = false;
      dropzone.classList.remove("ps-dropzone-active");
      const de = /** @type {DragEvent} */ (e);
      const file = de.dataTransfer?.files?.[0];
      if (file) readImageFile(file);
    });

    container.querySelector("#ocr-file-input")?.addEventListener("change", (e) => {
      const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
      if (file) readImageFile(file);
    });

    container.querySelector("#ocr-sample-btn")?.addEventListener("click", () => {
      rawText = SAMPLE_MULTI_RX;
      runExtractionOnText(rawText, "sample-prescription");
    });

    container.querySelector("#ocr-clear-text")?.addEventListener("click", () => {
      rawText = "";
      previewUrl = "";
      extractedList = [];
      draw();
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

    container.querySelector("#ocr-toggle-all")?.addEventListener("click", () => {
      const allSelected = extractedList.every((i) => i.selected);
      extractedList.forEach((i) => {
        i.selected = !allSelected;
      });
      draw();
    });

    container.querySelectorAll("[data-rx-check]").forEach((cb) => {
      cb.addEventListener("change", (e) => {
        const idx = Number(cb.getAttribute("data-rx-check"));
        if (extractedList[idx]) {
          extractedList[idx].selected = /** @type {HTMLInputElement} */ (e.currentTarget).checked;
          draw();
        }
      });
    });

    container.querySelectorAll("[data-rx-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-rx-remove"));
        extractedList.splice(idx, 1);
        draw();
      });
    });

    container.querySelectorAll("[data-rx-field]").forEach((inp) => {
      inp.addEventListener("change", (e) => {
        const idx = Number(inp.getAttribute("data-rx-idx"));
        const field = inp.getAttribute("data-rx-field");
        if (!extractedList[idx] || !field) return;
        const val = /** @type {HTMLInputElement | HTMLSelectElement} */ (e.currentTarget).value;
        extractedList[idx][field] =
          field === "quantity" || field === "frequency_per_day" ? Number(val) : val;
      });
    });

    container.querySelector("#ocr-save-selected")?.addEventListener("click", () => saveSelected(false));
    container.querySelector("#ocr-transfer-schedule")?.addEventListener("click", () => saveSelected(true));
  }

  draw();
  return () => stopCamera();
}
