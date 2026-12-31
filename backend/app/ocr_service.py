
import os
import re
import io

import pytesseract

from PIL import (
    Image,
    ImageOps,
    ImageFilter,
    ImageEnhance,
    UnidentifiedImageError
)

TESSERACT_PATH = os.getenv(
    "TESSERACT_CMD",
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)

pytesseract.pytesseract.tesseract_cmd = TESSERACT_PATH

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000
def extract_medicine_candidates(lines: list[str]) -> list[dict]:
    strength_pattern = re.compile(
        r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml)\b",
        re.IGNORECASE
    )

    frequency_pattern = re.compile(
        r"\b(?:once|twice|thrice)\s+(?:daily|a day)"
        r"|\b\d+\s*times\s+(?:daily|a day)",
        re.IGNORECASE
    )

    candidates = []

    for line in lines:
        strength = strength_pattern.search(line)

        if not strength:
            continue

        # Possible name appearing before the strength.
        name = line[:strength.start()].strip(" :-\t")

        # Remove common numbering and dosage-form prefixes.
        name = re.sub(
            r"^\s*(?:\d+[.)]\s*)?"
            r"(?:tablet|tab|capsule|cap|syrup)\s*",
            "",
            name,
            flags=re.IGNORECASE
        ).strip()

        if not name or not re.search(r"[A-Za-z]", name):
            continue

        frequency = frequency_pattern.search(line)

        candidates.append({
            "medication_name": name,
            "strength": strength.group(),
            "frequency": frequency.group() if frequency else None,
            "source_line": line
        })

    return candidates
def extract_medicine_text(image_bytes: bytes) -> dict:

    if not image_bytes:
        raise ValueError("Image is empty")

    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Image exceeds 5 MB")

    try:
        with Image.open(io.BytesIO(image_bytes)) as source:

            if source.format not in ("PNG", "JPEG", "WEBP"):
                raise ValueError("Unsupported image format")

            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise ValueError("Image dimensions too large")

            source.load()
            image = ImageOps.exif_transpose(source).convert("L")

    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("Invalid image file") from exc

    # Upscale small images.
    if image.width < 1800:
        scale = min(3, 1800 / image.width)
        image = image.resize(
            (
                int(image.width * scale),
                int(image.height * scale)
            ),
            Image.Resampling.LANCZOS
        )

    # Improve contrast and sharpness.
    image = ImageOps.autocontrast(image, cutoff=1)
    image = ImageEnhance.Contrast(image).enhance(1.5)
    image = image.filter(ImageFilter.SHARPEN)

    # Create original and thresholded image variants.
    threshold = image.point(
        lambda pixel: 255 if pixel > 160 else 0
    )

    variants = [image, threshold]

    # Avoid arbitrary diagonal rotations.
    angles = (0, 90, 180, 270)

    results = []

    for variant_index, variant in enumerate(variants):

        for angle in angles:

            rotated = variant.rotate(
                angle,
                expand=True,
                fillcolor=255
            )

            for psm in (3, 6, 11):

                try:
                    text = pytesseract.image_to_string(
                        rotated,
                        lang="eng",
                        config=f"--oem 3 --psm {psm}",
                        timeout=15
                    ).strip()

                except pytesseract.TesseractError:
                    continue

                if text:
                    results.append({
                        "text": text,
                        "angle": angle,
                        "psm": psm,
                        "variant": variant_index
                    })

    if not results:
        raw_text = ""
    else:
        def score(result):
            text = result["text"]

            medicine_terms = len(re.findall(
                r"\b(tablet|capsule|syrup|medicine|prescription|"
                r"patient|dosage|frequency|paracetamol)\b",
                text,
                re.IGNORECASE
            ))

            structured_terms = len(re.findall(
                r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|tablets?)\b",
                text,
                re.IGNORECASE
            ))

            readable = sum(
                char.isalnum() for char in text
            )

            return (
                medicine_terms * 5
                + structured_terms * 8
                + min(readable, 500) / 100
            )

        best = max(results, key=score)
        raw_text = best["text"]

    lines = [
        line.strip()
        for line in raw_text.splitlines()
        if line.strip()
    ]

    # Extract strength candidates.
    strength_pattern = (
        r"\b(\d+(?:\.\d+)?)\s*"
        r"(mg|mcg|g|ml)\b"
    )

    matches = re.findall(
        strength_pattern,
        raw_text,
        flags=re.IGNORECASE
    )

    strengths = list(dict.fromkeys(
        f"{number} {unit.lower()}"
        for number, unit in matches
    ))
    # Extract quantity candidates.
    quantity_matches = re.findall(
        r"\b(\d+)\s+"
        r"(tablets?|capsules?|units?)\b",
        raw_text,
        flags=re.IGNORECASE
    )

    quantities = list(dict.fromkeys(
        f"{number} {unit.title()}"
        for number, unit in quantity_matches
    ))

    # Extract frequency candidates.
    frequency_patterns = (
        r"\bonce\s+daily\b",
        r"\bonce\s+a\s+day\b",
        r"\btwice\s+daily\b",
        r"\btwice\s+a\s+day\b",
        r"\bthree\s+times\s+daily\b",
        r"\bthrice\s+daily\b",
        r"\b\d+\s*times\s+daily\b"
    )

    frequencies = []

    for pattern in frequency_patterns:
        found = re.findall(
            pattern,
            raw_text,
            flags=re.IGNORECASE
        )
        frequencies.extend(found)

    frequencies = list(dict.fromkeys(frequencies))
    # Extract food instructions.
    instructions = []
    instruction_pattern = (
        r"\b(?:before|after|with)\s+"
        r"(?:food|breakfast|lunch|dinner|meals?)\b"
    )

    for match in re.finditer(
        instruction_pattern,
        raw_text,
        flags=re.IGNORECASE
    ):
        instructions.append(match.group().title())
    instructions = list(dict.fromkeys(instructions))
    return {
        "raw_text": raw_text,
	"medicine_candidates": extract_medicine_candidates(lines),
        "lines": lines,
        "strength_candidates": strengths,
        "quantity_candidates": quantities,
        "frequency_candidates": list(dict.fromkeys(frequencies)),
        "instruction_candidates": instructions,
        "requires_user_confirmation": True
    }
