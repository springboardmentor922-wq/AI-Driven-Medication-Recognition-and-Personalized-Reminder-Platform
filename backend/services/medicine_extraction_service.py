
import re


def clean_value(value):
    """Clean extracted field values."""

    if not value:
        return None

    value = re.sub(r"\s+", " ", value).strip()
    value = value.strip(" \t:;-|_")

    return value if value else None


def extract_labeled_value(text, labels):
    """
    Extract a value appearing after a printed field label.

    A colon or hyphen is required to avoid treating merged OCR
    labels as reliable medicine information.
    """

    for label in labels:
        pattern = (
            rf"(?im)^\s*{label}\s*[:\-]\s*(.+?)\s*$"
        )

        match = re.search(pattern, text)

        if match:
            return clean_value(match.group(1))

    return None


def extract_strength(text, detected_strengths=None):
    """Extract medicine strength."""

    if detected_strengths:
        for strength in detected_strengths:
            cleaned = clean_value(strength)
            if cleaned:
                return cleaned

    pattern = (
        r"\b\d+(?:\.\d+)?\s*"
        r"(?:mg|mcg|μg|ug|g|ml|%|IU|units?)\b"
    )

    match = re.search(
        pattern,
        text,
        flags=re.IGNORECASE
    )

    return clean_value(match.group(0)) if match else None


def extract_route(text):
    """Extract route of administration."""

    labeled_route = extract_labeled_value(
        text,
        [r"route", r"administration route"]
    )

    if labeled_route:
        return labeled_route

    if re.search(
        r"\bfor oral use only\b|\boral use only\b",
        text,
        flags=re.IGNORECASE
    ):
        return "Oral"

    return None


def extract_structured_medicine_information(
    extracted_text: str,
    detected_strengths=None
) -> dict:
    """
    Convert OCR text into structured medicine information.

    This function does not guess missing values.
    All extracted information must be manually verified.
    """

    text = extracted_text or ""

    medicine_name = extract_labeled_value(
        text,
        [r"medicine\s*name", r"medication\s*name"]
    )

    brand_name = extract_labeled_value(
        text,
        [r"brand\s*name", r"brand"]
    )

    strength = extract_strength(
        text,
        detected_strengths
    )

    medicine_form = extract_labeled_value(
        text,
        [r"form", r"dosage\s*form", r"medicine\s*form"]
    )

    dosage = extract_labeled_value(
        text,
        [r"dosage", r"dose"]
    )

    frequency = extract_labeled_value(
        text,
        [r"frequency", r"how\s*often"]
    )

    duration = extract_labeled_value(
        text,
        [r"duration", r"treatment\s*duration"]
    )

    route = extract_route(text)

    structured_data = {
        "medicine_name": medicine_name,
        "brand_name": brand_name,
        "strength": strength,
        "form": medicine_form,
        "dosage": dosage,
        "frequency": frequency,
        "duration": duration,
        "route": route
    }

    missing_fields = [
        field
        for field, value in structured_data.items()
        if value is None
    ]

    return {
        "structured_data": structured_data,
        "missing_fields": missing_fields,
        "requires_manual_verification": True
    }
