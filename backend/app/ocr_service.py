import io
import re
import pytesseract
from PIL import Image

pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

DOSE = re.compile(r"(\d+(?:\.\d+)?)\s*(mg|mcg|g|ml|iu)\b", re.I)
QTY = re.compile(r"(?:qty|quantity|no\.?)\s*[:\-]?\s*(\d+)|(\d+)\s*(?:tabs?|tablets?|caps?|capsules?)\b", re.I)
FREQ = [
    (r"\b(1-1-1|tds|tid|thrice|three times)\b", "Three times daily", 3),
    (r"\b(1-0-1|bd|bid|twice)\b", "Twice daily", 2),
    (r"\b(1-0-0|0-1-0|0-0-1|od|once|daily)\b", "Once daily", 1),
]


def image_to_text(data: bytes) -> str:
    img = Image.open(io.BytesIO(data)).convert("L")
    return pytesseract.image_to_string(img)


def pdf_to_text(data: bytes) -> str:
    import fitz
    doc = fitz.open(stream=data, filetype="pdf")
    pages = []
    for page in doc:
        text = page.get_text()
        if not text.strip():
            text = image_to_text(page.get_pixmap(dpi=200).tobytes("png"))
        pages.append(text)
    return "\n".join(pages)


def parse_prescription(text: str) -> list[dict]:
    meds = []
    for line in text.splitlines():
        line = line.strip()
        d = DOSE.search(line)
        if not d:
            continue
        name = re.sub(r"^(tab|tablet|cap|capsule|syp|inj)\.?\s+", "", line[: d.start()].strip(), flags=re.I)
        name = re.sub(r"[^A-Za-z0-9 \-]", "", name).strip()
        if len(name) < 3:
            continue
        freq, per_day = "Once daily", 1
        for pattern, label, n in FREQ:
            if re.search(pattern, line, re.I):
                freq, per_day = label, n
                break
        q = QTY.search(line)
        qty = int(q.group(1) or q.group(2)) if q else None
        meds.append({"name": name, "dosage": f"{d.group(1)} {d.group(2)}", "quantity": qty,
                     "frequency": freq, "times_per_day": per_day, "raw": line})
    return meds