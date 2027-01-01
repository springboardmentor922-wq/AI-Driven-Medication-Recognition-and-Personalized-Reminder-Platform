import base64, io, logging, os, re, shutil, subprocess, tempfile
import httpx
from PIL import Image, ImageOps
from fastapi import HTTPException
from .nlp import medicines

Image.MAX_IMAGE_PIXELS = 20_000_000
log = logging.getLogger(__name__)

GEMINI_OCR_PROMPT = (
    "Transcribe all visible text from this prescription or medicine label accurately, "
    "including handwritten medicine names, strengths (e.g., mg, ml), quantities, and "
    "dosage schedules (e.g., 1-0-1, 0-0-1, OD, BD, BID, TID). "
    "Return plain text only with one item per line. Do not add medical advice or markdown."
)


def _extract_with_gemini(data: bytes, mime: str) -> str | None:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    model = os.getenv("GEMINI_OCR_MODEL", "gemini-3.8-flash").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": GEMINI_OCR_PROMPT},
                    {
                        "inline_data": {
                            "mime_type": mime,
                            "data": base64.b64encode(data).decode("ascii"),
                        }
                    },
                ]
            }
        ],
        "generationConfig": {"temperature": 0.1},
    }
    headers = {"x-goog-api-key": api_key, "Content-Type": "application/json"}
    try:
        resp = httpx.post(url, headers=headers, json=payload, timeout=30.0)
        resp.raise_for_status()
        candidates = resp.json().get("candidates") or []
        parts = (candidates[0].get("content") or {}).get("parts") or [] if candidates else []
        text = "\n".join(p.get("text", "") for p in parts if p.get("text")).strip()
        return text or None
    except Exception as exc:
        log.warning("Gemini Vision OCR failed; falling back to Tesseract: %s", exc)
        return None


def _extract_with_openai(data: bytes, mime: str) -> str | None:
    key = os.getenv("OPENAI_API_KEY", "").strip()
    model = os.getenv("OPENAI_OCR_MODEL", "").strip()
    if not key or not model or mime == "application/pdf":
        return None
    image = f"data:{mime};base64,{base64.b64encode(data).decode()}"
    content = [{"type": "text", "text": GEMINI_OCR_PROMPT}, {"type": "image_url", "image_url": {"url": image}}]
    try:
        r = httpx.post("https://api.openai.com/v1/chat/completions", headers={"Authorization": f"Bearer {key}"},
                       json={"model": model, "messages": [{"role": "user", "content": content}]}, timeout=30.0)
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"].strip() or None
    except Exception as exc:
        log.warning("OpenAI OCR failed: %s", type(exc).__name__)
        return None


def _extract_with_tesseract(data: bytes, mime: str) -> str:
    binary = os.getenv("TESSERACT_CMD", "tesseract")
    if not shutil.which(binary):
        raise HTTPException(503, "Install Tesseract and configure TESSERACT_CMD")
    with tempfile.TemporaryDirectory() as tmp:
        sources = []
        if mime == "application/pdf":
            if not shutil.which("pdftoppm"):
                raise HTTPException(503, "Install Poppler to scan PDF prescriptions")
            path = os.path.join(tmp, "input.pdf")
            with open(path, "wb") as f:
                f.write(data)
            try:
                subprocess.run(
                    ["pdftoppm", "-f", "1", "-l", "3", "-scale-to", "1800", "-png", path, os.path.join(tmp, "page")],
                    check=True,
                    timeout=20,
                    capture_output=True,
                )
            except (subprocess.SubprocessError, OSError):
                raise HTTPException(400, "Could not read PDF")
            sources = sorted(os.path.join(tmp, x) for x in os.listdir(tmp) if x.endswith(".png"))
        else:
            try:
                with Image.open(io.BytesIO(data)) as im:
                    if im.width * im.height > 20_000_000:
                        raise ValueError()
                    im = ImageOps.exif_transpose(im).convert("L")
                    im = ImageOps.autocontrast(im, cutoff=2)
                    im.thumbnail((2400, 2400))
                    path = os.path.join(tmp, "input.png")
                    im.save(path)
                    sources = [path]
            except Exception:
                raise HTTPException(400, "Unreadable image")
        result = []
        for source in sources:
            try:
                result.append(
                    subprocess.run(
                        [binary, source, "stdout", "--psm", "6"],
                        check=True,
                        capture_output=True,
                        text=True,
                        timeout=25,
                    ).stdout
                )
            except (subprocess.SubprocessError, OSError):
                raise HTTPException(422, "OCR failed")
        return "\n".join(result).strip()


def extract(data, mime):
    text = _extract_with_openai(data, mime) or _extract_with_gemini(data, mime)
    if not text:
        text = _extract_with_tesseract(data, mime)
    text = text[:20000]

    candidates = re.findall(r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|IU)\b", text, re.I)
    lines = [line.strip() for line in text.splitlines() if line.strip()]

    # Candidate strings only: extraction is not clinical interpretation.
    quantity_candidates = re.findall(
        r"\b\d+\s*(?:tablets?|tabs?|capsules?|caps?|units?|ml|strips?)\b", text, re.I
    )
    frequency_candidates = re.findall(
        r"\b(?:"
        r"[0-2]\s*-\s*[0-2]\s*-\s*[0-2](?:\s*-\s*[0-2])?"
        r"|OD|BD|BID|TID|QID|HS|SOS|PRN"
        r"|(?:once|twice|three times|every\s+\d+\s+hours?|\d+\s+times)\s*(?:a day|daily|per day)?"
        r")\b",
        text,
        re.I,
    )
    return {
        "text": text,
        "label_candidates": lines[:5],
        "quantity_candidates": list(dict.fromkeys(quantity_candidates)),
        "frequency_candidates": list(dict.fromkeys(frequency_candidates)),
        "strength_candidates": list(dict.fromkeys(candidates)),
        "medicines": medicines(text),
        "review_required": True,
        "notice": (
            "OCR text is unverified. Confirm medicine name, strength, quantity and instructions "
            "against the original prescription with a qualified professional before saving."
        ),
    }