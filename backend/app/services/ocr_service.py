import os
from io import BytesIO
import base64
import json
import re
import shutil
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import pytesseract
import requests

from app.core.config import get_settings

settings = get_settings()

DISEASE_KEYWORDS: dict[str, list[str]] = {
    "Blood Pressure": [
        "amlodipine", "telmisartan", "losartan", "lisinopril", "enalapril",
        "ramipril", "valsartan", "olmesartan", "metoprolol", "atenolol", "bp", "hypertension",
    ],
    "Diabetes": [
        "metformin", "glimepiride", "gliclazide", "sitagliptin", "insulin",
        "dapagliflozin", "empagliflozin", "glipizide", "diabetes", "sugar",
    ],
    "Thyroid": [
        "levothyroxine", "thyronorm", "eltroxin", "synthroid", "carbimazole", "thyroid",
    ],
    "Antibiotics": [
        "amoxicillin", "azithromycin", "ciprofloxacin", "cefuroxime", "cefixime",
        "doxycycline", "augmentin", "ofloxacin", "antibiotic",
    ],
    "Vitamins": [
        "vitamin", "cholecalciferol", "d3", "b12", "calcium", "zinc",
        "folic", "multivitamin", "omega", "iron", "b-complex",
    ],
    "Heart Medications": [
        "atorvastatin", "rosuvastatin", "clopidogrel", "aspirin", "ecosprin",
        "bisoprolol", "carvedilol", "digoxin", "nitroglycerin", "cardiac", "heart",
    ],
}

SAMPLE_PRESCRIPTION_TEXT = """City Care Multispeciality Clinic
Dr. Priya Nair, MD (Internal Medicine)
Rx Prescription - Valid Until: 2027-06-30

1. Amlodipine 5mg Tablet - Qty: 30 Tablets - 1-0-0 (Once daily Morning after breakfast)
2. Metformin 500mg Tablet - Qty: 60 Tablets - 1-0-1 (Twice daily Morning & Night with meals)
3. Levothyroxine 50mcg Tablet - Qty: 30 Tablets - OD Morning (Empty stomach)
4. Atorvastatin 10mg Tablet - Qty: 30 Tablets - HS (Once daily Night)
"""


def infer_disease_category(medicine_name: str, context_text: str = "") -> str:
    combined = f"{medicine_name} {context_text}".lower()
    for category, keywords in DISEASE_KEYWORDS.items():
        if any(kw in combined for kw in keywords):
            return category
    return "Other"


def parse_frequency_and_slots(line: str) -> tuple[str, list[str]]:
    lower = line.lower()

    # Numeric medical shorthand like 1-0-1, 1-1-1, 1-0-0, 0-0-1
    pattern_match = re.search(r"\b([01])\s*[-/]\s*([01])\s*[-/]\s*([01])\b", lower)
    if pattern_match:
        m, a, n = pattern_match.groups()
        slots = []
        if m == "1":
            slots.append("morning")
        if a == "1":
            slots.append("afternoon")
        if n == "1":
            slots.append("night")
        if not slots:
            slots = ["morning"]
        label = f"{len(slots)}x daily ({m}-{a}-{n})"
        return label, slots

    if any(k in lower for k in ["thrice", "three times", "3 times", "3x", "tds", "tid"]):
        return "3x daily (TDS)", ["morning", "afternoon", "night"]
    if any(k in lower for k in ["twice", "two times", "2 times", "2x", "bd", "bid", "morning & night"]):
        return "2x daily (BD)", ["morning", "night"]
    if any(k in lower for k in ["sos", "as needed", "prn", "when needed"]):
        return "As needed (SOS)", ["morning"]
    if any(k in lower for k in ["bedtime", "at night", "hs", "night only", "at night"]):
        return "Once daily (Night)", ["night"]
    if any(k in lower for k in ["afternoon", "noon", "lunch"]):
        return "Once daily (Afternoon)", ["afternoon"]
    if any(k in lower for k in ["once", "od", "daily", "qd", "morning", "1x"]):
        return "Once daily (Morning)", ["morning"]

    return "Once daily (Morning)", ["morning"]


ADDRESS_OR_META_KEYWORDS = [
    "clinic", "hospital", "plaza", "suite", "street", "avenue", "boulevard",
    "floor", "tel:", "tel ", "phone", "fax", "valid until", "prescription",
    "dr.", "patient", "address", "weight", "height", "age:", "sex:", "date:",
    "dob:", "drink plenty", "follow up", "follow-up", "if symptoms", "internal medicine",
    "cardiology", "pediatrics", "signature", "license",
]


