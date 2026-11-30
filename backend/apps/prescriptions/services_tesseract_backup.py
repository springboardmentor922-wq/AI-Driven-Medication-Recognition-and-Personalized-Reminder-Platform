
import os
import re
import pytesseract
import pymupdf

from PIL import Image
from pypdf import PdfReader

from apps.prescriptions.models import Prescription, PrescriptionItem


# Windows Tesseract executable
pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)

# Tesseract English language
OCR_LANGUAGE = "eng"

MED_LINE_PATTERN = re.compile(
    r"(?P<name>[A-Za-z][A-Za-z0-9\-\s]{2,40}?)\s+"
    r"(?P<strength>\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|IU))\b"
    r"(?P<rest>.*)",
    re.IGNORECASE,
)


def extract_text_from_image(file_path: str) -> str:
    """Extract text from a prescription image using Tesseract OCR."""

    try:
        with Image.open(file_path) as image:
            image = image.convert("RGB")
            return pytesseract.image_to_string(
                image,
                lang=OCR_LANGUAGE
            ).strip()
    except Exception as error:
        print(f"Image OCR error: {error}")
        return ""


def extract_text_from_pdf(file_path: str) -> str:
    """
    First try extracting selectable PDF text using pypdf.
    If no readable text exists, use Tesseract OCR on PDF pages.
    """

    raw_text = ""

    # First: try normal PDF text extraction
    try:
        reader = PdfReader(file_path)
        chunks = [page.extract_text() or "" for page in reader.pages]
        raw_text = "\n".join(chunks).strip()
    except Exception as error:
        print(f"PDF text extraction error: {error}")

    if raw_text:
        return raw_text

    # Second: OCR scanned PDF pages
    try:
        document = pymupdf.open(file_path)
        chunks = []

        for page in document:
            pixmap = page.get_pixmap(
                matrix=pymupdf.Matrix(2, 2),
                alpha=False
            )

            image = Image.frombytes(
                "RGB",
                [pixmap.width, pixmap.height],
                pixmap.samples
            )

            page_text = pytesseract.image_to_string(
                image,
                lang=OCR_LANGUAGE
            )

            chunks.append(page_text)

        document.close()
        return "\n".join(chunks).strip()

    except Exception as error:
        print(f"Scanned PDF OCR error: {error}")
        return ""


def extract_prescription_text(file_path: str) -> str:
    """Choose the correct extraction method based on file extension."""

    ext = os.path.splitext(file_path)[1].lower()

    if ext == ".pdf":
        return extract_text_from_pdf(file_path)

    if ext in [".jpg", ".jpeg", ".png", ".webp"]:
        return extract_text_from_image(file_path)

    return ""


def extract_draft_items_from_prescription(
    prescription: Prescription
) -> list[PrescriptionItem]:
    """
    Extract prescription text and create medicine drafts.
    All extracted medicines require patient review.
    """

    file_path = prescription.file.path

    raw_text = extract_prescription_text(file_path)

    prescription.extracted_text = raw_text

    created_items: list[PrescriptionItem] = []

    if raw_text:
        for line in raw_text.splitlines():

            cleaned = line.strip()

            if not cleaned:
                continue

            match = MED_LINE_PATTERN.search(cleaned)

            if match:
                rest = match.group("rest").strip()

                freq = "daily"

                if re.search(
                    r"weekly|once a week",
                    rest,
                    re.IGNORECASE
                ):
                    freq = "weekly"

                elif re.search(
                    r"alternate",
                    rest,
                    re.IGNORECASE
                ):
                    freq = "alternate_days"

                duration_match = re.search(
                    r"(\d+\s*(?:days|weeks|months))",
                    rest,
                    re.IGNORECASE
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
                    dosage="1 tablet",
                    frequency=freq,
                    duration=duration,
                    instructions=rest[:255],
                    review_status=PrescriptionItem.PENDING_REVIEW,
                )

                created_items.append(item)

    prescription.processing_status = Prescription.EXTRACTED

    prescription.save(
        update_fields=[
            "extracted_text",
            "processing_status"
        ]
    )

    return created_items
