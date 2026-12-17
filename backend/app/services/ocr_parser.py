import base64
import difflib
import io
import json
import re
from typing import List, Optional, Tuple
import httpx
from pypdf import PdfReader
from backend.app.schemas.ocr_refill import ExtractedMedicineItem


# Clinical drug knowledge base for accurate disease category, form, and condition tagging
KNOWN_DRUGS = {
    "metformin": ("Diabetes", "Type 2 Diabetes", "Tablet", "After Meal"),
    "glimepiride": ("Diabetes", "Type 2 Diabetes", "Tablet", "Before Meal"),
    "glipizide": ("Diabetes", "Type 2 Diabetes", "Tablet", "Before Meal"),
    "insulin": ("Diabetes", "Diabetes Mellitus", "Injection", "Before Meal"),
    "amlodipine": ("Blood Pressure", "Hypertension", "Tablet", "After Meal"),
    "lisinopril": ("Blood Pressure", "Hypertension", "Tablet", "Before Meal"),
    "losartan": ("Blood Pressure", "Hypertension", "Tablet", "After Meal"),
    "telmisartan": ("Blood Pressure", "Hypertension", "Tablet", "Before Meal"),
    "atenolol": ("Blood Pressure", "Hypertension", "Tablet", "After Meal"),
    "atorvastatin": ("Heart Health", "Cholesterol / Lipid Control", "Tablet", "After Meal"),
    "rosuvastatin": ("Heart Health", "Cholesterol / Lipid Control", "Tablet", "After Meal"),
    "aspirin": ("Heart Health", "Cardiovascular Protection", "Tablet", "After Meal"),
    "clopidogrel": ("Heart Health", "Cardiovascular Care", "Tablet", "After Meal"),
    "levothyroxine": ("Thyroid", "Hypothyroidism", "Tablet", "Before Meal"),
    "thyroxine": ("Thyroid", "Hypothyroidism", "Tablet", "Before Meal"),
    "amoxicillin": ("Antibiotics", "Bacterial Infection", "Capsule", "After Meal"),
    "kefuclav": ("Antibiotics", "Infection", "Tablet", "After Meal"),
    "augmentin": ("Antibiotics", "Infection", "Tablet", "After Meal"),
    "azithromycin": ("Antibiotics", "Bacterial Infection", "Tablet", "After Meal"),
    "cefpodoxime": ("Antibiotics", "Bacterial Infection", "Tablet", "After Meal"),
    "cepodem": ("Antibiotics", "Bacterial Infection", "Tablet", "After Meal"),
    "ofloxacin": ("Antibiotics", "Bacterial Infection", "Tablet", "After Meal"),
    "ciprofloxacin": ("Antibiotics", "Bacterial Infection", "Tablet", "After Meal"),
    "vitamin d3": ("Vitamins", "Vitamin D Deficiency", "Capsule", "With Food"),
    "vitamin d": ("Vitamins", "Vitamin D Deficiency", "Capsule", "With Food"),
    "vitamin b12": ("Vitamins", "Vitamin B12 Supplement", "Tablet", "After Meal"),
    "calcium": ("Vitamins", "Bone Health", "Tablet", "After Meal"),
    "omeprazole": ("General", "Acid Reflux / GERD", "Capsule", "Before Meal"),
    "pantoprazole": ("General", "Gastritis / Acidity", "Tablet", "Before Meal"),
    "rantac": ("General", "Acidity / Gastritis", "Tablet", "Before Meal"),
    "paracetamol": ("General", "Fever / Pain Relief", "Tablet", "After Meal"),
    "dolo": ("General", "Fever / Pain Relief", "Tablet", "After Meal"),
    "calpol": ("General", "Fever / Pain Relief", "Tablet", "After Meal"),
    "acetaminophen": ("General", "Fever / Pain Relief", "Tablet", "After Meal"),
    "ibuprofen": ("General", "Pain / Inflammation", "Tablet", "After Meal"),
    "cetirizine": ("General", "Allergy Relief", "Tablet", "After Meal"),
    "montelukast": ("General", "Respiratory / Allergy", "Tablet", "After Meal"),
    "salbutamol": ("General", "Asthma / Bronchodilator", "Inhaler", "With Food"),
}


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    """Extract readable text from an uploaded prescription PDF using pypdf."""
    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
        pages_text = []
        for page in reader.pages:
            txt = page.extract_text() or ""
            if txt.strip():
                pages_text.append(txt)
        return "\n".join(pages_text).strip()
    except Exception:
        return ""


