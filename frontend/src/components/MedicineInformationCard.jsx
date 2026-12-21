
import { useState } from "react";

import {
  Search,
  ExternalLink,
  Info,
  ChevronDown,
  AlertTriangle,
  BookOpen,
} from "lucide-react";

const MEDICINE_SOURCES = [
  {
    name: "Tata 1mg",
    domain: "1mg.com",
    description: "Medicine details and health information",
  },
  {
    name: "Apollo Pharmacy",
    domain: "apollopharmacy.in",
    description: "Medicine catalogue and pharmacy information",
  },
  {
    name: "PharmEasy",
    domain: "pharmeasy.in",
    description: "Medicine catalogue and product information",
  },
  {
    name: "Truemeds",
    domain: "truemeds.in",
    description: "Medicine details and alternatives",
  },
  {
    name: "Drugs.com",
    domain: "drugs.com",
    description: "Drug information, uses and safety details",
  },
];

const CONDITION_INFORMATION = {
  fever: {
    label: "Fever",
    category: "Symptom relief",
    medicines: ["Paracetamol"],
    note: "Paracetamol is commonly used for fever and discomfort. Fever can have many causes, so persistent or severe fever needs medical assessment.",
    caution: "Check other medicines for paracetamol to avoid accidentally taking duplicate ingredients.",
  },

  cough: {
    label: "Cough",
    category: "Symptom relief",
    medicines: ["Dextromethorphan", "Guaifenesin"],
    note: "Dextromethorphan is used in some cough-suppressant products, while guaifenesin is an expectorant used in selected formulations. Their suitability depends on the type and cause of cough.",
    caution: "A persistent cough, breathing difficulty, chest pain or coughing blood needs medical assessment.",
  },

  cold: {
    label: "Common cold",
    category: "Symptom relief",
    medicines: [
      "Paracetamol",
      "Saline nasal spray",
      "Xylometazoline",
    ],
    note: "Saline products can help with nasal symptoms. Some people use decongestants for a blocked nose. Paracetamol is used for associated aches or fever.",
    caution: "Decongestants such as xylometazoline are not suitable for everyone. People with high blood pressure, diabetes or certain other conditions should seek pharmacist or clinician advice.",
  },

  joint: {
    label: "Joint pain",
    category: "Pain management",
    medicines: ["Paracetamol", "Topical diclofenac"],
    note: "These are examples of pain-relief ingredients used in some circumstances. The appropriate treatment depends on the cause of joint pain.",
    caution: "Anti-inflammatory medicines such as diclofenac may be unsuitable for people with kidney, stomach or cardiovascular problems. Persistent swelling or severe pain needs assessment.",
  },

  headache: {
    label: "Headache",
    category: "Pain management",
    medicines: ["Paracetamol", "Ibuprofen"],
    note: "These are commonly used pain-relief ingredients. The cause, severity and pattern of headache matter when selecting treatment.",
    caution: "A sudden extremely severe headache, neurological symptoms, confusion or headache after a head injury requires urgent medical assessment.",
  },

  migraine: {
    label: "Migraine",
    category: "Acute and preventive treatment",
    medicines: ["Paracetamol", "Ibuprofen", "Sumatriptan"],
    note: "Paracetamol and ibuprofen are examples of pain-relief medicines used for some migraine attacks. Sumatriptan belongs to the triptan class and requires appropriate clinical assessment.",
    caution: "Migraine treatment depends on attack frequency, other health conditions and contraindications. Frequent painkiller use can worsen headache patterns.",
  },

  syncope: {
    label: "Syncope (fainting)",
    category: "Medical assessment",
    medicines: [],
    note: "Syncope is a symptom, not a disease. There is no universal medicine for fainting. Treatment depends on identifying its underlying cause.",
    caution: "Fainting needs medical assessment. Chest pain, abnormal heartbeat, difficulty speaking, incomplete recovery or fainting during exercise requires urgent medical attention.",
  },

  vomiting: {
    label: "Vomiting",
    category: "Hydration and symptom management",
    medicines: [
      "Oral Rehydration Solution (ORS)",
      "Ondansetron (clinician-selected)",
    ],
    note: "ORS helps replace fluids and electrolytes. Antiemetics such as ondansetron may be used in selected situations following clinical assessment.",
    caution: "Repeated vomiting, inability to retain fluids, blood in vomit or signs of dehydration require medical attention.",
  },

  diabetes: {
    label: "Diabetes",
    category: "Long-term glucose management",
    medicines: ["Metformin", "Empagliflozin", "Insulin"],
    note: "These are examples of diabetes therapies. Treatment differs by diabetes type, glucose levels, kidney function and other medical conditions.",
    caution: "Diabetes medicines must be prescribed and monitored. Never start, stop or change insulin or other diabetes medication based on this educational list.",
  },

  hypertension: {
    label: "High blood pressure",
    category: "Blood pressure management",
    medicines: [
      "Amlodipine",
      "Losartan",
      "Enalapril",
      "Hydrochlorothiazide",
    ],
    note: "These are examples from different antihypertensive medicine classes. Selection depends on age, blood pressure, kidney function, pregnancy status and other conditions.",
    caution: "Blood pressure medicines require individual prescribing and monitoring. Do not change an existing prescription without consulting your clinician.",
  },

  typhoid: {
    label: "Typhoid",
    category: "Clinician-directed infection treatment",
    medicines: [],
    note: "Typhoid requires medical diagnosis and antibiotic treatment selected by a clinician. Antibiotic resistance and diagnostic findings affect the choice of treatment.",
    caution: "Do not self-medicate with antibiotics. Suspected typhoid requires prompt medical evaluation.",
  },

  diarrhea: {
    label: "Diarrhea",
    category: "Hydration and symptom management",
    medicines: [
      "Oral Rehydration Solution (ORS)",
      "Zinc (in appropriate clinical settings)",
      "Loperamide (selected cases)",
    ],
    note: "ORS helps replace lost fluids and electrolytes. Loperamide may be appropriate in selected cases, but not for every cause or patient.",
    caution: "Blood in stool, high fever, severe abdominal pain or dehydration needs medical assessment. Loperamide is not suitable for everyone, including young children.",
  },
};

