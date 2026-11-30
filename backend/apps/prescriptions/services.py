
import os
import re
import shutil

import easyocr
import numpy as np
import pymupdf
import pytesseract

from PIL import Image, ImageOps, ImageEnhance, ImageFilter
from pytesseract import Output
from pypdf import PdfReader

from apps.prescriptions.models import Prescription, PrescriptionItem


# Find the Tesseract executable.
TESSERACT_PATH = (
    shutil.which("tesseract")
    or r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)

if os.path.isfile(TESSERACT_PATH):
    pytesseract.pytesseract.tesseract_cmd = TESSERACT_PATH


# Load EasyOCR only when needed.
_ocr_reader = None

MIN_OCR_CONFIDENCE = 0.35

MED_LINE_PATTERN = re.compile(
    r"(?P<name>[A-Za-z][A-Za-z0-9\-\s]{2,40}?)\s+"
    r"(?P<strength>\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|IU))\b"
    r"(?P<rest>.*)",
    re.IGNORECASE,
)


def get_ocr_reader():
    """Create EasyOCR reader once and reuse it."""

    global _ocr_reader

    if _ocr_reader is None:
        _ocr_reader = easyocr.Reader(["en"], gpu=False)

    return _ocr_reader


def preprocess_image(image):
    """Improve image quality before OCR."""

    image = image.convert("L")
    image = ImageOps.autocontrast(image)

    image = image.resize(
        (image.width * 2, image.height * 2),
        Image.Resampling.LANCZOS,
    )

    image = ImageEnhance.Contrast(image).enhance(1.5)
    image = image.filter(ImageFilter.SHARPEN)

    return image


def recognize_with_tesseract(image):
    """Recognize printed text using Tesseract."""

    if not os.path.isfile(TESSERACT_PATH):
        return []

    try:
        data = pytesseract.image_to_data(
            image,
            config="--oem 3 --psm 6",
            output_type=Output.DICT,
        )

        grouped_lines = {}

        for index, word in enumerate(data["text"]):
            word = word.strip()

            try:
                confidence = float(data["conf"][index])
            except (ValueError, TypeError):
                continue

            if not word or confidence < 0:
                continue

            key = (
                data["block_num"][index],
                data["par_num"][index],
                data["line_num"][index],
            )

            if key not in grouped_lines:
                grouped_lines[key] = {
                    "words": [],
                    "confidence": [],
                }

            grouped_lines[key]["words"].append(word)
            grouped_lines[key]["confidence"].append(confidence)

        recognized_lines = []

        for line in grouped_lines.values():
            text = " ".join(line["words"])
            confidence = (
                sum(line["confidence"])
                / len(line["confidence"])
                / 100
            )

            recognized_lines.append((text, confidence))

        return recognized_lines

    except Exception as error:
        print(f"Tesseract OCR error: {error}")
        return []


def recognize_with_easyocr(image):
    """Recognize text using EasyOCR as a fallback."""

    try:
        image_array = np.array(image)

        results = get_ocr_reader().readtext(
            image_array,
            detail=1,
            paragraph=False,
        )

        return [
            (text.strip(), float(confidence))
            for box, text, confidence in results
            if text.strip()
        ]

    except Exception as error:
        print(f"EasyOCR error: {error}")
        return []


def recognize_image(image):
    """
    Try Tesseract first.
    Use EasyOCR if Tesseract returns no useful text.
    """

    image = preprocess_image(image)

    tesseract_lines = recognize_with_tesseract(image)

    if tesseract_lines:
        average_confidence = sum(
            confidence for text, confidence in tesseract_lines
        ) / len(tesseract_lines)

        if average_confidence >= MIN_OCR_CONFIDENCE:
            print("OCR engine used: Tesseract")
            return tesseract_lines

    print("Tesseract confidence low. Trying EasyOCR.")

    easyocr_lines = recognize_with_easyocr(image)

    if easyocr_lines:
        return easyocr_lines

    return tesseract_lines


def extract_text_from_image(file_path: str) -> str:
    """Extract text from a prescription image."""

    try:
        with Image.open(file_path) as image:
            lines = recognize_image(image)

        return "\n".join(
            text for text, confidence in lines
        ).strip()

    except Exception as error:
        print(f"Image OCR error: {error}")
        return ""


def extract_text_from_pdf(file_path: str) -> str:
    """
    First extract selectable PDF text.
    If unavailable, render PDF pages and use OCR.
    """

    try:
        reader = PdfReader(file_path)

        raw_text = "\n".join(
            page.extract_text() or ""
            for page in reader.pages
        ).strip()

        if raw_text:
            return raw_text

    except Exception as error:
        print(f"PDF text extraction error: {error}")

    try:
        document = pymupdf.open(file_path)
        all_text = []

        for page in document:
            pixmap = page.get_pixmap(
                matrix=pymupdf.Matrix(2, 2),
                alpha=False,
            )

            image = Image.frombytes(
                "RGB",
                [pixmap.width, pixmap.height],
                pixmap.samples,
            )

            lines = recognize_image(image)

            all_text.extend(
                text for text, confidence in lines
            )

        document.close()

        return "\n".join(all_text).strip()

    except Exception as error:
        print(f"Scanned PDF OCR error: {error}")
        return ""


def extract_prescription_text(file_path: str) -> str:
    """Choose extraction method based on file extension."""

    ext = os.path.splitext(file_path)[1].lower()

    if ext == ".pdf":
        return extract_text_from_pdf(file_path)

    if ext in [".jpg", ".jpeg", ".png", ".webp"]:
        return extract_text_from_image(file_path)

    return ""


def extract_draft_items_from_prescription(
    prescription: Prescription,
) -> list[PrescriptionItem]:
    """
    Extract prescription text and create medicine drafts.
    All drafts require patient review.
    """

    file_path = prescription.file.path
    raw_text = extract_prescription_text(file_path)

    prescription.extracted_text = raw_text

    created_items = []

    if raw_text:
        for line in raw_text.splitlines():

            cleaned = line.strip()

            if not cleaned:
                continue

            match = MED_LINE_PATTERN.search(cleaned)

            if not match:
                continue

            rest = match.group("rest").strip()

            frequency = ""

            if re.search(
                r"weekly|once a week",
                rest,
                re.IGNORECASE,
            ):
                frequency = "weekly"

            elif re.search(
                r"alternate",
                rest,
                re.IGNORECASE,
            ):
                frequency = "alternate_days"

            elif re.search(
                r"daily|once daily|once a day",
                rest,
                re.IGNORECASE,
            ):
                frequency = "daily"

            duration_match = re.search(
                r"(\d+\s*(?:days|weeks|months))",
                rest,
                re.IGNORECASE,
            )

            duration = (
                duration_match.group(1)
                if duration_match
                else ""
            )

            item = PrescriptionItem.objects.create(
                prescription=prescription,
                medicine_name=match.group("name").strip()[:150],
                strength=match.group("strength").strip()[:80],
                dosage="",
                frequency=frequency,
                duration=duration,
                instructions=rest[:255],
                review_status=PrescriptionItem.PENDING_REVIEW,
            )

            created_items.append(item)

    prescription.processing_status = Prescription.EXTRACTED

    prescription.save(
        update_fields=[
            "extracted_text",
            "processing_status",
        ]
    )

    return created_items
