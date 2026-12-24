from typing import List, Optional, Tuple
import httpx
from backend.app.schemas.capstone import DrugInteractionItem

# Curated bidirectional Drug-Drug interaction pairs (lowercase canonical keys)
DRUG_DRUG_RULES: List[Tuple[str, str, str, str, str]] = [
    (
        "warfarin", "aspirin", "HIGH",
        "Significantly increased risk of severe gastrointestinal or systemic bleeding.",
        "Avoid concurrent OTC aspirin unless explicitly co-prescribed; monitor INR closely.",
    ),
    (
        "warfarin", "ibuprofen", "HIGH",
        "NSAIDs amplify anticoagulant effect and heighten bleeding risk.",
        "Use acetaminophen/paracetamol alternative only after consulting physician.",
    ),
    (
        "lisinopril", "ibuprofen", "MODERATE",
        "NSAIDs may reduce ACE-inhibitor blood pressure lowering efficacy and strain kidneys.",
        "Monitor blood pressure and renal function; minimize chronic NSAID use.",
    ),
    (
        "losartan", "ibuprofen", "MODERATE",
        "NSAIDs can blunt antihypertensive benefit and impair renal perfusion.",
        "Monitor BP and avoid frequent NSAID co-administration.",
    ),
    (
        "lisinopril", "potassium", "HIGH",
        "Combined ACE inhibitor and potassium supplement can trigger hyperkalemia.",
        "Check serum potassium regularly and review supplements with clinician.",
    ),
    (
        "amlodipine", "atorvastatin", "MODERATE",
        "Amlodipine can mildly elevate atorvastatin systemic exposure via CYP3A4 competition.",
        "Watch for muscle aches/weakness; keep atorvastatin dose within clinician limits.",
    ),
    (
        "clarithromycin", "atorvastatin", "HIGH",
        "Strong CYP3A4 inhibition markedly increases statin levels and myopathy/rhabdomyolysis risk.",
        "Temporarily pause or substitute statin under physician supervision during antibiotic course.",
    ),
    (
        "metformin", "furosemide", "MODERATE",
        "Loop diuretics can affect renal clearance and alter blood glucose control.",
        "Monitor fasting blood glucose and renal hydration closely.",
    ),
    (
        "aspirin", "clopidogrel", "MODERATE",
        "Dual antiplatelet therapy raises bruising and bleeding probability.",
        "Confirm dual therapy duration with cardiologist; report black stools or unusual bruising.",
    ),
    (
        "levothyroxine", "omeprazole", "MODERATE",
        "Proton-pump inhibitors reduce gastric acidity needed for optimal levothyroxine absorption.",
        "Take levothyroxine on an empty stomach at least 60 minutes before omeprazole.",
    ),
    (
        "levothyroxine", "calcium", "MODERATE",
        "Calcium binds levothyroxine in the gut and lowers thyroid hormone absorption.",
        "Separate levothyroxine and calcium/multivitamin doses by at least 4 hours.",
    ),
    (
        "ciprofloxacin", "calcium", "MODERATE",
        "Divalent cations chelate fluoroquinolone antibiotics, reducing antimicrobial potency.",
        "Take ciprofloxacin 2 hours before or 6 hours after calcium/iron supplements.",
    ),
    (
        "digoxin", "furosemide", "HIGH",
        "Furosemide-induced hypokalemia increases susceptibility to digoxin toxicity.",
        "Monitor serum potassium, heart rate, and signs of nausea/visual changes.",
    ),
    (
        "metformin", "ciprofloxacin", "MODERATE",
        "Fluoroquinolones can trigger unpredictable hypo- or hyperglycemia in diabetic patients.",
        "Check blood glucose more frequently while completing antibiotic therapy.",
    ),
]

# Curated Food/Beverage-Drug interaction rules
FOOD_DRUG_RULES = {
    "atorvastatin": (
        "Grapefruit / Grapefruit Juice", "MODERATE",
        "Grapefruit inhibits intestinal CYP3A4, elevating atorvastatin blood levels and muscle side effects.",
        "Avoid large amounts of grapefruit or grapefruit juice.",
    ),
    "levothyroxine": (
        "Coffee, Soy, Dairy & High-Fiber Breakfast", "MODERATE",
        "Food, coffee, and calcium-rich milk sharply reduce thyroid hormone absorption.",
        "Take with plain water 30-60 minutes before breakfast or coffee.",
    ),
    "metformin": (
        "Excessive Alcohol", "HIGH",
        "Alcohol potentiates lactic acidosis risk and erratic blood sugar drops when taking metformin.",
        "Limit alcohol intake and always take metformin with or after meals to reduce GI upset.",
    ),
    "warfarin": (
        "Sudden Changes in Vitamin-K Greens (Spinach, Kale)", "HIGH",
        "Sharp swings in dietary Vitamin K antagonize warfarin and destabilize INR.",
        "Keep leafy green vegetable intake consistent day-to-day rather than bingeing or eliminating.",
    ),
    "ciprofloxacin": (
        "Dairy Milk, Yogurt & Fortified Juices", "MODERATE",
        "Dietary calcium chelates ciprofloxacin and lowers antibiotic absorption.",
        "Take with plain water 2 hours apart from dairy products.",
    ),
    "lisinopril": (
        "High-Potassium Salt Substitutes & Bananas", "MODERATE",
        "ACE inhibitors retain potassium; potassium-chloride salt substitutes increase hyperkalemia risk.",
        "Avoid potassium-based salt substitutes unless advised by your doctor.",
    ),
    "amoxicillin": (
        "Heavy Acidic Citrus (minor) / Probiotics", "LOW",
        "Well absorbed with or without food, though taking after a light meal eases stomach discomfort.",
        "Complete full antibiotic course; space probiotic yogurt 2 hours apart.",
    ),
    "kefuclav": (
        "High-Fat Meals & Alcohol", "LOW",
        "Amoxicillin/clavulanate is best taken at the start of a meal to enhance clavulanate absorption and prevent GI upset.",
        "Take right before or with a light meal and avoid alcohol.",
    ),
}


