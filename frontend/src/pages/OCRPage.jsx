import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import { loadAccessiblePatients } from "../api/patients";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";

const maxUploadBytes = 5 * 1024 * 1024;
const allowedTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/tiff"]);
const allowedExtensions = new Set(["png", "jpg", "jpeg", "webp", "tif", "tiff"]);
const emptyForm = {
  name: "",
  dosage: "",
  quantity: "",
  stock_unit: "tablet",
  disease: "",
  frequency: "",
  description: "",
};

export default function OCRPage() {
  const { user } = useAuth();
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [draft, setDraft] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== "function") {
      setPreviewUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    let active = true;
    loadAccessiblePatients(user)
      .then((options) => {
        if (active) {
          setPatients(options);
          if (options.length) setPatientId(String(options[0].id));
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.detail || "Patient list could not load.");
      });
    return () => {
      active = false;
    };
  }, [user.id, user.role, user.full_name]);

  function chooseFile(candidate) {
    if (!candidate) return;
    const extension = candidate.name.split(".").pop()?.toLowerCase();
    if (!allowedTypes.has(candidate.type) && !allowedExtensions.has(extension)) {
      setError("Choose a PNG, JPG, WEBP, or TIFF image.");
      return;
    }
    if (candidate.size > maxUploadBytes) {
      setError("This image exceeds the 5 MB upload limit.");
      return;
    }
    setError("");
    setMessage("");
    setDraft(null);
    setConfirmed(false);
    setFile(candidate);
  }

  async function recognize(event) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError("");
    setDraft(null);
    setUploadProgress(0);
    const body = new FormData();
    body.append("image", file);
    try {
      const { data } = await api.post("/medicines/recognize", body, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            setUploadProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100));
          }
        },
      });
      setDraft(data);
      setForm({
        ...emptyForm,
        name: data.suggested_name || "",
        dosage: data.suggested_dosage || "",
        description: data.extracted_text || "",
      });
      setUploadProgress(100);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Text recognition failed.");
    } finally {
      setBusy(false);
      setUploadProgress(null);
    }
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const description = [
        form.frequency.trim() ? `Frequency / schedule notes: ${form.frequency.trim()}` : "",
        form.description.trim(),
      ].filter(Boolean).join("\n\n");
      await api.post("/medicines", {
        name: form.name,
        dosage: form.dosage,
        quantity: Number(form.quantity),
        stock_unit: form.stock_unit,
        disease: form.disease || null,
        description: description || null,
        source: "ocr",
        ocr_text: draft.extracted_text,
        details_confirmed_by_user: true,
        ...(user.role === "patient" ? {} : { patient_id: Number(patientId) }),
      });
      setMessage("Reviewed medicine details saved.");
      setDraft(null);
      setFile(null);
      setConfirmed(false);
      setForm(emptyForm);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Medicine could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  function cancelReview() {
    setDraft(null);
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setConfirmed(false);
    setForm(emptyForm);
    setError("");
    setMessage("");
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">LABEL SCAN</p>
          <h1>Medicine image recognition</h1>
          <p className="intro">Scan a medicine or prescription image, then review every detail before saving.</p>
        </div>
      </div>
      {message && (
        <p className="success-message" role="status">
          {message} <Link to="/medicines">Open medicines</Link> · <Link to="/schedules">Set a schedule</Link>
        </p>
      )}
      <div className="content-grid">
        <form className="panel form-stack" onSubmit={recognize}>
          <div className="form-panel-heading">
            <span className="section-icon"><Icon name="scan" size={19} /></span>
            <div><p className="eyebrow">IMAGE TO DRAFT</p><h2>Upload a medicine or prescription</h2></div>
          </div>
          {user.role !== "patient" && (
            <label>
              Patient
              <select required value={patientId} onChange={(event) => setPatientId(event.target.value)}>
                {patients.map((patient) => (
                  <option value={patient.id} key={patient.id}>{patient.full_name}</option>
                ))}
              </select>
            </label>
          )}
          <label
            className={`upload-field${dragging ? " upload-field-dragging" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              chooseFile(event.dataTransfer.files?.[0]);
            }}
          >
            {previewUrl ? (
              <img className="ocr-image-preview" src={previewUrl} alt="Selected medicine or prescription image preview" />
            ) : <span className="upload-icon"><Icon name="upload" size={21} /></span>}
            <strong>{file?.name || "Drop an image here or browse files"}</strong>
            <span>PNG, JPG, WEBP or TIFF · maximum 5 MB</span>
            <input
              aria-label="Medicine image"
              className="file-input"
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/tiff"
              onChange={(event) => chooseFile(event.target.files?.[0])}
              required={!file}
            />
          </label>
          {file && (
            <div className="ocr-file-actions">
              <span>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MB</span>
              <div>
                <button type="button" className="text-button" onClick={() => fileInputRef.current?.click()}>Replace image</button>
                <button
                  type="button"
                  className="text-button danger-text"
                  onClick={() => {
                    if (fileInputRef.current) fileInputRef.current.value = "";
                    setFile(null);
                  }}
                >
                  Remove image
                </button>
              </div>
            </div>
          )}
          <p className="form-hint">Images are validated and processed by the OCR service; they are not saved as medicine records.</p>
          {busy && uploadProgress !== null && (
            <div className="ocr-upload-progress" aria-live="polite">
              <span>Uploading image… {uploadProgress}%</span>
              <progress max="100" value={uploadProgress} aria-label="Image upload progress" />
            </div>
          )}
          {error && <p className="error-message" role="alert">{error}</p>}
          <button className="button-primary" disabled={!file || busy}>{busy ? "Scanning image…" : "Scan Medicine"}</button>
        </form>
        <section className="panel">
          <p className="eyebrow">SAFETY FIRST</p>
          <h2>OCR can be wrong</h2>
          <p className="intro">
            OCR output is not verified medical information and is never a prescription.
            Check the original package and follow your clinician’s directions.
          </p>
          <p className="form-hint">Tesseract provides recognized text and name/dosage suggestions where detected. Enter quantity and frequency yourself if they are not clear in the scan.</p>
          {draft && (
            <div className="ocr-result">
              <h3>Extracted text</h3>
              <pre>{draft.extracted_text || "No text was recognized."}</pre>
              <p>{draft.instructions}</p>
            </div>
          )}
        </section>
      </div>
      {draft && (
        <form className="panel form-stack ocr-review" onSubmit={save}>
          <div>
            <p className="eyebrow">REVIEW REQUIRED</p>
            <h2>Correct and save medicine details</h2>
          </div>
          <div className="form-two-columns">
            <label>Medicine name<input required maxLength="160" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label>Dosage text<input required maxLength="120" value={form.dosage} onChange={(event) => setForm({ ...form, dosage: event.target.value })} /></label>
            <label>Quantity<input required type="number" min="0" step="0.01" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></label>
            <label>Stock unit<input required value={form.stock_unit} onChange={(event) => setForm({ ...form, stock_unit: event.target.value })} /></label>
            <label>Frequency / schedule notes<input maxLength="160" placeholder="Enter as shown on the prescription" value={form.frequency} onChange={(event) => setForm({ ...form, frequency: event.target.value })} /></label>
          </div>
          <label>Disease or condition<input maxLength="160" value={form.disease} onChange={(event) => setForm({ ...form, disease: event.target.value })} /></label>
          <label>Prescription details<textarea maxLength="4000" rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <label className="consent-check">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} required />
            I reviewed and corrected these details against the medicine packaging.
          </label>
          {error && <p className="error-message" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" className="button-secondary" disabled={busy} onClick={cancelReview}>Cancel scan</button>
            <button className="button-primary" disabled={busy || !confirmed}>Save reviewed details</button>
          </div>
        </form>
      )}
    </section>
  );
}