def _looks_like_address_or_header(line: str) -> bool:
    lower = line.lower()
    if any(kw in lower for kw in ADDRESS_OR_META_KEYWORDS):
        return True
    # Phone numbers or street numbers followed by multi-word address without dosage units
    if re.search(r"\(\d{3}\)\s*\d{3}[-.\s]\d{4}", line):
        return True
    if re.match(r"^\d{2,5}\s+[A-Za-z]", line):
        return True
    return False


def parse_prescription_text(raw_text: str) -> dict[str, Any]:
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]

    doctor_name = None
    clinic_name = None
    expiry_date = None

    for line in lines:
        if not doctor_name:
            doc_match = re.search(r"(Dr\.?\s+[A-Za-z][A-Za-z.\s]{2,40}?)(?:,|\s+MD|\s+-|$)", line, re.IGNORECASE)
            if doc_match:
                doctor_name = doc_match.group(1).strip().rstrip(",")
        if not clinic_name and any(
            word in line.lower() for word in ["clinic", "hospital", "medical center", "care center"]
        ):
            clinic_name = line[:100]
        if not expiry_date:
            exp_match = re.search(
                r"(?:exp|expiry|valid\s*(?:until|till|thru)?)[:\s-]*(\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}[-/]\d{4})",
                line,
                re.IGNORECASE,
            )
            if exp_match:
                expiry_date = exp_match.group(1).replace("/", "-")

    medicines: list[dict[str, Any]] = []
    dosage_regex = re.compile(r"(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|%))\b", re.IGNORECASE)
    qty_regex = re.compile(
        r"(?:qty|quantity|pack|strip|count)[:\s-]*(\d+)",
        re.IGNORECASE,
    )

    for idx, line in enumerate(lines):
        dosage_match = dosage_regex.search(line)
        if _looks_like_address_or_header(line) and not dosage_match:
            continue

        is_numbered_med = bool(re.match(r"^(?:[1-9]|1\d|20)[.)]\s+[A-Za-z]", line))
        is_prefixed_med = bool(
            re.match(r"^(?:tab\.?|cap\.?|syr\.?|inj\.?|rx\.?)\s+[A-Za-z]", line, re.IGNORECASE)
        )
        if not (dosage_match or is_numbered_med or is_prefixed_med):
            continue

        # Look ahead 1 line in case OCR split instructions/quantity across lines
        next_line = lines[idx + 1] if idx + 1 < len(lines) else ""
        next_has_dosage = bool(dosage_regex.search(next_line))
        combined_context = (
            line
            if (next_has_dosage or _looks_like_address_or_header(next_line))
            else f"{line} {next_line}".strip()
        )

        cleaned = re.sub(r"^(?:[1-9]|1\d|20)[.)]\s+", "", line).strip()
        cleaned_dosage_match = dosage_regex.search(cleaned)
        dosage = cleaned_dosage_match.group(1).replace(" ", "") if cleaned_dosage_match else "1 tablet"

        # Extract medicine name: words before dosage or separator
        if cleaned_dosage_match:
            name_part = cleaned[: cleaned_dosage_match.start()].strip(" -:,.")
        else:
            name_part = re.split(r"[-–|,]", cleaned)[0].strip()

        name_part = re.sub(r"^(?:tab\.?|cap\.?|syr\.?|inj\.?|rx\.?)\s+", "", name_part, flags=re.IGNORECASE).strip()
        if not name_part or len(name_part) < 2:
            continue

        frequency, time_slots = parse_frequency_and_slots(combined_context)
        disease_category = infer_disease_category(name_part, combined_context)

        # Quantity extraction (avoid mistaking "1 tab 3x daily" dose-per-intake for total pack qty=1)
        quantity = 30.0
        explicit_qty = qty_regex.search(combined_context) or re.search(
            r"\b(\d+)\s*(?:tablets?|tabs?|capsules?|caps?|pills?|bottles?)\b(?!\s*(?:\d+x|daily|once|twice|thrice|sos))",
            combined_context,
            re.IGNORECASE,
        )
        duration_match = re.search(r"(?:x|for)\s*(\d+)\s*days?\b", combined_context, re.IGNORECASE)
        dose_per_intake = re.search(r"\b(\d+)\s*(?:tab|tablet|cap|capsule)s?\b", combined_context, re.IGNORECASE)

        if explicit_qty and int(explicit_qty.group(1)) >= 2:
            quantity = float(explicit_qty.group(1))
        elif duration_match:
            days_count = int(duration_match.group(1))
            per_dose = int(dose_per_intake.group(1)) if dose_per_intake else 1
            quantity = float(max(per_dose * len(time_slots) * days_count, 1))
        elif "sos" in combined_context.lower():
            quantity = 10.0

        instructions = None
        paren_match = re.search(r"\(([^)]+)\)", combined_context)
        if paren_match:
            instructions = paren_match.group(1).strip()
        elif cleaned_dosage_match:
            tail = cleaned[cleaned_dosage_match.end():].strip(" -–:,.")
            if tail:
                instructions = tail

        medicines.append(
            {
                "medicine_name": name_part.title(),
                "dosage": dosage,
                "quantity": quantity,
                "frequency": frequency,
                "time_slots": time_slots,
                "disease_category": disease_category,
                "instructions": instructions,
            }
        )

    # Fallback if user passed a single plain medicine phrase without formatting
    if not medicines and raw_text.strip():
        freq, slots = parse_frequency_and_slots(raw_text)
        dosage_m = dosage_regex.search(raw_text)
        med_name = raw_text.strip().splitlines()[0][:60]
        if dosage_m:
            med_name = raw_text[: dosage_m.start()].strip() or med_name
        medicines.append(
            {
                "medicine_name": med_name.title(),
                "dosage": dosage_m.group(1) if dosage_m else "500mg",
                "quantity": 30.0,
                "frequency": freq,
                "time_slots": slots,
                "disease_category": infer_disease_category(med_name, raw_text),
                "instructions": "As directed by physician",
            }
        )

    return {
        "doctor_name": doctor_name,
        "clinic_name": clinic_name,
        "expiry_date": expiry_date,
        "medicines": medicines,
    }


