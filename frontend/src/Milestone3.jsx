import API_BASE_URL from './apiConfig'
import { useState, useEffect } from "react";
import "./ScanImport.css";

const API_URL = (API_BASE_URL + "");

export default function Milestone3({ medications = [], onCreateMedication }) {
  const [file, setFile] = useState(null);
  const [ocr, setOcr] = useState(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrError, setOcrError] = useState("");
  const [draft, setDraft] = useState(null);
  const [pendingDrafts, setPendingDrafts] = useState([]);
  const [draftNumber, setDraftNumber] = useState(1);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [inputKey, setInputKey] = useState(0);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const [medicationId, setMedicationId] = useState("");
  const [remaining, setRemaining] = useState("");
  const [daily, setDaily] = useState("");
  const [units, setUnits] = useState("");
  const [prediction, setPrediction] = useState(null);
  const [doseAnalysis, setDoseAnalysis] = useState(null);
  const [doseAnalysisError, setDoseAnalysisError] = useState("");
  const [stockBusy, setStockBusy] = useState(false);
  const [stockError, setStockError] = useState("");
  const [stockMessage, setStockMessage] = useState("");

  const headers = () => ({
    Authorization: `Bearer ${localStorage.getItem("access_token")}`,
  });

  async function request(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...headers(),
        ...options.headers,
      },
    });

    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof body.detail === "string"
          ? body.detail
          : `Request failed (${response.status})`
      );
    }

    return body.data ?? body;
  }

  function chooseFile(next) {
    if (!next) return;
    setPendingDrafts([]);
    setOcrError(""); setSaveMessage(""); setOcr(null); setDraft(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(next.type) || next.size > 5 * 1024 * 1024) {
      setFile(null); setInputKey(k => k + 1);
      setOcrError("Choose a JPEG, PNG or WEBP image up to 5 MB."); return;
    }
    setFile(next);
  }
  function removeFile() {
    setFile(null); setOcr(null); setDraft(null); setPendingDrafts([]); setOcrError(""); setSaveMessage(""); setInputKey(k => k + 1);
  }
  function suggest(text) {
  const lines = text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  const medicinePattern =
    /^([A-Za-z][A-Za-z-]{2,})\s+(.+)$/;

  const medicineLines = lines
    .map(line => {
      const match = line.match(medicinePattern);
      if (!match) return null;

      const name = match[1];
      const details = match[2];

      const hasMedicineDetails =
        /\b\d+\s*(?:mg|mcg|ml|g|tablets?|capsules?|tabs?|caps?)\b/i
          .test(details);

      if (!hasMedicineDetails) return null;

      return {
        name,
        details
      };
    })
    .filter(Boolean);

  const drafts = medicineLines.map(({ name, details }) => {
    const strength =
      details.match(
        /\b\d+(?:\.\d+)?\s*(?:mcg|mg|ml|g)\b/i
      )?.[0] || "";

    const form =
      /\b(tablets?|tabs?)\b/i.test(details) ? "Tablet" :
      /\b(capsules?|caps?)\b/i.test(details) ? "Capsule" :
      /\bsyrup\b/i.test(details) ? "Syrup" : "";

    return {
      name,
      strength,
      form,
      stock: "",
      frequency: "",
      start: "",
      instructions: "",
      condition: ""
    };
  });

  return drafts.length
    ? drafts
    : [{
        name: "",
        strength: "",
        form: "",
        stock: "",
        frequency: "",
        start: "",
        instructions: "",
        condition: ""
      }];
}
  async function scanMedicine(event) {
    event.preventDefault(); if (!file || ocrBusy) return;
    setOcrBusy(true); setOcrError(""); setOcr(null); setDraft(null); setSaveMessage(""); setPendingDrafts([]); setDraftNumber(1);
    try {
      const form = new FormData(); form.append("file", file);
      const result = await request("/ocr/medicine", { method: "POST", body: form });
      setOcr(result);
      const candidates = result.medicine_candidates || [];

const suggestions = candidates.length
  ? candidates.map(medicine => {
      const source = medicine.source_line || "";

      const form =
        /\b(tablets?|tabs?)\b/i.test(source) ? "Tablet" :
        /\b(capsules?|caps?)\b/i.test(source) ? "Capsule" :
        /\bsyrup\b/i.test(source) ? "Syrup" : "";

      return {
        name: medicine.medication_name || "",
        strength: medicine.strength || "",
        form,
        stock: "",
        frequency: "",
        start: "",
        instructions: "",
        condition: ""
      };
    })
  : suggest(result.raw_text || "");

setDraft(suggestions[0]);
setPendingDrafts(suggestions.slice(1));
    } catch (error) { setOcrError(error.message); }
    finally { setOcrBusy(false); }
  }
  function updateDraft(key, value) { setDraft(d => ({ ...d, [key]: value })); }
  function showNextDraft() {
    setDraftNumber(n => n + 1);
  if (pendingDrafts.length > 0) {
    setDraft(pendingDrafts[0]);
    setPendingDrafts(pendingDrafts.slice(1));
  } else {
    setDraft(null);

  }
}
  async function saveMedicine(event) {
    event.preventDefault(); if (!draft || saveBusy || !onCreateMedication) return;
    setSaveBusy(true); setOcrError(""); setSaveMessage("");
    try {
      await onCreateMedication({ medication_name: draft.name.trim(), dosage: draft.strength.trim(), frequency: draft.frequency.trim(), medication_type: draft.form || null, total_quantity: null, health_condition: draft.condition.trim() || null, instructions: draft.instructions.trim() || null, start_date: draft.start, end_date: null });
      setSaveMessage("Medicine saved. Configure current stock and daily consumption in Refill prediction.");
      showNextDraft();
    } catch (error) { setOcrError(error.message); }
    finally { setSaveBusy(false); }
  }