def _infer_frequency_and_times(text_lower: str) -> Tuple[str, List[str]]:
    """Map clinical shorthand and phrases (OD/BD/TID/1-0-1/Twice daily) to standard frequency and schedule times."""
    # Pattern like 1-0-1, 1-1-1, 1-0-0, 0-0-1
    pattern_match = re.search(r"\b([01])\s*[-/]\s*([01])\s*[-/]\s*([01])\b", text_lower)
    if pattern_match:
        m, a, n = pattern_match.groups()
        times = []
        if m == "1":
            times.append("08:00")
        if a == "1":
            times.append("14:00")
        if n == "1":
            times.append("20:00" if (m == "1" and a == "0") else "21:00")
        if not times:
            times = ["08:00"]
        count = len(times)
        freq = {1: "Once daily", 2: "Twice daily", 3: "Three times daily"}.get(count, "Once daily")
        return freq, times

    if any(k in text_lower for k in ["three times", "3 times", "thrice", "tid", "t.i.d", "8 hour", "8hour", "q8h", "|||"]):
        return "Three times daily", ["08:00", "14:00", "21:00"]
    if any(k in text_lower for k in ["twice", "2 times", "two times", "bd", "b.d", "bid", "b.i.d", "12 hour", "q12h", "morning and night", "am and pm", "||"]):
        return "Twice daily", ["08:00", "20:00"]
    if any(k in text_lower for k in ["bedtime", "night only", "hs", "h.s", "at night", "before sleep"]):
        return "Once daily", ["21:00"]
    if any(k in text_lower for k in ["afternoon", "2:00 pm", "14:00", "lunch"]):
        return "Once daily", ["14:00"]
    if any(k in text_lower for k in ["once daily", "once a day", "1 time", "od", "o.d", "qd", "daily", "morning"]):
        return "Once daily", ["08:00"]

    return "Once daily", ["08:00"]


def _infer_dosage(line: str) -> str:
    # Normalize common OCR misreads of "mg" (e.g., "350m]", "500mq", "500 m}")
    cleaned = re.sub(r"\b(\d+(?:\.\d+)?)\s*m[\]\}\)q](?!\w)", r"\1 mg", line, flags=re.IGNORECASE)
    m = re.search(r"\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units|drops?|puffs?))\b", cleaned, re.IGNORECASE)
    if m:
        return re.sub(r"\s+", " ", m.group(1).strip())
    return "500 mg"


def _infer_quantity(line: str) -> int:
    # Look for Qty: 60, Quantity: 30, #60, 60 tablets, 30 caps, (30)
    patterns = [
        r"(?:qty|quantity|count|pack|supply|total)\s*[:=\-]?\s*(\d{1,4})",
        r"#\s*(\d{1,4})\b",
        r"\b(\d{1,4})\s*(?:tablets?|tabs?|capsules?|caps?|pills?|bottles?|strips?)\b",
    ]
    for pat in patterns:
        m = re.search(pat, line, re.IGNORECASE)
        if m:
            val = int(m.group(1))
            if 1 <= val <= 1000:
                return val
    return 30


def _infer_form(line_lower: str, default_form: str = "Tablet") -> str:
    if any(w in line_lower for w in ["cap", "capsule", "capsules"]):
        return "Capsule"
    if any(w in line_lower for w in ["syp", "syrup", "liquid", "ml", "suspension"]):
        return "Syrup"
    if any(w in line_lower for w in ["inj", "injection", "insulin", "vial"]):
        return "Injection"
    if any(w in line_lower for w in ["inhaler", "puff", "rotacap"]):
        return "Inhaler"
    if any(w in line_lower for w in ["drop", "drops", "eye ", "ear "]):
        return "Drops"
    if any(w in line_lower for w in ["tab", "tablet", "tablets"]):
        return "Tablet"
    return default_form


def _infer_meal_relation(line_lower: str, default_meal: str = "After Meal") -> str:
    if any(w in line_lower for w in ["before food", "before meal", "empty stomach", "ac", "before breakfast"]):
        return "Before Meal"
    if any(w in line_lower for w in ["with food", "with meal"]):
        return "With Food"
    if any(w in line_lower for w in ["after food", "after meal", "after breakfast", "after dinner", "pc"]):
        return "After Meal"
    return default_meal


