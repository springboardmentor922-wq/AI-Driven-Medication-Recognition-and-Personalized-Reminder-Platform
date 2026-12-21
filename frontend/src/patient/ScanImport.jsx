import ModuleHeader from "../components/ModuleHeader";
import { useRef, useState } from "react";
import {
  Upload,
  FileImage,
  ScanText,
  CheckCircle,
  AlertCircle,
  LoaderCircle,
  Pill,
  Trash2,
  RotateCcw,
  ExternalLink,
  Info,
} from "lucide-react";

const API_BASE =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

export default function ScanImport() {
  const fileInputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [extractedText, setExtractedText] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [detailsMedicineIndex, setDetailsMedicineIndex] = useState(null);
  const [medicineInfoByIndex, setMedicineInfoByIndex] = useState({});
  const [medicineInfoLoadingIndex, setMedicineInfoLoadingIndex] = useState(null);
  const [medicineInfoError, setMedicineInfoError] = useState("");

const emptyMedicine = (source = "manual") => ({
  name: "",
  strength: "",
  form: "",
  instructions: "",
  stock_quantity: 0,
  source_text: "",
  needs_review: true,
  saved: false,
  source,
});

const [medicines, setMedicines] = useState([]);

  const token = localStorage.getItem("pillsync_access");

  const updateMedicine = (index, e) => {
    setMedicineInfoByIndex((previous) => {
  const updated = { ...previous };
  delete updated[index];
  return updated;
});
  const { name, value } = e.target;

  setMedicines((previous) =>
    previous.map((item, i) =>
      i === index
        ? {
            ...item,
            [name]:
              name === "stock_quantity"
                ? Math.max(0, Number(value))
                : value,
          }
        : item
    )
  );
};
  
const handleViewMedicineDetails = async (index, forceRefresh = false) => {
  if (detailsMedicineIndex === index && !forceRefresh) {
    setDetailsMedicineIndex(null);
    return;
  }

  setDetailsMedicineIndex(index);
  setMedicineInfoError("");

  // Use cached information unless the user explicitly refreshes.
  if (medicineInfoByIndex[index] && !forceRefresh) {
    return;
  }

  if (!token) {
    setMedicineInfoError("Your session has expired. Please log in again.");
    return;
  }

  const medicine = medicines[index];

  if (!medicine?.name?.trim()) {
    setMedicineInfoError("Please enter a medicine name.");
    return;
  }

  setMedicineInfoLoadingIndex(index);

  try {
    const response = await fetch(
      `${API_BASE}/medicines/information/`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: medicine.name.trim(),
          strength: medicine.strength?.trim() || "",
          form: medicine.form || "",
        }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.detail ||
        data.error ||
        "Unable to retrieve medicine information. Please try again."
      );
    }

    if (!data || !data.identification_status) {
      throw new Error("The medicine information response was incomplete.");
    }

    setMedicineInfoByIndex((previous) => ({
      ...previous,
      [index]: data,
    }));

  } catch (err) {
    setMedicineInfoError(
      err.message === "Failed to fetch"
        ? "Network error. Check your internet connection and try again."
        : err.message || "Unable to retrieve medicine information."
    );
  } finally {
    setMedicineInfoLoadingIndex(null);
  }
};

  const handleFile = (selectedFile) => {
    setError("");
    setSuccess("");
    setExtractedText("");

    if (!selectedFile) return;

    if (!selectedFile.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      setError("Image size must be less than 5 MB.");
      return;
    }

    setFile(selectedFile);

    if (preview) {
      URL.revokeObjectURL(preview);
    }

    setPreview(URL.createObjectURL(selectedFile));
  };

  const extractText = async () => {
    if (!file) {
      setError("Please upload a prescription image first.");
      return;
    }

    if (!token) {
      setError("Your session has expired. Please log in again.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const formData = new FormData();
      formData.append("image", file);

      const response = await fetch(`${API_BASE}/ocr/extract/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to extract prescription text."
        );
      }

      setExtractedText(data.extracted_text || "");
      const extractedMedicines = Array.isArray(data.medicines)
  ? data.medicines
  : [];

setMedicines(
  extractedMedicines.map((item) => ({
    ...emptyMedicine("scan_import"),
    ...item,
    stock_quantity: 0,
    saved: false,
    needs_review: true,
    source: "scan_import",
  }))
);
      if (!data.extracted_text?.trim()) {
        setError(
          "No readable text was detected. Try a clearer image."
        );
      } else {
        setSuccess("Prescription text extracted successfully.");
      }
    } catch (err) {
      setError(err.message || "OCR processing failed.");
    } finally {
      setLoading(false);
    }
  };

const openMedicineSource = (medicine, source) => {
  const query = [
    medicine.name,
    medicine.strength,
    medicine.form,
  ]
    .filter(Boolean)
    .join(" ");

  const encodedQuery = encodeURIComponent(query);

  const sourceUrls = {
    "Tata 1mg": `https://www.google.com/search?q=${encodeURIComponent(
      `site:1mg.com ${query}`
    )}`,

    "PharmEasy": `https://www.google.com/search?q=${encodeURIComponent(
      `site:pharmeasy.in ${query}`
    )}`,

    "Apollo Pharmacy": `https://www.google.com/search?q=${encodeURIComponent(
      `site:apollopharmacy.in ${query}`
    )}`,

    "Truemeds": `https://www.google.com/search?q=${encodeURIComponent(
      `site:truemeds.in ${query}`
    )}`,

    "Drugs.com": `https://www.google.com/search?q=${encodeURIComponent(
      `site:drugs.com ${query}`
    )}`,

    "MedlinePlus": `https://www.google.com/search?q=${encodeURIComponent(
      `site:medlineplus.gov ${query}`
    )}`,
  };

  window.open(
    sourceUrls[source],
    "_blank",
    "noopener,noreferrer"
  );
};
const saveMedicine = async (index) => {
  setError("");
  setSuccess("");

  if (!token) {
    setError("Please log in again.");
    return;
  }

  const medicine = medicines[index];

  if (!medicine.name.trim()) {
    setError(`Medicine ${index + 1}: Medicine name is required.`);
    return;
  }

  setMedicines((previous) =>
    previous.map((item, i) =>
      i === index ? { ...item, saving: true } : item
    )
  );

  try {
    const response = await fetch(`${API_BASE}/medicines/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: medicine.name.trim(),
        strength: medicine.strength.trim(),
        form: medicine.form,
        instructions: medicine.instructions.trim(),
        stock_quantity: Number(medicine.stock_quantity),
        source:
          medicine.source === "scan_import" ? "scan_import" : "manual",
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail ||
        Object.values(data).flat().join(" ") ||
        "Unable to save medicine."
      );
    }

    setMedicines((previous) =>
      previous.map((item, i) =>
        i === index
          ? { ...item, saved: true, saving: false }
          : item
      )
    );

    setSuccess(`${medicine.name} added successfully.`);

  } catch (err) {
    setMedicines((previous) =>
      previous.map((item, i) =>
        i === index ? { ...item, saving: false } : item
      )
    );

    setError(err.message || "Medicine could not be saved.");
  }
};
const addManualMedicine = () => {
  setMedicines((previous) => [
    ...previous,
    emptyMedicine(),
  ]);
};

  const resetScan = () => {
    if (preview) URL.revokeObjectURL(preview);

    setFile(null);
    setPreview("");
    setExtractedText("");
    setError("");
    setSuccess("");
    setMedicines([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <section className="dashboard-content">
      <ModuleHeader
  badge="SMART PRESCRIPTION SCANNING"
  title="Scan & Import"
  description="Upload your prescription, extract its text, review the details, and add verified medicines."
  icon={ScanText}
/>

      {error && (
        <div className="scan-message scan-error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {success && (
        <div className="scan-message scan-success">
          <CheckCircle size={18} />
          {success}
        </div>
      )}

      <div className="scan-grid">
        <div className="dashboard-panel scan-panel">
          <div className="scan-section-heading">
            <FileImage size={21} />
            <div>
              <h2>Upload prescription</h2>
              <p>Supported image files, maximum size 5 MB.</p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          {!preview ? (
            <button
              type="button"
              className="scan-upload-area"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={34} />
              <strong>Choose prescription image</strong>
              <span>Click to browse your device</span>
              <small>PNG, JPG, JPEG</small>
            </button>
          ) : (
            <div className="scan-preview">
              <img src={preview} alt="Prescription preview" />
              <div className="scan-file-details">
                <span>{file?.name}</span>
                <button type="button" onClick={resetScan}>
                  <Trash2 size={16} />
                  Remove
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            className="primary-button scan-action"
            onClick={extractText}
            disabled={!file || loading}
          >
            {loading ? (
              <>
                <LoaderCircle className="spin" size={18} />
                Extracting text...
              </>
            ) : (
              <>
                <ScanText size={18} />
                Extract prescription text
              </>
            )}
          </button>
        </div>

        <div className="dashboard-panel scan-panel">
          <div className="scan-section-heading">
            <ScanText size={21} />
            <div>
              <h2>Extracted prescription text</h2>
              <p>Review and correct the extracted text.</p>
            </div>
          </div>

          <textarea
            className="scan-extracted-text"
            rows={12}
            placeholder="Extracted prescription text will appear here..."
            value={extractedText}
            onChange={(e) => setExtractedText(e.target.value)}
          />

          <p className="scan-hint">
            OCR results can contain errors. Always verify the
            prescription against the original image.
          </p>
        </div>
      </div>


<div className="dashboard-panel scan-form-panel">
  <div className="scan-section-heading">
    <Pill size={22} />
    <div>
      <h2>Verify medicine details</h2>
      <p>
        Review and correct each medicine before adding it
        to your medication list.
      </p>
    </div>
  </div>

  {medicines.length === 0 ? (
    <div className="scan-empty-medicines">
      <Pill size={30} />
      <p>
        No medicines identified yet. Upload a prescription
        and extract its text to populate this section.
      </p>
    </div>
  ) : (
    <div className="scan-medicine-list">
      {medicines.map((medicine, index) => (
        <div className="scan-medicine-card" key={index}>
          <div className="scan-medicine-heading">
  <div>
    <h3>Medicine {index + 1}</h3>

    {medicine.source_text && (
      <p>
        Prescription text: {medicine.source_text}
      </p>
    )}
  </div>

  <div className="scan-medicine-heading-actions">
    <button
      type="button"
      className="scan-view-details-button"
      onClick={() => handleViewMedicineDetails(index)}
      disabled={!medicine.name.trim()}
    >
      <Info size={16} />
      {detailsMedicineIndex === index
        ? "Hide Details"
        : "View Details"}
    </button>

    {medicine.saved ? (
      <span className="scan-saved-status">
        <CheckCircle size={16} />
        Saved
      </span>
    ) : (
      <span className="scan-review-status">
        Review required
      </span>
    )}
  </div>
</div>


{detailsMedicineIndex === index && (
  <div className="scan-medicine-details-panel">

  
<div className="scan-details-title">
  <div>
    <h4>Medicine Information</h4>
    <p>
      AI-generated information for{" "}
      <strong>{medicine.name}</strong>
      {medicine.strength && ` (${medicine.strength})`}
      {medicine.form && ` - ${medicine.form}`}
    </p>
  </div>

  <button
    type="button"
    className="scan-info-refresh-btn"
    onClick={() => handleViewMedicineDetails(index, true)}
    disabled={medicineInfoLoadingIndex === index}
    title="Refresh medicine information"
  >
    <RotateCcw
      size={16}
      className={medicineInfoLoadingIndex === index ? "spin" : ""}
    />
    <span>Refresh</span>
  </button>
</div>


    {medicineInfoLoadingIndex === index && (
      <div className="scan-info-loading">
        <LoaderCircle className="spin" size={24} />
        <p>Generating medicine information...</p>
        <span>Please wait while Gemini processes your request.</span>
      </div>
    )}

    
{medicineInfoError && detailsMedicineIndex === index && (
  <div className="scan-message scan-error">
    <AlertCircle size={17} />

    <div>
      <p>{medicineInfoError}</p>

      <button
        type="button"
        className="scan-info-retry-btn"
        onClick={() => handleViewMedicineDetails(index, true)}
        disabled={medicineInfoLoadingIndex === index}
      >
        <RotateCcw size={15} />
        Try Again
      </button>
    </div>
  </div>
)}


    {medicineInfoByIndex[index] && (
      <>
        {medicineInfoByIndex[index].identification_status !== "identified" ? (
          <div className="scan-info-warning">
            <AlertCircle size={20} />
            <div>
              <strong>Medicine identification uncertain</strong>
              <p>
                We could not confidently identify this medicine.
                Please verify its exact name and formulation with
                your prescription or pharmacist.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="scan-info-identity">
              <span>Identified medicine</span>
              <h3>{medicineInfoByIndex[index].medicine_name}</h3>

              <p>
                <strong>Active ingredient:</strong>{" "}
                {medicineInfoByIndex[index].active_ingredient || "Not available"}
              </p>

              <p>
                <strong>Strength and formulation:</strong>{" "}
                {medicineInfoByIndex[index].strength_and_form || "Not available"}
              </p>
            </div>

            {[
              {
                title: "General Uses",
                icon: "💊",
                value: medicineInfoByIndex[index].general_uses,
              },
              {
                title: "Common Side Effects",
                icon: "⚕️",
                value: medicineInfoByIndex[index].common_side_effects,
              },
              {
                title: "Precautions",
                icon: "🛡️",
                value: medicineInfoByIndex[index].precautions,
              },
              {
                title: "Serious Warnings",
                icon: "⚠️",
                value: medicineInfoByIndex[index].serious_warnings,
              },
              {
                title: "Known Interactions",
                icon: "🔄",
                value: medicineInfoByIndex[index].known_interactions,
              },
            ].map((section) => (
              <div className="scan-info-section" key={section.title}>
                <h5>
                  <span>{section.icon}</span>
                  {section.title}
                </h5>

                {Array.isArray(section.value) && section.value.length > 0 ? (
                  <ul>
                    {section.value.map((item, itemIndex) => (
                      <li key={itemIndex}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p>Information not available.</p>
                )}
              </div>
            ))}

            {medicineInfoByIndex[index].additional_information && (
              <div className="scan-info-section">
                <h5>Additional Information</h5>
                <p>
                  {medicineInfoByIndex[index].additional_information}
                </p>
              </div>
            )}
          </>
        )}

        <div className="scan-info-disclaimer">
          <AlertCircle size={18} />
          <p>
            {medicineInfoByIndex[index].disclaimer ||
              "AI-generated information. Verify all medicine details with a qualified healthcare professional."}
          </p>
        </div>

<div className="scan-info-external-sources">

  <div className="scan-info-external-heading">
    <div>
      <h4>Verify Medicine Information</h4>
      <p>
        Cross-check the medicine details using external pharmacy
        and medical reference platforms.
      </p>
    </div>
    <ExternalLink size={20} />
  </div>

  <div className="scan-details-source-grid">
    {[
      "Tata 1mg",
      "PharmEasy",
      "Apollo Pharmacy",
      "Truemeds",
      "Drugs.com",
      "MedlinePlus",
    ].map((source) => (
      <button
        key={source}
        type="button"
        className="scan-source-btn"
        onClick={() => openMedicineSource(medicine, source)}
      >
        <span>{source}</span>
        <ExternalLink size={14} />
      </button>
    ))}
  </div>

  <p className="scan-info-source-note">
    External platforms are independent sources. Always check that
    the active ingredient, strength and formulation match your medicine.
  </p>

</div>

      </>
    )}

  </div>
)}


          <div className="scan-form-grid">
            <label>
              Medicine name *
              <input
                name="name"
                value={medicine.name}
                onChange={(e) => updateMedicine(index, e)}
                placeholder="Enter medicine name"
                maxLength={160}
                required
                disabled={medicine.saved}
              />
            </label>

            <label>
              Strength
              <input
                name="strength"
                value={medicine.strength}
                onChange={(e) => updateMedicine(index, e)}
                placeholder="e.g. 500 mg"
                maxLength={80}
                disabled={medicine.saved}
              />
            </label>

            <label>
              Medicine form
              <select
                name="form"
                value={medicine.form}
                onChange={(e) => updateMedicine(index, e)}
                disabled={medicine.saved}
              >
                <option value="">Select form</option>
                <option value="Tablet">Tablet</option>
                <option value="Capsule">Capsule</option>
                <option value="Syrup">Syrup</option>
                <option value="Injection">Injection</option>
                <option value="Drops">Drops</option>
                <option value="Cream">Cream</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <label>
              Available stock
              <input
                type="number"
                name="stock_quantity"
                min="0"
                value={medicine.stock_quantity}
                onChange={(e) => updateMedicine(index, e)}
                disabled={medicine.saved}
              />
            </label>

            <label className="scan-full-width">
              Instructions
              <textarea
                name="instructions"
                rows={3}
                value={medicine.instructions}
                onChange={(e) => updateMedicine(index, e)}
                placeholder="Verify dosage and instructions against the original prescription"
                disabled={medicine.saved}
              />
            </label>
          </div>

          <div className="scan-form-actions">
            {!medicine.saved && (
              <>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() =>
                    setMedicines((previous) =>
                      previous.filter((_, i) => i !== index)
                    )
                  }
                >
                  <Trash2 size={16} />
                  Remove
                </button>

                <button
                  type="button"
                  className="primary-button"
                  disabled={medicine.saving}
                  onClick={() => saveMedicine(index)}
                >
                  {medicine.saving
                    ? "Saving..."
                    : "Save medicine"}
                </button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  )}

  <div className="scan-form-actions">
    <button
      type="button"
      className="secondary-button"
      onClick={addManualMedicine}
    >
      <Pill size={17} />
      Add medicine manually
    </button>
  </div>
</div>

    </section>
  );
}