async function loadDoseAnalysis(id) {
  setDoseAnalysis(null);
  setDoseAnalysisError("");

  try {
    const data = await request(
      `/patient/doses/analysis/${id}`
    );
    setDoseAnalysis(data);
  } catch (error) {
    setDoseAnalysisError(error.message);
  }
}
async function loadPrediction(id) {
  if (!id) return;

  setStockBusy(true);
  setStockError("");
  setStockMessage("");
  setPrediction(null);

  try {
    const result = await request(
      `/patient/refill/${id}/prediction`
    );

    const data = result;

    setPrediction(data);
    setRemaining(
      data.remaining_quantity == null
        ? ""
        : String(data.remaining_quantity)
    );
    setDaily(
      data.daily_consumption == null
        ? ""
        : String(data.daily_consumption)
    );
    setUnits(
      data.units_per_dose == null
        ? ""
        : String(data.units_per_dose)
    );
  } catch (error) {
    setStockError(error.message);
  } finally {
    setStockBusy(false);
  }
}

  function selectMedication(id) {
    setMedicationId(id);
    setRemaining("");
    setDaily("");
    setUnits("");
    setPrediction(null);
    setStockError("");
    setStockMessage("");

    if (id) {
  loadPrediction(id);
  loadDoseAnalysis(id);
} else {
  setDoseAnalysis(null);
  setDoseAnalysisError("");
}
  }

async function saveStock(event) {
  event.preventDefault();
  if (!medicationId) return;

  setStockBusy(true);
  setStockError("");
  setStockMessage("");

  try {
    await request(
      `/patient/refill/${medicationId}/stock`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          remaining_quantity: Number(remaining),
          daily_consumption: Number(daily),
          units_per_dose:
            units === "" ? null : Number(units),
        }),
      }
    );

    await loadPrediction(medicationId);

    setStockMessage("Stock settings saved.");
  } catch (error) {
    setStockError(error.message);
  } finally {
    setStockBusy(false);
  }
}

  const panelStyle = {
    padding: "20px",
    border: "1px solid #d1d5db",
    borderRadius: "12px",
    marginBottom: "20px",
  };

  const formStyle = {
    display: "grid",
    gap: "12px",
    marginTop: "14px",
  };

  return (
    <section className="scan-import">
      <header className="scan-hero"><div><span>SMART PRESCRIPTION SCANNING</span><h2>Scan &amp; Import</h2><p>Upload a prescription or medicine label, extract its text, review the details, and add verified medicines.</p></div><div className="scan-icon" aria-hidden="true">⌗</div></header>
      {ocr && <p className="scan-success" role="status">✓ Text extracted. Review the medicine details before saving.</p>}
      {saveMessage && <p className="scan-success" role="status">✓ {saveMessage}</p>}
      {ocrError && <p className="scan-error" role="alert">{ocrError}</p>}
      <div className="scan-grid">
        <div className="scan-card"><h3>▧ &nbsp; Upload prescription</h3><p>Supported image files, maximum size 5 MB.</p>
          <form onSubmit={scanMedicine}>
            <label className="scan-upload" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); chooseFile(e.dataTransfer.files[0]); }}>
              {preview ? <img src={preview} alt="Selected medicine label"/> : <span>Upload or drag a medicine label here</span>}
              <input key={inputKey} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => chooseFile(e.target.files?.[0])}/>
            </label>
            {file && <div className="scan-file"><span>{file.name}</span><button type="button" disabled={ocrBusy} onClick={removeFile}>Remove</button></div>}
            <button className="scan-primary" type="submit" disabled={!file || ocrBusy}>{ocrBusy ? "Extracting text…" : "Extract prescription text"}</button>
          </form>
        </div>
        <div className="scan-card"><h3>⌗ &nbsp; Extracted prescription text</h3><p>Review and correct the extracted text.</p>
          <textarea
  aria-label="Extracted prescription text"
  value={ocr?.raw_text || ""}
  onChange={e => {
    const text = e.target.value;
    setOcr(o => ({ ...o, raw_text: text }));
  }}
  placeholder="Extracted text appears here…"
