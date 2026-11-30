import os
import re
from pypdf import PdfReader

from apps.prescriptions.models import Prescription, PrescriptionItem

MED_LINE_PATTERN = re.compile(
    r"(?P<name>[A-Za-z][A-Za-z0-9\-\s]{2,40}?)\s+(?P<strength>\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|IU))\b(?P<rest>.*)",
    re.IGNORECASE,
)


def extract_draft_items_from_prescription(prescription: Prescription) -> list[PrescriptionItem]:
    """
    Attempt lightweight document text extraction on readable PDFs.
    Extracted entries are marked as drafts requiring explicit patient review.
    """
    file_path = prescription.file.path
    ext = os.path.splitext(file_path)[1].lower()
    raw_text = ""

    if ext == ".pdf":
        try:
            reader = PdfReader(file_path)
            chunks = [page.extract_text() or "" for page in reader.pages]
            raw_text = "\n".join(chunks).strip()
        except Exception:
            raw_text = ""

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
                if re.search(r"twice|bd|bid|2\s*times", rest, re.IGNORECASE):
                    freq = "daily"
                elif re.search(r"weekly|once a week", rest, re.IGNORECASE):
                    freq = "weekly"
                elif re.search(r"alternate", rest, re.IGNORECASE):
                    freq = "alternate_days"

                duration_match = re.search(r"(\d+\s*(?:days|weeks|months))", rest, re.IGNORECASE)
                duration = duration_match.group(1) if duration_match else ""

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
    prescription.save(update_fields=["extracted_text", "processing_status"])
    return created_items
