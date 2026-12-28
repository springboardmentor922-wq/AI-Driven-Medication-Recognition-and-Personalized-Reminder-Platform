import io
import os
import shutil
import cv2
import numpy as np
from PIL import Image
import pytesseract


def _configure_tesseract() -> None:
    """Point pytesseract to tesseract binary if not already on PATH."""
    env_cmd = os.getenv("TESSERACT_CMD")
    if env_cmd and os.path.exists(env_cmd):
        pytesseract.pytesseract.tesseract_cmd = env_cmd
        return

    if shutil.which("tesseract"):
        return

    common_paths = [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        os.path.join(os.getenv("LOCALAPPDATA", ""), "Programs", "Tesseract-OCR", "tesseract.exe"),
        os.path.join(os.getenv("LOCALAPPDATA", ""), "Tesseract-OCR", "tesseract.exe"),
        r"C:\Tesseract-OCR\tesseract.exe",
    ]
    for path in common_paths:
        if path and os.path.exists(path):
            pytesseract.pytesseract.tesseract_cmd = path
            return


_configure_tesseract()


def preprocess_image(image_bytes: bytes) -> np.ndarray:
    """Preprocess prescription image for enhanced Tesseract OCR text clarity."""
    try:
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
            img = np.array(pil_img)[:, :, ::-1]

        # Upscale small images so Tesseract reads small prescription text accurately
        h, w = img.shape[:2]
        if max(h, w) < 1200:
            scale = 1200.0 / max(h, w)
            img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

        # Convert to Grayscale
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

        # Apply subtle Gaussian Blur to eliminate paper grain / noise
        blurred = cv2.GaussianBlur(gray, (3, 3), 0)

        # Otsu thresholding works reliably with Tesseract on printed/scanned prescriptions
        _, enhanced = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        return enhanced
    except Exception as e:
        print(f"[OCRService] Image preprocessing error: {e}")
        return None


def extract_text_from_image(
    image_bytes: bytes,
    filename: str = ""
) -> str:
    """Extract raw text from a prescription image using Tesseract OCR."""
    try:
        processed = preprocess_image(image_bytes)
        if processed is not None:
            raw_text = pytesseract.image_to_string(
                Image.fromarray(processed),
                lang="eng",
                config="--psm 6",
            )
            lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
            if lines:
                return "\n".join(lines)

        # Fallback: run on clean RGB/grayscale image with auto page segmentation (--psm 3)
        pil_input = Image.open(io.BytesIO(image_bytes)).convert("L")
        raw_text = pytesseract.image_to_string(
            pil_input,
            lang="eng",
            config="--psm 3",
        )
        lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
        return "\n".join(lines)

    except pytesseract.TesseractNotFoundError:
        print(
            "[OCRService] Tesseract executable not found. "
            "Install Tesseract-OCR and add it to PATH or set TESSERACT_CMD."
        )
        return ""
    except Exception as e:
        print(f"[OCRService] OCR extraction failed: {e}")
        return ""