/>
          <p>OCR can contain errors. Verify against the original image.</p>
          {ocr?.medicine_candidates?.length > 0 && (
  <div style={{ marginTop: "16px" }}>
    <h4>Detected medicine candidates</h4>

    {ocr.medicine_candidates.map((medicine, index) => (
      <div
        key={index}
        style={{
          border: "1px solid #d1d5db",
          borderRadius: "8px",
          padding: "12px",
          marginBottom: "8px",
        }}
      >
        <p>
          <strong>Medicine:</strong>{" "}
          {medicine.medication_name}
        </p>

        <p>
          <strong>Strength:</strong>{" "}
          {medicine.strength}
        </p>

        <p>
          <strong>Frequency candidate:</strong>{" "}
          {medicine.frequency || "Not detected"}
        </p>

        <p>
          <strong>Source:</strong>{" "}
          {medicine.source_line}
        </p>
      </div>
    ))}

    <p>
      OCR suggestions may be incorrect. Verify against the
      original prescription before saving.
    </p>
  </div>
)}
          {ocr?.strength_candidates?.length > 0 && (
  <p>OCR strength candidates: {ocr.strength_candidates.join(", ")}</p>
)}

{ocr?.quantity_candidates?.length > 0 && (
  <p>OCR quantity candidates: {ocr.quantity_candidates.join(", ")}</p>
)}

{ocr?.frequency_candidates?.length > 0 && (
  <p>OCR frequency candidates: {ocr.frequency_candidates.join(", ")}</p>
)}

{ocr?.instruction_candidates?.length > 0 && (
  <p>OCR instruction candidates: {ocr.instruction_candidates.join(", ")}</p>
)}
        </div>
      </div>
      {draft && <div className="scan-card scan-verify"><h3>Verify medicine details</h3><p>Review and correct every field before adding this medicine.</p>
        <form onSubmit={saveMedicine}><div className="scan-file"><strong>Medicine {draftNumber}</strong><span>Review required</span></div><p>Source: {ocr.raw_text}</p>
          <div className="scan-grid">
            <label>Medicine name *<input required value={draft.name} onChange={e=>updateDraft("name",e.target.value)}/></label>
            <label>Strength *<input required value={draft.strength} onChange={e=>updateDraft("strength",e.target.value)}/></label>
            <label>Medicine form<select value={draft.form} onChange={e=>updateDraft("form",e.target.value)}><option value="">Select form</option>{["Tablet","Capsule","Syrup","Injection","Cream","Drops","Other"].map(v=><option key={v}>{v}</option>)}</select></label>
            <p>Current stock: configure below after saving (not total quantity).</p>
            <label>Prescribed frequency *<input required placeholder="Enter from prescription" value={draft.frequency} onChange={e=>updateDraft("frequency",e.target.value)}/></label>
            <label>Start date *<input required type="date" value={draft.start} onChange={e=>updateDraft("start",e.target.value)}/></label>
            <label>Health condition (optional)<input value={draft.condition} onChange={e=>updateDraft("condition",e.target.value)}/></label>
          </div>
          <label>Instructions (verify against prescription)<textarea value={draft.instructions} onChange={e=>updateDraft("instructions",e.target.value)}/></label>
          <p>Package text is not a prescription. Enter frequency and instructions only from a verified prescription. Available stock is configured separately below after saving.</p>
          <div className="scan-actions"><button type="button" onClick={showNextDraft} disabled={saveBusy}>Remove draft</button><button className="scan-primary" type="submit" disabled={saveBusy || !onCreateMedication}>{saveBusy ? "Saving…" : "Save medicine"}</button></div>
        </form>
      </div>}

      <div style={panelStyle}>
        <h3>Refill prediction</h3>

        <label>
          Select medication
          <select
            value={medicationId}
            onChange={(event) =>
              selectMedication(event.target.value)
            }
          >
            <option value="">Select medication</option>

            {medications
              .filter((medicine) =>
                medicine.is_active !== false
              )
              .map((medicine) => (
                <option
                  key={medicine.medication_id}
                  value={medicine.medication_id}
                >
                  {medicine.medication_name}
                </option>
              ))}
          </select>
        </label>
        <h4 style={{ marginTop: "20px", marginBottom: "10px" }}>
  Dosage Analysis