def parse_prescription_text(raw_text: str) -> Tuple[List[ExtractedMedicineItem], float, List[str]]:
    """
    Hybrid Clinical NLP Prescription Extractor.
    Extracts structured medicines, dosages, quantities, frequencies, and schedule timings
    from unstructured OCR text or pasted prescriptions.
    """
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    extracted: List[ExtractedMedicineItem] = []
    warnings: List[str] = []
    seen_names = set()

    skip_prefixes = (
        "dr.", "doctor", "patient", "name:", "age:", "date:", "rx:", "clinic",
        "hospital", "address", "phone", "diagnosis", "signature", "reg no",
        "medicals", "pharmacy", "branch"
    )

    for line in lines:
        line_lower = line.lower()

        # Check if any known medication appears anywhere on this line
        matched_known = None
        for drug_key in KNOWN_DRUGS:
            if re.search(rf"\b{re.escape(drug_key)}\b", line_lower):
                matched_known = drug_key
                break

        # Fuzzy match against known drug names on non-header lines (helps noisy OCR like cursive slips)
        is_header_line = any(p in line_lower for p in ("dr.", "doctor", "clinic", "hospital", "medicals", "branch", "address"))
        if not matched_known and not is_header_line:
            words = re.findall(r"[a-z]{5,}", line_lower)
            for w in words:
                close = difflib.get_close_matches(w, KNOWN_DRUGS.keys(), n=1, cutoff=0.72)
                if close:
                    matched_known = close[0]
                    break

        # Also check explicit clinical Rx prefix format AND noisy cursive Tesseract equivalents of Tab/Cap (fab, ab, iab, teb, cob, cop, cab, taki])
        rx_prefix_match = re.match(
            r"^(?:\d+[\.\)]\s*)?(?:rx[:\s]+)?(?:tab\.?|fab\.?|ab[:\.]?|iab\.?|teb\.?|lab\.?|taki[\]\.]?|cap\.?|cop\.?|cob\.?|cab\.?|syp\.?|inj\.?|tablet|capsule|syrup)\s*[':\-\s]*([A-Za-z][a-zA-Z0-9\-]{2,}(?:\s+[A-Za-z0-9][a-zA-Z0-9\-]*)?)",
            line,
            re.IGNORECASE,
        )

        normalized_line_lower = re.sub(r"\b(\d+(?:\.\d+)?)\s*m[\]\}\)q](?!\w)", r"\1 mg", line_lower)
        is_header_start = any(line_lower.startswith(p) for p in skip_prefixes) and not matched_known
        has_dosage_signal = bool(re.search(r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu)\b", normalized_line_lower))
        has_form_prefix = bool(re.match(r"^(?:\d+[\.\)]\s*)?(?:tab\.?|fab\.?|ab[:\.]|ab\s+\d*\s*[a-z]{3,}|iab\.?|teb\.?|taki[\]\.]?|cap\.?|cop\.?|cob\.?|cab\.?|syp\.?|inj\.?|rx[:\s]+)", line_lower))

        if not matched_known and (is_header_start or is_header_line or not (has_dosage_signal or has_form_prefix)):
            continue

        if matched_known:
            category, condition, def_form, def_meal = KNOWN_DRUGS[matched_known]
            med_name = matched_known.title()
            if med_name == "Vitamin D3":
                med_name = "Vitamin D3"
            confidence = 0.96
        else:
            category, condition, def_form, def_meal = ("General", None, "Tablet", "After Meal")
            # Strip leading Rx form token if present, then select best alphabetic drug token (>=3 chars)
            cleaned_after_prefix = re.sub(
                r"^(?:\d+[\.\)]\s*)?(?:rx[:\s]+)?(?:tab\.?|fab\.?|ab[:\.]?|iab\.?|teb\.?|lab\.?|taki[\]\.]?|cap\.?|cop\.?|cob\.?|cab\.?|syp\.?|inj\.?)[\s':\-\]]*\d*\s*",
                "",
                line,
                flags=re.IGNORECASE,
            ).strip()
            alpha_tokens = [
                tok for tok in re.findall(r"[A-Za-z]{3,}", cleaned_after_prefix)
                if tok.lower() not in {"after", "before", "food", "meal", "daily", "twice", "once", "days", "qty", "pack"}
            ]
            if alpha_tokens:
                med_name = alpha_tokens[0].title()
            else:
                med_name = rx_prefix_match.group(1).strip().title() if rx_prefix_match else ""
            is_noisy_handwriting = bool(re.match(r"^(?:fab|ab[:\.\s]|iab|teb|taki|cob|cop|cab)", line_lower)) or ("m]" in line_lower)
            confidence = 0.68 if is_noisy_handwriting else 0.84

        # Clean non-name trailing dosage words if captured
        med_name = re.sub(r"\s+\d+.*$", "", med_name).strip()
        if not med_name or len(med_name) < 2:
            continue

        if med_name.lower() in seen_names:
            continue
        seen_names.add(med_name.lower())

        dosage = _infer_dosage(line)
        quantity = _infer_quantity(line)
        frequency, schedule_times = _infer_frequency_and_times(line_lower)
        form = _infer_form(line_lower, def_form)
        meal_relation = _infer_meal_relation(line_lower, def_meal)

        if "rosuvastatin" in line_lower and condition == "Hyolesterol / Lipid Control":
            condition = "Cholesterol / Lipid Control"

        extracted.append(
            ExtractedMedicineItem(
                name=med_name,
                dosage=dosage,
                form=form,
                quantity=quantity,
                frequency=frequency,
                disease_category=category,
                health_condition=condition,
                meal_relation=meal_relation,
                instructions=f"Extracted from prescription: {line[:160]}",
                schedule_times=schedule_times,
                confidence=confidence,
                source_line=line,
            )
        )

    if not extracted:
        warnings.append(
            "No structured medication entries matched automatically. Try including dosage (e.g., 'Metformin 500 mg Twice daily Qty: 60') or review the OCR text."
        )
        overall_conf = 0.0
    else:
        overall_conf = round(sum(item.confidence for item in extracted) / len(extracted), 2)

    return extracted, overall_conf, warnings


async def extract_prescription_with_vision_ai(
    image_bytes: bytes,
    mime_type: str,
    api_key: str,
    provider: str = "gemini",
) -> Tuple[str, List[ExtractedMedicineItem], float, str]:
    """
    Multimodal Vision OCR for handwritten & cursive doctor prescriptions.
    Supports Google Gemini Vision and OpenAI Vision via standard httpx calls.
    Returns (raw_transcribed_text, extracted_medicines, overall_confidence, engine_name).
    """
    prompt = (
        "You are a clinical pharmacist reading a handwritten or printed medical prescription image. "
        "Carefully transcribe all medications visible on the slip. Return ONLY valid JSON with this exact schema:\n"
        "{\n"
        '  "raw_text": "full line-by-line transcription of the prescription",\n'
        '  "medicines": [\n'
        "    {\n"
        '      "name": "Medicine Name",\n'
        '      "dosage": "e.g. 500 mg or 1 tablet",\n'
        '      "form": "Tablet|Capsule|Syrup|Injection|Drops|Inhaler",\n'
        '      "quantity": 30,\n'
        '      "frequency": "Once daily|Twice daily|Three times daily",\n'
        '      "disease_category": "Diabetes|Blood Pressure|Heart Health|Thyroid|Antibiotics|Vitamins|General",\n'
        '      "meal_relation": "Before Meal|After Meal|With Food",\n'
        '      "instructions": "short intake instructions",\n'
        '      "schedule_times": ["08:00", "20:00"]\n'
        "    }\n"
        "  ]\n"
        "}\n"
        "Do not include markdown code fences."
    )

    b64_img = base64.b64encode(image_bytes).decode("utf-8")

    async with httpx.AsyncClient(timeout=45.0) as client:
        if provider == "openai":
            resp = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={
                    "model": "gpt-4o-mini",
                    "messages": [
                        {
                            "role": "user",
                            "content": [
                                {"type": "text", "text": prompt},
                                {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64_img}"}},
                            ],
                        }
                    ],
                    "temperature": 0.1,
                },
            )
            resp.raise_for_status()
            content_text = resp.json()["choices"][0]["message"]["content"]
            engine_name = "OpenAI Vision AI (Handwriting OCR)"
        else:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
            resp = await client.post(
                url,
                headers={"Content-Type": "application/json"},
                json={
                    "contents": [
                        {
                            "parts": [
                                {"text": prompt},
                                {"inline_data": {"mime_type": mime_type, "data": b64_img}},
                            ]
                        }
                    ],
                    "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
                },
            )
            resp.raise_for_status()
            candidates = resp.json().get("candidates", [])
            content_text = candidates[0]["content"]["parts"][0]["text"]
            engine_name = "Google Gemini Vision AI (Handwriting OCR)"

    clean_json = re.sub(r"^```(?:json)?|```$", "", content_text.strip(), flags=re.MULTILINE).strip()
    parsed = json.loads(clean_json)
    raw_text = parsed.get("raw_text") or clean_json
    meds_raw = parsed.get("medicines", [])

    items: List[ExtractedMedicineItem] = []
    for m in meds_raw:
        name = str(m.get("name", "")).strip()
        if not name:
            continue
        items.append(
            ExtractedMedicineItem(
                name=name,
                dosage=str(m.get("dosage") or "500 mg"),
                form=str(m.get("form") or "Tablet"),
                quantity=int(m.get("quantity") or 30),
                frequency=str(m.get("frequency") or "Once daily"),
                disease_category=str(m.get("disease_category") or "General"),
                meal_relation=str(m.get("meal_relation") or "After Meal"),
                instructions=str(m.get("instructions") or "Extracted from handwritten prescription via Vision AI"),
                schedule_times=[str(t) for t in (m.get("schedule_times") or ["08:00"])],
                confidence=0.95,
                source_line=name,
            )
        )

    return raw_text, items, (0.95 if items else 0.0), engine_name

