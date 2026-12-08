import io
import cv2
import numpy as np
from PIL import Image
import easyocr

reader = easyocr.Reader(
    ['en'],
    gpu=False
)

def preprocess_image(image_bytes: bytes) -> np.ndarray:
    """Preprocess prescription image for enhanced OCR text clarity."""
    try:
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            # Fallback via PIL
            pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
            img = np.array(pil_img)[:, :, ::-1]

        # Convert to Grayscale
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

        # Apply subtle Gaussian Blur to eliminate paper grain / noise
        blurred = cv2.GaussianBlur(gray, (3, 3), 0)

        # Adaptive thresholding for high contrast text lines
        enhanced = cv2.adaptiveThreshold(
            blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2
        )
        return enhanced
    except Exception as e:
        print(f"[OCRService] Image preprocessing error: {e}")
        return None

def extract_text_from_image(
    image_bytes: bytes,
    filename: str = ""
) -> str:
    """Extract raw text from a prescription image using easyOCR."""
    try:
        image = Image.open(
            io.BytesIO(image_bytes)
        ).convert("RGB")

        image_np = np.array(image)

        results = reader.readtext(
            image_np,
            detail=1,
            paragraph=False,
            decoder="greedy",
            contrast_ths=0.1,
            adjust_contrast=0.7,
            text_threshold=0.6,
            low_text=0.3,
            link_threshold=0.4
        )

        extracted_lines = []

        for bbox, text, confidence in results:
            extracted_lines.append(text)

            print({
                "text": text,
                "confidence": round(confidence, 3)
            })

        return "\n".join(extracted_lines)

    except Exception as e:
        print(f"OCR extraction failed: {e}")
        return ""

