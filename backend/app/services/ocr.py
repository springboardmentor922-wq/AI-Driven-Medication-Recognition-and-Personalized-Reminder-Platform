"""Reads text out of a prescription / medicine photo or PDF with Tesseract, optionally refined with OpenAI."""
import io
import json
import logging
import os
import shutil

from .. import config

log = logging.getLogger("pillsync.ocr")
ALLOWED = {"png", "jpg", "jpeg", "webp", "bmp", "tif", "tiff", "pdf"}
MAX_BYTES = 10 * 1024 * 1024


class OcrUnavailable(Exception):
    """Tesseract (or a Python package it needs) is missing. The message says how to fix it."""


def find_tesseract() -> str | None:
    cands = [config.TESSERACT_CMD, shutil.which("tesseract"), r"C:\Program Files\Tesseract-OCR\tesseract.exe",
             r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe", "/usr/bin/tesseract", "/usr/local/bin/tesseract", "/opt/homebrew/bin/tesseract"]
    return next((c for c in cands if c and os.path.exists(c)), None)


def status() -> dict:
    exe = find_tesseract()
    try:
        import PIL  # noqa: F401
        import pytesseract  # noqa: F401
        pkgs = True
    except ImportError:
        pkgs = False
    try:
        import fitz  # noqa: F401
        pdf = True
    except ImportError:
        pdf = False
    ready = bool(exe) and pkgs
    detail = ""
    if not pkgs:
        detail = "Run: pip install -r requirements.txt (needs pytesseract and Pillow)."
    elif not exe:
        detail = "Tesseract is not installed on the server. The browser will read the image itself instead."
    return {"ready": ready, "engine": "tesseract" if ready else None, "tesseract_path": exe, "pdf_support": pdf and ready,
            "openai_refine": bool(config.OPENAI_API_KEY), "detail": detail}


def _prep(img):
    from PIL import Image, ImageFilter, ImageOps

    img = ImageOps.exif_transpose(img).convert("L")
    if img.width < 1400:
        k = 1400 / img.width
        img = img.resize((int(img.width * k), int(img.height * k)), Image.LANCZOS)
    img = ImageOps.autocontrast(img)
    return img.filter(ImageFilter.SHARPEN)


def _tess(img) -> str:
    import pytesseract

    exe = find_tesseract()
    if not exe:
        raise OcrUnavailable("Tesseract is not installed on the server.")
    pytesseract.pytesseract.tesseract_cmd = exe
    img = _prep(img)
    text = pytesseract.image_to_string(img, config="--oem 3 --psm 6")
    if len(text.strip()) < 15:
        text = pytesseract.image_to_string(img, config="--oem 3 --psm 11") or text
    return text.strip()


def extract_text(data: bytes, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ALLOWED:
        raise ValueError("Upload a PNG, JPG, WEBP, BMP, TIFF image or a PDF.")
    if len(data) > MAX_BYTES:
        raise ValueError("That file is larger than 10 MB.")
    try:
        from PIL import Image
        import pytesseract  # noqa: F401
    except ImportError as exc:
        raise OcrUnavailable("The OCR packages are missing. Run: pip install -r requirements.txt") from exc
    if ext == "pdf":
        try:
            import fitz
        except ImportError as exc:
            raise OcrUnavailable("PDF reading needs PyMuPDF. Run: pip install pymupdf") from exc
        doc = fitz.open(stream=data, filetype="pdf")
        out = []
        for page in list(doc)[:5]:
            t = page.get_text().strip()
            if len(t) < 20:
                pix = page.get_pixmap(dpi=200)
                t = _tess(Image.open(io.BytesIO(pix.tobytes("png"))))
            out.append(t)
        return "\n".join(out).strip()
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as exc:
        raise ValueError("That file is not a readable image.") from exc
    return _tess(img)


def refine_with_openai(text: str) -> dict | None:
    """Optional: ask OpenAI to structure the OCR text. Returns None on any problem (the rules parser is used instead)."""
    if not config.OPENAI_API_KEY:
        return None
    try:
        import httpx

        prompt = ("Extract the medicines from this prescription OCR text. Reply with JSON only: "
                  '{"doctor_name":str|null,"items":[{"name":str,"dosage":str,"frequency":"OD|BD|TDS|QID|HS|SOS|null","duration_days":int|null,"instructions":str}]}\n\n' + text[:6000])
        r = httpx.post("https://api.openai.com/v1/chat/completions", timeout=25,
                       headers={"Authorization": f"Bearer {config.OPENAI_API_KEY}"},
                       json={"model": config.OPENAI_MODEL, "response_format": {"type": "json_object"}, "messages": [{"role": "user", "content": prompt}]})
        r.raise_for_status()
        return json.loads(r.json()["choices"][0]["message"]["content"])
    except Exception as exc:
        log.warning("OpenAI refinement failed: %s", exc)
        return None