def _normalize_name(name: str) -> str:
    n = (name or "").lower().strip()
    # Match known base molecule token even if salt/XR suffix is present (e.g. "Metformin XR")
    for token in n.replace("-", " ").replace("/", " ").split():
        if len(token) >= 4:
            return token
    return n


def _match_rule_key(med_name: str, candidate_key: str) -> bool:
    low = (med_name or "").lower()
    return candidate_key in low or _normalize_name(med_name) == candidate_key


def _query_openfda_warning(drug_name: str) -> Optional[str]:
    """Optional non-blocking check against openFDA drug labeling API for drug interaction warnings."""
    token = _normalize_name(drug_name)
    if not token:
        return None
    try:
        url = "https://api.fda.gov/drug/label.json"
        with httpx.Client(timeout=3.0) as client:
            resp = client.get(url, params={"search": f"openfda.generic_name:{token}", "limit": 1})
            if resp.status_code == 200:
                results = resp.json().get("results") or []
                if results:
                    inter = results[0].get("drug_interactions") or results[0].get("warnings") or []
                    if inter and isinstance(inter, list):
                        snippet = str(inter[0]).strip().replace("\n", " ")
                        return snippet[:220] + ("..." if len(snippet) > 220 else "")
    except Exception:
        return None
    return None


def analyze_medication_safety(
    med_names: List[str],
    *,
    check_openfda: bool = False,
) -> tuple[List[DrugInteractionItem], List[DrugInteractionItem], str, str]:
    """
    Evaluate Drug-Drug and Food-Drug contraindications across a medication list.
    Returns (drug_drug, food_drug, overall_risk, openfda_status).
    """
    clean_names = []
    seen = set()
    for m in med_names:
        m_clean = (m or "").strip()
        if m_clean and m_clean.lower() not in seen:
            seen.add(m_clean.lower())
            clean_names.append(m_clean)

    drug_drug: List[DrugInteractionItem] = []
    food_drug: List[DrugInteractionItem] = []
    seen_dd = set()

    # Check pairwise Drug-Drug rules
    for i in range(len(clean_names)):
        for j in range(i + 1, len(clean_names)):
            m1, m2 = clean_names[i], clean_names[j]
            for k1, k2, sev, eff, rec in DRUG_DRUG_RULES:
                matched = (_match_rule_key(m1, k1) and _match_rule_key(m2, k2)) or (
                    _match_rule_key(m1, k2) and _match_rule_key(m2, k1)
                )
                if matched:
                    pair_key = tuple(sorted([m1.lower(), m2.lower()]) + [eff])
                    if pair_key not in seen_dd:
                        seen_dd.add(pair_key)
                        drug_drug.append(
                            DrugInteractionItem(
                                interaction_type="DRUG_DRUG",
                                severity=sev,
                                primary_drug=m1,
                                interacting_with=m2,
                                clinical_effect=eff,
                                recommendation=rec,
                                source="PillSync Clinical Interaction KB",
                            )
                        )

    # Check Food-Drug rules
    for med in clean_names:
        for food_key, (food_label, sev, eff, rec) in FOOD_DRUG_RULES.items():
            if _match_rule_key(med, food_key):
                food_drug.append(
                    DrugInteractionItem(
                        interaction_type="FOOD_DRUG",
                        severity=sev,
                        primary_drug=med,
                        interacting_with=food_label,
                        clinical_effect=eff,
                        recommendation=rec,
                        source="PillSync Dietary Safety KB",
                    )
                )

    openfda_status = "offline_verified"
    if check_openfda and clean_names:
        fda_hit = _query_openfda_warning(clean_names[0])
        if fda_hit:
            openfda_status = "openfda_connected"
            food_drug.append(
                DrugInteractionItem(
                    interaction_type="FOOD_DRUG",
                    severity="LOW",
                    primary_drug=clean_names[0],
                    interacting_with="openFDA Drug Label Reference",
                    clinical_effect=fda_hit,
                    recommendation="Review full official FDA label guidance with pharmacist if needed.",
                    source="openFDA Drug Label API",
                )
            )
        else:
            openfda_status = "openfda_unavailable_using_kb"

    all_items = drug_drug + food_drug
    if any(x.severity == "HIGH" for x in all_items):
        overall = "HIGH"
    elif any(x.severity == "MODERATE" for x in all_items):
        overall = "MODERATE"
    else:
        overall = "LOW"

    return drug_drug, food_drug, overall, openfda_status