</h4>

{doseAnalysisError && (
  <p style={{ color: "red" }}>
    {doseAnalysisError}
  </p>
)}

{doseAnalysis && (
  <div>
    <p>
      Recorded doses: {doseAnalysis.recorded_doses}
    </p>

    <p>
      Taken: {doseAnalysis.taken}
    </p>

    <p>
      Missed: {doseAnalysis.missed}
    </p>

    <p>
      Skipped: {doseAnalysis.skipped}
    </p>

    <p>
      Adherence:{" "}
      {doseAnalysis.adherence_percentage !== null
        ? `${doseAnalysis.adherence_percentage}%`
        : "No recorded doses"}
    </p>
  </div>
)}

<hr />
        <form onSubmit={saveStock} style={formStyle}>
          <label>
            Remaining quantity
            <input
              type="number"
              min="0"
              max="2147483647"
              step="1"
              required
              value={remaining}
              onChange={(event) =>
                setRemaining(event.target.value)
              }
            />
          </label>

          <label>
            Estimated daily consumption (units/day)
            <input
              type="number"
              min="0.001"
              step="any"
              required
              value={daily}
              onChange={(event) =>
                setDaily(event.target.value)
              }
            />
          </label>

          <label>
            Units deducted per taken dose (optional)
            <input
              type="number"
              min="1"
              max="2147483647"
              step="1"
              value={units}
              onChange={(event) =>
                setUnits(event.target.value)
              }
            />
          </label>

          <button
            type="submit"
            disabled={!medicationId || stockBusy}
          >
            {stockBusy ? "Processing..." : "Save stock settings"}
          </button>
        </form>

        {stockError && <p role="alert">{stockError}</p>}
        {stockMessage && <p role="status">{stockMessage}</p>}

        {prediction?.status === "NOT_CONFIGURED" && (
          <p>Enter your current stock and daily consumption.</p>
        )}

        {prediction?.days_remaining != null && (
          <div aria-live="polite">
            <h4>Refill estimate</h4>

            <p>
  Days remaining:{" "}
  <strong>{prediction.days_remaining}</strong>
</p>

<div style={{
  marginTop: "16px",
  padding: "12px",
  border: "1px solid #e5e7eb",
  borderRadius: "10px"
}}>
  <h4>Estimated Stock Duration</h4>

  <div style={{
    display: "flex",
    justifyContent: "space-between"
  }}>
    <span>Days remaining</span>
    <strong>
  {prediction.days_remaining == null
    ? "Unavailable"
    : `${prediction.days_remaining} days`}
</strong>
  </div>

  <div style={{
    height: "14px",
    background: "#e5e7eb",
    borderRadius: "8px",
    marginTop: "10px",
    overflow: "hidden"
  }}>
    <div style={{
      height: "100%",
      width: `${
        Math.min(100, Math.max(0,
          Number(prediction.days_remaining || 0) / 30 * 100
        ))
      }%`,
      background:
        Number(prediction.days_remaining) <= 3
          ? "#ef4444"
          : Number(prediction.days_remaining) <= 7
          ? "#f59e0b"
          : "#22c55e",
      borderRadius: "8px"
    }} />
  </div>

  <small>Scale: 0–30 days</small>
</div>
            <p>
              Estimated runout:{" "}
              {prediction.estimated_runout_date}
            </p>

            <p>
              Recommended refill:{" "}
              {prediction.recommended_refill_date}
            </p>

            <p>
              Status:{" "}
              {prediction.status?.replaceAll("_", " ")}
            </p>

            {prediction.refill_alert && (
              <p role="status">
                Low stock — check your supply and arrange
                a refill if needed.
              </p>
            )}

            <small>
              Estimate assumes the entered daily consumption
              remains constant. Verify the result before making
              medication decisions.
            </small>
          </div>
        )}
      </div>
    </section>
  );
}