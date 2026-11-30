
import os
import re

import easyocr
import numpy as np
import pymupdf

from PIL import Image, ImageOps, ImageEnhance, ImageFilter
from pypdf import PdfReader

from apps.prescriptions.models import Prescription, PrescriptionItem


# Load EasyOCR only when needed.
_ocr_reader = None


def get_ocr_reader():
    """Create EasyOCR reader once and reuse it."""

    global _ocr_reader

    if _ocr_reader is None:
        _ocr_reader = easyocr.Reader(["en"], gpu=False)

    return _ocr_reader


MED_LINE_PATTERN = re.compile(
    r"(?P<name>[A-Za-z][A-Za-z0-9\-\s]{2,40}?)\s+"
    r"(?P<strength>\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|IU))\b"
    r"(?P<rest>.*)",
    re.IGNORECASE,
)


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


def recognize_with_easyocr(image):
    """Recognize text using EasyOCR."""

    try:
        image_array = np.array(image)

        results = get_ocr_reader().readtext(
            image_array,
            detail=1,
            paragraph=False,
        )
        recognized = [
            (text.strip(), float(confidence))
            for box, text, confidence in results
            if text.strip()
        ]
        print("\n".join(text for text, _ in recognized))
        return recognized

    except Exception as error:
        print(f"EasyOCR error: {error}")
        return []


def recognize_image(image):
    """Recognize text from an image using EasyOCR."""

    image = preprocess_image(image)
    return recognize_with_easyocr(image)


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