export default function MedicineInformationCard() {
  const [medicineName, setMedicineName] = useState("");
  const [selectedCondition, setSelectedCondition] = useState("");
  const [error, setError] = useState("");

  const condition = selectedCondition
    ? CONDITION_INFORMATION[selectedCondition]
    : null;

  function searchMedicine(source, queryOverride) {
    const query = (queryOverride || medicineName).trim();

    if (!query) {
      setError("Enter a medicine name or select a condition first.");
      return;
    }

    setError("");

    const searchQuery = `site:${source.domain} ${query}`;

    const searchUrl =
      `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`;

    window.open(searchUrl, "_blank", "noopener,noreferrer");
  }

  function searchConditionMedicines(source) {
    if (!condition) return;

    const query = condition.medicines.length
      ? `${condition.label} ${condition.medicines.join(" ")}`
      : condition.label;

    searchMedicine(source, query);
  }

  return (
    <section
      className="dashboard-panel medicine-information-card"
      data-tour="medicine-information"
    >
      <div className="medicine-information-heading">
        <div>
          <span className="eyebrow">MEDICINE REFERENCE</span>
          <h2>Medicine Information</h2>
          <p>
            Explore educational medicine information and trusted
            external references.
          </p>
        </div>

        <div className="medicine-information-icon">
          <Search size={21} />
        </div>
      </div>

      {/* MEDICINE SEARCH */}
      <form
        className="medicine-information-search"
        data-tour="medicine-search"
        onSubmit={(e) => {
          e.preventDefault();

          if (!medicineName.trim()) {
            setError("Please enter a medicine name first.");
          } else {
            searchMedicine(MEDICINE_SOURCES[0]);
          }
        }}
      >
        <div className="medicine-information-input-wrapper">
          <Search size={19} />

          <input
            type="text"
            value={medicineName}
            onChange={(e) => {
              setMedicineName(e.target.value);
              setError("");
            }}
            placeholder="Enter medicine name, e.g. Paracetamol 500 mg"
            aria-label="Medicine name"
          />
        </div>

        <button
          type="submit"
          className="medicine-information-search-button"
          disabled={!medicineName.trim()}
        >
          <Search size={17} />
          Search
        </button>
      </form>

      {/* CONDITION DROPDOWN */}
      <div
        className="condition-information-section"
        data-tour="condition-information"
      >
        <div className="condition-information-heading">
          <BookOpen size={19} />

          <div>
            <h3>Common Conditions</h3>
            <p>
              Explore educational information about commonly used
              treatment ingredients.
            </p>
          </div>
        </div>

        <div className="condition-select-wrapper">
          <select
            value={selectedCondition}
            onChange={(e) => {
              setSelectedCondition(e.target.value);
              setError("");
            }}
            aria-label="Select a common condition"
            className="condition-information-select"
          >
            <option value="">Select a condition</option>

            {Object.entries(CONDITION_INFORMATION).map(
              ([key, item]) => (
                <option key={key} value={key}>
                  {item.label}
                </option>
              )
            )}
          </select>

          <ChevronDown size={18} />
        </div>

        {condition && (
          <div className="condition-information-result">
            <div className="condition-result-heading">
              <div>
                <span className="eyebrow">
                  EDUCATIONAL REFERENCE
                </span>

                <h3>{condition.label}</h3>

                <span className="condition-category">
                  {condition.category}
                </span>
              </div>
            </div>

            <div className="condition-medicine-list">
              <strong>Medicine information / examples</strong>

              {condition.medicines.length > 0 ? (
                <ul>
                  {condition.medicines.map((medicine) => (
                    <li key={medicine}>{medicine}</li>
                  ))}
                </ul>
              ) : (
                <p>
                  No general medicine list is provided for this
                  condition. Medical evaluation is necessary.
                </p>
              )}
            </div>

            <div className="condition-result-description">
              <Info size={17} />
              <p>{condition.note}</p>
            </div>

            <div className="condition-result-warning">
              <AlertTriangle size={17} />
              <p>{condition.caution}</p>
            </div>

            <p className="condition-search-label">
              Explore this information on an external source:
            </p>

            <div className="condition-search-buttons">
              {MEDICINE_SOURCES.map((source) => (
                <button
                  type="button"
                  key={source.name}
                  onClick={() => searchConditionMedicines(source)}
                >
                  {source.name}
                  <ExternalLink size={14} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* TRUSTED SOURCES */}
      <div
        className="medicine-information-sources"
        data-tour="medicine-sources"
      >
        <h3>Search trusted sources</h3>

        <div className="medicine-source-list">
          {MEDICINE_SOURCES.map((source) => (
            <button
              type="button"
              className="medicine-source-button"
              key={source.name}
              onClick={() =>
                searchMedicine(
                  source,
                  medicineName.trim() ||
                    condition?.label ||
                    ""
                )
              }
              disabled={!medicineName.trim() && !condition}
            >
              <span className="medicine-source-text">
                <strong>{source.name}</strong>
                <small>{source.description}</small>
              </span>

              <ExternalLink size={17} />
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p
          className="medicine-information-error"
          role="alert"
        >
          {error}
        </p>
      )}

      <div className="medicine-information-note">
        <Info size={17} />

        <p>
          This section is for educational reference only. Medicine
          examples are not prescriptions or treatment recommendations.
          Always consult a qualified healthcare professional before
          starting, stopping or changing medication.
        </p>
      </div>
    </section>
  );
}
