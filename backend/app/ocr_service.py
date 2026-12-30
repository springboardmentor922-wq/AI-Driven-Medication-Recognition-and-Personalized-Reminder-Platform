import io
import os
import re
import shutil
import pytesseract
from PIL import Image, ImageOps, ImageFilter

pytesseract.pytesseract.tesseract_cmd = (
    os.getenv("TESSERACT_CMD") or shutil.which("tesseract") or r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)

PREFIX = r"(?:tab|tablet|tablets|cap|capsule|syp|syrup|inj|injection|drops|oint)"
DOSE = re.compile(r"(\d+(?:\.\d+)?)\s*(mg|mcg|g|ml|iu)\b", re.I)
BARE_DOSE = re.compile(r"(?:%s)\.?\s*([A-Za-z][A-Za-z0-9\- ]*?)\s+(\d{2,4})\b" % PREFIX, re.I)
QTY = re.compile(r"(?:qty|quantity|no\.?)\s*[:\-]?\s*(\d+)|(\d+)\s*(?:tabs?|tablets?|caps?|capsules?)\b", re.I)
FREQ = [
    (r"\b(1-1-1|tds|tid|thrice|three times)\b", "Three times daily", 3),
    (r"\b(1-0-1|bd|bid|twice)\b", "Twice daily", 2),
    (r"\b(1-0-0|0-1-0|0-0-1|od|once|daily)\b", "Once daily", 1),
]
TESS_CONFIG = "--oem 3 --psm 6"


def _clean(name: str) -> str:
    name = re.sub(r"^%s\.?\s+" % PREFIX, "", name.strip(), flags=re.I)
    return re.sub(r"[^A-Za-z0-9 \-]", "", name).strip()


def parse_prescription(text: str) -> list[dict]:
    meds = []
    for line in text.splitlines():
        line = line.strip()
        if len(line) < 4:
            continue
        d = DOSE.search(line)
        name = dosage = None
        if d:
            name, dosage = _clean(line[: d.start()]), f"{d.group(1)} {d.group(2)}"
        else:
            b = BARE_DOSE.search(line)
            if b:
                name, dosage = _clean(b.group(1)), b.group(2)  # e.g. "Augmentin 625"
            elif re.search(r"\b%s\.?\s+[A-Za-z]{3,}" % PREFIX, line, re.I):
                name, dosage = _clean(re.split(r"\b%s\.?\s+" % PREFIX, line, maxsplit=1, flags=re.I)[-1]), None  # e.g. "Tab. Exelon"
        if not name or len(name) < 3:
            continue
        freq, per_day = "Once daily", 1
        for pattern, label, n in FREQ:
            if re.search(pattern, line, re.I):
                freq, per_day = label, n
                break
        q = QTY.search(line)
        qty = int(q.group(1) or q.group(2)) if q else None
        meds.append({"name": name, "dosage": dosage, "quantity": qty,
                     "frequency": freq, "times_per_day": per_day, "raw": line})
    return meds


def _variants(img: Image.Image):
    """Same picture, prepared in 3 ways. Photos/scans often need one of them."""
    img = ImageOps.exif_transpose(img).convert("L")
    if img.width < 1600:  # Tesseract likes big text
        scale = 1600 / img.width
        img = img.resize((1600, int(img.height * scale)), Image.LANCZOS)
    base = ImageOps.autocontrast(img, cutoff=2)
    yield base
    yield base.filter(ImageFilter.SHARPEN)
    mean = sum(base.getdata()) / (base.width * base.height)
    yield base.point(lambda p: 255 if p > mean * 0.85 else 0)  # black & white


def image_to_text(data: bytes) -> str:
    img = Image.open(io.BytesIO(data))
    best, best_score = "", -1
    for v in _variants(img):
        text = pytesseract.image_to_string(v, config=TESS_CONFIG)
        score = len(parse_prescription(text)) * 1000 + sum(c.isalnum() for c in text)
        if score > best_score:
            best, best_score = text, score
    return best


def pdf_to_text(data: bytes) -> str:
    import fitz  # pymupdf
    doc = fitz.open(stream=data, filetype="pdf")
    pages = []
    for page in doc:
        text = page.get_text()
        if not text.strip():  # scanned PDF -> OCR the page image
            text = image_to_text(page.get_pixmap(dpi=200).tobytes("png"))
        pages.append(text)
    return "\n".join(pages)