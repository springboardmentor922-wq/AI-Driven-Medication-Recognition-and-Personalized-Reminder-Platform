
import { useEffect, useRef, useState } from "react";
import {
  Upload,
  FileText,
  Trash2,
  RefreshCw,
  ScanLine,
  Image as ImageIcon,
  X,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  Sparkles,
  FileCheck2,
  AlertCircle,
  Pill,
  Save,
  AlertTriangle,
} from "lucide-react";

import api from "../services/api";
import "./PrescriptionOCR.css";

// ==========================================
// MEDICINE DETECTION FROM OCR TEXT
// ==========================================

function detectMedicines(text) {
  if (!text || !text.trim()) return [];

  const lines = text
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) =>
      line
        .replace(/[|]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean);

  const detected = [];

  const strengthRegex =
    /\b\d+(?:\.\d+)?\s*(?:mcg|μg|mg|g|ml|mL|IU|units?)(?:\s*\/\s*\d+(?:\.\d+)?\s*(?:ml|mL))?\b/i;

  const instructionRegex =
    /\b(take|tablet|capsule|syrup|once|twice|daily|morning|evening|night|after food|before food|times a day|with food|before meals|after meals)\b/i;

  const excludedRegex =
    /\b(patient|doctor|hospital|date|age|gender|address|phone|registration|diagnosis|signature|prescription|pharmacy|department|clinic|follow.?up)\b/i;

  const cleanName = (value) =>
    value
      .replace(/^[\s\d#.)\]}[:;,\-|]+/, "")
      .replace(/^[^A-Za-z]+/, "")
      .replace(/[\s:;,.]+$/, "")
      .trim();

  const isPossibleName = (value) => {
    if (!value || value.length < 2 || value.length > 70) return false;
    if (excludedRegex.test(value)) return false;
    if (instructionRegex.test(value)) return false;
    if (strengthRegex.test(value)) return false;
    if (/^\d+$/.test(value)) return false;
    if (/^[^A-Za-z]+$/.test(value)) return false;

    return true;
  };

  const addMedicine = (name, dosage, instructions, index) => {
    const cleanedName = cleanName(name);

    if (!isPossibleName(cleanedName)) return;

    const normalizedName = cleanedName.toLowerCase();

    if (
      detected.some(
        (item) => item.name.toLowerCase() === normalizedName
      )
    ) {
      return;
    }

    let medicineType = "Other";
    const lowerInstructions = instructions.toLowerCase();

    if (/capsule/i.test(lowerInstructions)) {
      medicineType = "Capsule";
    } else if (/tablet/i.test(lowerInstructions)) {
      medicineType = "Tablet";
    } else if (/syrup|suspension/i.test(lowerInstructions)) {
      medicineType = "Syrup";
    } else if (/injection/i.test(lowerInstructions)) {
      medicineType = "Injection";
    } else if (/drops/i.test(lowerInstructions)) {
      medicineType = "Drops";
    }

    // Do not guess frequency or units per dose.
    detected.push({
      localId: `${Date.now()}-${index}-${detected.length}`,
      name: cleanedName,
      dosage: dosage || "",
      medicine_type: medicineType,
      quantity: "0",
      units_per_dose: "",
      frequency: "",
      instructions,
      disease: "",
      expiry_date: "",
      selected: true,
      saved: false,
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (excludedRegex.test(line)) continue;

    const strengthMatch = line.match(strengthRegex);

    let name = "";
    let dosage = "";

    if (strengthMatch) {
      dosage = strengthMatch[0].replace(/\s+/g, " ").trim();

      // Format: MedicineName 500 mg
      name = cleanName(line.substring(0, strengthMatch.index));

      // Format:
      // MedicineName
      // 500 mg
      if (!name && i > 0) {
        const previousLine = lines[i - 1];

        if (
          !excludedRegex.test(previousLine) &&
          !instructionRegex.test(previousLine) &&
          !strengthRegex.test(previousLine)
        ) {
          name = cleanName(previousLine);
        }
      }
    } else {
      // Format:
      // 1. MedicineName
      // 500 mg
      const nextLine = lines[i + 1] || "";
      const nextStrength = nextLine.match(strengthRegex);

      if (
        nextStrength &&
        !instructionRegex.test(line) &&
        !excludedRegex.test(line)
      ) {
        name = cleanName(line);
        dosage = nextStrength[0].replace(/\s+/g, " ").trim();
      }

      // Also recognize numbered entries without a visible strength.
      // These are possible matches and must be reviewed manually.
      if (!name) {
        const numberedMatch = line.match(
          /^\s*(?:\d{1,2}[.)]|[-•*])\s*(.+)$/
        );

        if (numberedMatch) {
          const candidate = cleanName(numberedMatch[1]);

          if (isPossibleName(candidate)) {
            name = candidate;
          }
        }
      }
    }

    if (!isPossibleName(name)) continue;

    // Gather nearby instructions without crossing another medicine entry.
    const instructionLines = [];

    for (
      let j = i + 1;
      j < Math.min(i + 4, lines.length);
      j++
    ) {
      const nextLine = lines[j];

      if (strengthRegex.test(nextLine)) break;

      if (/^\s*(?:\d{1,2}[.)]|[-•*])\s*/.test(nextLine)) {
        break;
      }

      if (excludedRegex.test(nextLine)) break;

      if (
        instructionRegex.test(nextLine) ||
        /^(?:after|before|with)\s+(?:food|meal)/i.test(nextLine)
      ) {
        instructionLines.push(nextLine);
      }
    }

    addMedicine(
      name,
      dosage,
      instructionLines.join(" "),
      i
    );
  }

  return detected;
}

// ==========================================
// COMPONENT
// ==========================================

function PrescriptionOCR() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingMedicines, setSavingMedicines] = useState(false);
  const [dragging, setDragging] = useState(false);

  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [detectedMedicines, setDetectedMedicines] = useState([]);

  const inputRef = useRef(null);

  // ==========================================
  // IMAGE PREVIEW
  // ==========================================

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  // ==========================================
  // LOAD HISTORY
  // ==========================================

  const loadHistory = async () => {
    setLoading(true);

    try {
      const response = await api.get("/ocr/history");

      setHistory(
        Array.isArray(response.data) ? response.data : []
      );
    } catch (err) {
      setError(
        typeof err.response?.data?.detail === "string"
          ? err.response.data.detail
          : "Unable to load prescription history."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  // ==========================================
  // FILE VALIDATION
  // ==========================================

  const validateFile = (selectedFile) => {
    if (!selectedFile) return false;

    const extension = selectedFile.name
      .split(".")
      .pop()
      .toLowerCase();

    const allowedExtensions = [
      "png",
      "jpg",
      "jpeg",
      "webp",
      "jfif",
    ];

    const allowedTypes = [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/jfif",
      "image/pjpeg",
      "",
    ];

    if (!allowedExtensions.includes(extension)) {
      setError(
        "Please select a PNG, JPG, JPEG, WEBP or JFIF image."
      );
      return false;
    }

    if (!allowedTypes.includes(selectedFile.type)) {
      setError("Unsupported image format.");
      return false;
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      setError("File size must not exceed 5 MB.");
      return false;
    }

    if (selectedFile.size === 0) {
      setError("The selected file is empty.");
      return false;
    }

    setError("");
    setSuccess("");
    setResult(null);
    setDetectedMedicines([]);
    setFile(selectedFile);

    return true;
  };

  const handleFileChange = (event) => {
    const selectedFile = event.target.files?.[0];

    if (selectedFile) {
      validateFile(selectedFile);
    }

    event.target.value = "";
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);

    const droppedFile = event.dataTransfer.files?.[0];

    if (droppedFile) {
      validateFile(droppedFile);
    }
  };

  const removeFile = () => {
    setFile(null);
    setResult(null);
    setDetectedMedicines([]);
    setError("");
  };

  // ==========================================
  // UPLOAD AND EXTRACT TEXT
  // ==========================================

  const handleUpload = async (event) => {
    event.preventDefault();

    if (!file) {
      setError("Please select a prescription image first.");
      return;
    }

    setUploading(true);
    setError("");
    setSuccess("");
    setResult(null);
    setDetectedMedicines([]);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await api.post(
        "/ocr/upload",
        formData
      );

      setResult(response.data);

      const extractedText = response.data.extracted_text || "";
      const medicines = detectMedicines(extractedText);

      setDetectedMedicines(medicines);
      setFile(null);

      if (medicines.length === 0) {
        setError(
          "No possible medicine entries were detected. Please review the extracted text manually."
        );
      }

      await loadHistory();
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Prescription upload failed. Please try again."
      );
    } finally {
      setUploading(false);
    }
  };

  // ==========================================
  // EDIT DETECTED MEDICINE
  // ==========================================

  const updateMedicine = (localId, field, value) => {
    setDetectedMedicines((previous) =>
      previous.map((medicine) =>
        medicine.localId === localId
          ? { ...medicine, [field]: value }
          : medicine
      )
    );
  };

  const toggleMedicine = (localId) => {
    setDetectedMedicines((previous) =>
      previous.map((medicine) =>
        medicine.localId === localId
          ? { ...medicine, selected: !medicine.selected }
          : medicine
      )
    );
  };

  // ==========================================
  // SAVE SELECTED MEDICINES
  // ==========================================

  const saveSelectedMedicines = async () => {
    const selected = detectedMedicines.filter(
      (medicine) => medicine.selected && !medicine.saved
    );

    if (selected.length === 0) {
      setError("Please select at least one unsaved medicine.");
      return;
    }

    const invalidMedicine = selected.find(
      (medicine) =>
        !medicine.name.trim() ||
        !medicine.dosage.trim() ||
        !Number.isFinite(Number(medicine.quantity)) ||
        Number(medicine.quantity) < 0 ||
        medicine.units_per_dose === "" ||
        !Number.isFinite(Number(medicine.units_per_dose)) ||
        Number(medicine.units_per_dose) <= 0 ||
        medicine.frequency === "" ||
        !Number.isInteger(Number(medicine.frequency)) ||
        Number(medicine.frequency) < 1 ||
        !medicine.medicine_type ||
        medicine.medicine_type === "Other"
    );

    if (invalidMedicine) {
      setError(
        `Please review and complete all required fields for ${invalidMedicine.name || "the medicine"}. Verify the information against the original prescription before saving.`
      );
      return;
    }

    setSavingMedicines(true);
    setError("");
    setSuccess("");

    let savedCount = 0;

    try {
      for (const medicine of selected) {
        const payload = {
          name: medicine.name.trim(),
          dosage: medicine.dosage.trim(),
          medicine_type: medicine.medicine_type,
          quantity: Number(medicine.quantity),
          units_per_dose: Number(medicine.units_per_dose),
          frequency: Number(medicine.frequency),
          instructions: medicine.instructions || "",
          disease: medicine.disease || "",
          expiry_date: medicine.expiry_date || null,
        };

        await api.post("/medicines/", payload);

        savedCount++;

        setDetectedMedicines((previous) =>
          previous.map((item) =>
            item.localId === medicine.localId
              ? { ...item, saved: true }
              : item
          )
        );
      }

      setSuccess(
        `${savedCount} medicine(s) added successfully to My Medicines!`
      );
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? `${savedCount} medicine(s) saved. Remaining medicines could not be saved: ${detail}`
          : `${savedCount} medicine(s) saved. An error occurred while saving the remaining medicines.`
      );
    } finally {
      setSavingMedicines(false);
    }
  };

  // ==========================================
  // DELETE PRESCRIPTION
  // ==========================================

  const deletePrescription = async (id) => {
    if (!window.confirm("Delete this prescription record?")) {
      return;
    }

    try {
      await api.delete(`/ocr/${id}`);
      await loadHistory();
    } catch (err) {
      setError("Unable to delete prescription.");
    }
  };

  // ==========================================
  // HELPERS
  // ==========================================

  const formatFileSize = (bytes) => {
    return bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const selectedCount = detectedMedicines.filter(
    (medicine) => medicine.selected && !medicine.saved
  ).length;

  // ==========================================
  // MEDICINE CARD STYLES
  // ==========================================

  const fieldStyle = {
    width: "100%",
    padding: "10px 12px",
    border: "1px solid #dce5e5",
    borderRadius: "8px",
    background: "#ffffff",
    color: "#183238",
    fontSize: "14px",
    boxSizing: "border-box",
    outlineColor: "#299b91",
  };

  const labelStyle = {
    display: "block",
    fontSize: "12px",
    fontWeight: 600,
    color: "#52666a",
    marginBottom: "6px",
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="ocr-page">

      <div className="ocr-topbar">
        <div>
          <div className="ocr-breadcrumb">
            Workspace <span>/</span> Prescription Studio
          </div>

          <h1>Prescription Studio</h1>

          <p>
            Convert prescription images into readable digital text.
          </p>
        </div>

        <div className="ocr-top-icon">
          <ScanLine size={29} />
        </div>
      </div>

      <section className="ocr-hero">
        <div className="ocr-hero-content">
          <div className="ocr-ai-label">
            <Sparkles size={14} />
            PRESCRIPTION TEXT EXTRACTION
          </div>

          <h2>Your prescriptions, made easier to read.</h2>

          <p>
            Upload a prescription image and let PillSync extract
            its written information into a digital format.
          </p>

          <div className="ocr-hero-points">
            <span><CheckCircle2 size={15} /> Easy upload</span>
            <span><CheckCircle2 size={15} /> Text extraction</span>
            <span><CheckCircle2 size={15} /> Add medicines</span>
          </div>
        </div>

        <div className="ocr-hero-art">
          <div className="ocr-art-circle">
            <FileCheck2 size={65} strokeWidth={1.3} />
            <span className="ocr-art-spark spark-one">✦</span>
            <span className="ocr-art-spark spark-two">✧</span>
          </div>
        </div>
      </section>

      {error && (
        <div className="ocr-error">
          <AlertCircle size={19} />
          <span>{error}</span>

          <button
            type="button"
            onClick={() => setError("")}
          >
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "14px 16px",
            background: "#e9f8f1",
            border: "1px solid #b9e8ce",
            borderRadius: "10px",
            color: "#167348",
            marginBottom: "20px",
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={20} />
          {success}
        </div>
      )}

      <div className="ocr-section-heading">
        <div>
          <h2>Upload prescription</h2>
          <p>Choose an image to begin text extraction.</p>
        </div>

        <span className="ocr-step-label">STEP 01</span>
      </div>

      <form onSubmit={handleUpload}>
        <section className="ocr-workspace">
          <div
            className={`ocr-dropzone ${dragging ? "dragging" : ""} ${file ? "has-file" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => {
              if (!uploading) inputRef.current?.click();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (
                (event.key === "Enter" || event.key === " ") &&
                !uploading
              ) {
                event.preventDefault();
                inputRef.current?.click();
              }
            }}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.jfif,image/png,image/jpeg,image/webp,image/jfif"
              onChange={handleFileChange}
              hidden
              disabled={uploading}
            />

            {file && previewUrl ? (
              <div className="ocr-preview-wrapper">
                <img
                  src={previewUrl}
                  alt="Selected prescription preview"
                  className="ocr-preview-image"
                />

                {uploading && (
                  <div className="ocr-scanning-overlay">
                    <div className="ocr-scan-line" />
                    <ScanLine size={35} />
                    <strong>Scanning prescription...</strong>
                    <span>Extracting readable text</span>
                  </div>
                )}

                {!uploading && (
                  <button
                    type="button"
                    className="ocr-remove-file"
                    onClick={(event) => {
                      event.stopPropagation();
                      removeFile();
                    }}
                    aria-label="Remove selected image"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
            ) : (
              <div className="ocr-upload-prompt">
                <div className="ocr-upload-icon">
                  <Upload size={29} />
                </div>

                <h3>Drop your prescription here</h3>

                <p>
                  Drag and drop your image or browse your files
                </p>

                <span className="ocr-browse-button">
                  <ImageIcon size={16} />
                  Browse files
                </span>
              </div>
            )}
          </div>

          <div className="ocr-upload-footer">
            {file ? (
              <div className="ocr-selected-file">
                <div className="ocr-selected-icon">
                  <FileText size={20} />
                </div>

                <div className="ocr-selected-details">
                  <strong>{file.name}</strong>
                  <span>
                    {formatFileSize(file.size)} · Ready to process
                  </span>
                </div>

                <CheckCircle2
                  size={19}
                  className="ocr-file-check"
                />
              </div>
            ) : (
              <div className="ocr-format-info">
                <ShieldCheck size={19} />
                <span>
                  Supported: PNG, JPG, JPEG, WEBP, JFIF · Maximum 5 MB
                </span>
              </div>
            )}

            <button
              className="ocr-process-button"
              type="submit"
              disabled={!file || uploading}
            >
              {uploading ? (
                <>
                  <RefreshCw size={17} className="ocr-spin" />
                  Extracting...
                </>
              ) : (
                <>
                  <ScanLine size={18} />
                  Extract prescription text
                </>
              )}
            </button>
          </div>
        </section>
      </form>

      {/* OCR RESULT */}

      {result && (
        <section className="ocr-result-card">
          <div className="ocr-result-heading">
            <div className="ocr-result-title-icon">
              <CheckCircle2 size={23} />
            </div>

            <div>
              <h2>Extraction completed</h2>
              <p>
                {result.message || "Prescription text extracted."}
              </p>
            </div>

            <span className="ocr-success-label">Completed</span>
          </div>

          <div className="ocr-warning">
            <AlertTriangle size={19} />

            <div>
              <strong>Important: Verify extracted information</strong>
              <p>
                OCR may misread medicine names, strengths and
                instructions. Check every detail against the original
                prescription. Do not rely on automatically detected
                values as medical instructions.
              </p>
            </div>
          </div>

          <div className="ocr-extracted-content">
            <div className="ocr-extracted-header">
              <span>
                <FileText size={17} />
                Extracted text
              </span>

              <span>OCR RESULT</span>
            </div>

            <pre>
              {result.extracted_text || "No text could be extracted."}
            </pre>
          </div>
        </section>
      )}

      {/* DETECTED MEDICINES */}

      {result && detectedMedicines.length > 0 && (
        <section
          style={{
            marginTop: "28px",
            padding: "22px",
            background: "#ffffff",
            border: "1px solid #e1ebea",
            borderRadius: "14px",
            boxShadow: "0 4px 18px rgba(20,60,60,0.04)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "10px",
            }}
          >
            <div>
              <h2
                style={{
                  margin: 0,
                  color: "#183238",
                  fontSize: "21px",
                }}
              >
                <Pill
                  size={21}
                  style={{
                    display: "inline",
                    verticalAlign: "middle",
                    marginRight: "8px",
                  }}
                />
                Detected medicines
              </h2>

              <p style={{ color: "#718184", fontSize: "13px" }}>
                Review and edit the possible matches before saving.
              </p>
            </div>

            <span
              style={{
                background: "#eaf6f4",
                color: "#247e76",
                borderRadius: "20px",
                padding: "7px 13px",
                fontSize: "13px",
                fontWeight: 600,
              }}
            >
              {detectedMedicines.length} possible matches
            </span>
          </div>

          <div
            style={{
              background: "#fff8e9",
              border: "1px solid #f2dfb5",
              padding: "12px",
              borderRadius: "9px",
              marginBottom: "20px",
              color: "#805c1e",
              fontSize: "13px",
              lineHeight: 1.6,
            }}
          >
            <AlertTriangle
              size={16}
              style={{
                display: "inline",
                verticalAlign: "middle",
                marginRight: "7px",
              }}
            />

            These are unverified text matches, not medical instructions.
            Check every field against the original with a qualified
            adult or healthcare professional. Missing values must be
            entered only after verification.
          </div>

          <div style={{ display: "grid", gap: "16px" }}>
            {detectedMedicines.map((medicine, index) => (
              <div
                key={medicine.localId}
                style={{
                  border: medicine.saved
                    ? "1px solid #a9dfc1"
                    : "1px solid #e0e9e8",
                  borderRadius: "12px",
                  padding: "17px",
                  background: medicine.saved ? "#f2fbf6" : "#fbfdfd",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "12px",
                    marginBottom: "17px",
                  }}
                >
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      cursor: medicine.saved ? "default" : "pointer",
                      fontWeight: 700,
                      color: "#183238",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={medicine.selected}
                      disabled={medicine.saved || savingMedicines}
                      onChange={() => toggleMedicine(medicine.localId)}
                      style={{
                        width: "17px",
                        height: "17px",
                        accentColor: "#299b91",
                      }}
                    />

                    <Pill size={19} color="#299b91" />

                    Medicine {index + 1}
                  </label>

                  {medicine.saved && (
                    <span
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "5px",
                        color: "#16834d",
                        fontSize: "12px",
                        fontWeight: 700,
                      }}
                    >
                      <CheckCircle2 size={16} />
                      Added to My Medicines
                    </span>
                  )}

                  {!medicine.saved && !medicine.selected && (
                    <span
                      style={{
                        color: "#8a999b",
                        fontSize: "12px",
                      }}
                    >
                      Not selected
                    </span>
                  )}
                </div>

                <fieldset
                  disabled={medicine.saved || savingMedicines}
                  style={{
                    border: 0,
                    padding: 0,
                    margin: 0,
                    opacity: medicine.selected || medicine.saved ? 1 : 0.5,
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                      gap: "13px",
                    }}
                  >
                    <div>
                      <label style={labelStyle}>Medicine name *</label>
                      <input
                        style={fieldStyle}
                        value={medicine.name}
                        onChange={(e) =>
                          updateMedicine(
                            medicine.localId,
                            "name",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>Strength / Dosage *</label>
                      <input
                        style={fieldStyle}
                        value={medicine.dosage}
                        onChange={(e) =>
                          updateMedicine(
                            medicine.localId,
                            "dosage",
                            e.target.value
                          )
                        }
                        placeholder="Enter verified information"
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>Medicine type *</label>
                      <select
                        style={fieldStyle}
                        value={medicine.medicine_type}
                        onChange={(e) =>
                          updateMedicine(
                            medicine.localId,
                            "medicine_type",
                            e.target.value
                          )
                        }
                      >
                        <option value="Other">Select verified type</option>
                        <option>Tablet</option>
                        <option>Capsule</option>
                        <option>Syrup</option>
                        <option>Injection</option>
                        <option>Drops</option>
                      </select>
                    </div>

                    <div>
                      <label style={labelStyle}>Current stock quantity *</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        style={fieldStyle}
                        value={medicine.quantity}
                        onChange={(e) =>
                          updateMedicine(
                            medicine.localId,
                            "quantity",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>Units per dose *</label>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        style={fieldStyle}
                        value={medicine.units_per_dose}
                        onChange={(e) =>
                          updateMedicine(
                            medicine.localId,
                            "units_per_dose",
                            e.target.value
                          )
                        }
                        placeholder="Enter verified value"
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>Frequency (times per day) *</label>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        step="1"
                        style={fieldStyle}
                        value={medicine.frequency}
                        onChange={(e) =>
                          updateMedicine(
                            medicine.localId,
                            "frequency",
                            e.target.value
                          )
                        }
                        placeholder="Enter verified value"
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>Expiry date (optional)</label>
                      <input
                        type="date"
                        style={fieldStyle}
                        value={medicine.expiry_date}
                        onChange={(e) =>
                          updateMedicine(
                            medicine.localId,
                            "expiry_date",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>Disease (optional)</label>
                      <input
                        style={fieldStyle}
                        value={medicine.disease}
                        onChange={(e) =>
                          updateMedicine(
                            medicine.localId,
                            "disease",
                            e.target.value
                          )
                        }
                        placeholder="Optional"
                      />
                    </div>
                  </div>

                  <div style={{ marginTop: "14px" }}>
                    <label style={labelStyle}>
                      Instructions from prescription
                    </label>

                    <textarea
                      style={{
                        ...fieldStyle,
                        minHeight: "75px",
                        resize: "vertical",
                      }}
                      value={medicine.instructions}
                      onChange={(e) =>
                        updateMedicine(
                          medicine.localId,
                          "instructions",
                          e.target.value
                        )
                      }
                      placeholder="Review the extracted text and enter verified instructions"
                    />
                  </div>
                </fieldset>
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              marginTop: "22px",
            }}
          >
            <span style={{ color: "#617477", fontSize: "13px" }}>
              {selectedCount} unsaved medicine(s) selected
            </span>

            <button
              type="button"
              onClick={saveSelectedMedicines}
              disabled={savingMedicines || selectedCount === 0}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "9px",
                border: "none",
                borderRadius: "9px",
                padding: "13px 21px",
                background:
                  savingMedicines || selectedCount === 0
                    ? "#a6c5c1"
                    : "#218f84",
                color: "#ffffff",
                fontWeight: 700,
                fontSize: "14px",
                cursor:
                  savingMedicines || selectedCount === 0
                    ? "not-allowed"
                    : "pointer",
              }}
            >
              {savingMedicines ? (
                <>
                  <RefreshCw size={17} className="ocr-spin" />
                  Saving medicines...
                </>
              ) : (
                <>
                  <Save size={17} />
                  Add selected medicines
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* PRESCRIPTION HISTORY */}

      <section className="ocr-history-section">
        <div className="ocr-section-heading">
          <div>
            <h2>Recent prescriptions</h2>
            <p>
              View and manage your previously uploaded records.
            </p>
          </div>

          <button
            className="ocr-refresh-button"
            onClick={loadHistory}
            type="button"
            disabled={loading}
          >
            <RefreshCw
              size={16}
              className={loading ? "ocr-spin" : ""}
            />
            Refresh
          </button>
        </div>

        <div className="ocr-history-card">
          {loading ? (
            <div className="ocr-history-empty">
              <RefreshCw size={25} className="ocr-spin" />
              <p>Loading prescription history...</p>
            </div>
          ) : history.length === 0 ? (
            <div className="ocr-history-empty">
              <div className="ocr-empty-icon">
                <FileText size={30} />
              </div>

              <h3>No prescriptions yet</h3>
              <p>
                Your uploaded prescription records will appear here.
              </p>
            </div>
          ) : (
            <div className="ocr-history-list">
              {history.map((item) => (
                <div className="ocr-history-item" key={item.id}>
                  <div className="ocr-history-file-icon">
                    <FileText size={23} />
                  </div>

                  <div className="ocr-history-info">
                    <strong>Prescription #{item.id}</strong>

                    <div className="ocr-history-meta">
                      <span>
                        <Clock3 size={13} />

                        {item.uploaded_at
                          ? new Date(item.uploaded_at).toLocaleString()
                          : item.created_at
                            ? new Date(item.created_at).toLocaleString()
                            : "Date unavailable"}
                      </span>
                    </div>

                    <p className="ocr-extracted-preview">
                      {item.extracted_text || "No extracted text"}
                    </p>
                  </div>

                  <span className="ocr-history-status">
                    <CheckCircle2 size={14} />
                    Saved
                  </span>

                  <button
                    className="ocr-delete-button"
                    type="button"
                    onClick={() => deletePrescription(item.id)}
                    title="Delete prescription"
                    aria-label={`Delete prescription ${item.id}`}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default PrescriptionOCR;