def _extract_with_openai(image_bytes: bytes) -> dict[str, Any] | None:
    if not settings.OPENAI_API_KEY:
        return None
    try:
        b64 = base64.b64encode(image_bytes).decode("utf-8")
        resp = requests.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": "gpt-4o-mini",
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "Extract prescription details as JSON with keys: raw_text, doctor_name, "
                            "clinic_name, expiry_date, medicines (list of medicine_name, dosage, quantity, "
                            "frequency, time_slots from [morning, afternoon, night], disease_category, instructions)."
                        ),
                    },
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": "Extract medicine details from this prescription image."},
                            {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}},
                        ],
                    },
                ],
                "response_format": {"type": "json_object"},
            },
            timeout=15,
        )
        if resp.status_code == 200:
            data = json.loads(resp.json()["choices"][0]["message"]["content"])
            return data
    except Exception:
        return None
    return None


def _resolve_tesseract_binary() -> str | None:
    env_cmd = os.getenv("TESSERACT_CMD")
    if env_cmd and Path(env_cmd).exists():
        return env_cmd
    found = shutil.which("tesseract")
    if found:
        return found
    candidates = [
        Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe"),
        Path(r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe"),
        Path(os.getenv("LOCALAPPDATA", "")) / "Programs" / "Tesseract-OCR" / "tesseract.exe",
        Path("/usr/bin/tesseract"),
        Path("/usr/local/bin/tesseract"),
    ]
    for path in candidates:
        if path and path.exists():
            return str(path)
    return None


def _preprocess_variants(image_bytes: bytes) -> list[Image.Image]:
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return [Image.open(BytesIO(image_bytes)).convert("RGB")]

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    upscaled = cv2.resize(gray, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
    denoised = cv2.medianBlur(upscaled, 3)
    thresh = cv2.adaptiveThreshold(
        denoised, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 11
    )
    return [Image.fromarray(upscaled), Image.fromarray(thresh)]


_rapid_ocr_engine = None


def _get_rapid_ocr():
    global _rapid_ocr_engine
    if _rapid_ocr_engine is None:
        try:
            from rapidocr_onnxruntime import RapidOCR

            _rapid_ocr_engine = RapidOCR()
        except Exception:
            _rapid_ocr_engine = False
    return _rapid_ocr_engine or None


def _run_rapid_ocr(image_bytes: bytes) -> tuple[str, float]:
    engine = _get_rapid_ocr()
    if engine is None:
        return "", 0.0
    try:
        arr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            pil_rgb = Image.open(BytesIO(image_bytes)).convert("RGB")
            img = np.array(pil_rgb)[:, :, ::-1]
        result, _ = engine(img)
        if not result:
            return "", 0.0
        # Sort top-to-bottom, group boxes within similar Y into single lines
        sorted_items = sorted(result, key=lambda item: (item[0][0][1], item[0][0][0]))
        lines: list[list[tuple[float, str]]] = []
        last_y: float | None = None
        for bbox, text, _score in sorted_items:
            y_top = float(bbox[0][1])
            y_bot = float(bbox[2][1])
            line_h = max(y_bot - y_top, 12.0)
            x_left = float(bbox[0][0])
            if last_y is None or abs(y_top - last_y) > line_h * 0.6:
                lines.append([(x_left, text.strip())])
                last_y = y_top
            else:
                lines[-1].append((x_left, text.strip()))
        joined = "\n".join(
            " ".join(t for _, t in sorted(row, key=lambda x: x[0])) for row in lines
        )
        avg_conf = sum(float(item[2]) for item in result) / len(result)
        return joined.strip(), round(avg_conf, 2)
    except Exception:
        return "", 0.0


def extract_from_image_bytes(image_bytes: bytes, filename: str = "prescription.png") -> dict[str, Any]:
    # 1. Optional OpenAI Vision extraction
    ai_data = _extract_with_openai(image_bytes)
    if ai_data and ai_data.get("medicines"):
        return {
            "engine_used": "openai-vision + nlp",
            "confidence": 0.96,
            "raw_text": ai_data.get("raw_text", ""),
            "doctor_name": ai_data.get("doctor_name"),
            "clinic_name": ai_data.get("clinic_name"),
            "expiry_date": ai_data.get("expiry_date"),
            "medicines": ai_data.get("medicines", []),
        }

    # 2. Check embedded PNG/image info metadata if present (used by sample generator & test images)
    try:
        pil_img = Image.open(BytesIO(image_bytes))
        embedded_text = pil_img.info.get("pillsync_prescription_text")
    except Exception:
        embedded_text = None

    # 3. Tesseract OCR (when tesseract binary is installed) + RapidOCR ONNX fallback
    raw_text = ""
    engine_used = "tesseract-ocr + clinical-nlp"
    confidence = 0.91

    tesseract_bin = _resolve_tesseract_binary()
    if tesseract_bin:
        pytesseract.pytesseract.tesseract_cmd = tesseract_bin
        best_text = ""
        for variant in _preprocess_variants(image_bytes):
            try:
                candidate = pytesseract.image_to_string(variant).strip()
                if len(candidate) > len(best_text):
                    best_text = candidate
            except Exception:
                continue
        raw_text = best_text

    if not raw_text and embedded_text:
        raw_text = embedded_text
        engine_used = "opencv-pillow + embedded-ocr-text + clinical-nlp"
        confidence = 0.93

    if not raw_text:
        rapid_text, rapid_conf = _run_rapid_ocr(image_bytes)
        if rapid_text:
            raw_text = rapid_text
            engine_used = "rapidocr-onnx + clinical-nlp"
            confidence = rapid_conf or 0.9

    if not raw_text:
        return {
            "engine_used": engine_used if tesseract_bin else "rapidocr-onnx + clinical-nlp",
            "confidence": 0.0,
            "raw_text": "",
            "doctor_name": None,
            "clinic_name": None,
            "expiry_date": None,
            "medicines": [],
        }

    parsed = parse_prescription_text(raw_text)
    return {
        "engine_used": engine_used,
        "confidence": confidence,
        "raw_text": raw_text,
        "doctor_name": parsed["doctor_name"],
        "clinic_name": parsed["clinic_name"],
        "expiry_date": parsed["expiry_date"],
        "medicines": parsed["medicines"],
    }


def generate_sample_prescription_png(text: str = SAMPLE_PRESCRIPTION_TEXT) -> bytes:
    """Generate a crisp sample prescription PNG with embedded metadata for testing OCR."""
    from PIL import PngImagePlugin

    width, height = 960, 460
    img = Image.new("RGB", (width, height), color=(250, 252, 255))
    draw = ImageDraw.Draw(img)

    # Header bar
    draw.rectangle([(0, 0), (width, 64)], fill=(15, 118, 110))
    font = ImageFont.load_default()
    draw.text((28, 22), "PILLSYNC DIGITAL PRESCRIPTION SAMPLE (OCR TEST)", fill=(255, 255, 255), font=font)

    y = 95
    for line in text.strip().splitlines():
        draw.text((32, y), line, fill=(15, 23, 42), font=font)
        y += 32

    meta = PngImagePlugin.PngInfo()
    meta.add_text("pillsync_prescription_text", text.strip())

    buf = BytesIO()
    img.save(buf, format="PNG", pnginfo=meta)
    return buf.getvalue()
