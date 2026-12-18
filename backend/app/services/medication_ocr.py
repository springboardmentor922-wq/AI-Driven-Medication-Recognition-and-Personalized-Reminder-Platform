import io
import os
import re
import shutil
import time
from typing import Any

import pytesseract
from PIL import (
    Image,
    ImageDraw,
    ImageEnhance,
    ImageFilter,
    ImageOps,
    ImageFont,
    UnidentifiedImageError,
)
from pytesseract import Output


MAX_IMAGE_PIXELS = 20_000_000
MAX_IMAGE_WIDTH = 2800
MIN_PROCESSING_DIMENSION = 1400

OCR_TIMEOUT_SECONDS = 10
TOTAL_OCR_TIMEOUT_SECONDS = 25

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


class InvalidMedicationImage(Exception):
    pass


class MedicationOCRUnavailable(Exception):
    pass


class MedicationOCRTimeout(Exception):
    pass


def _configure_tesseract() -> None:
    configured_path = os.getenv("PILLSYNC_TESSERACT_CMD")

    if configured_path:
        if not os.path.isfile(configured_path):
            raise MedicationOCRUnavailable(
                "Configured Tesseract executable was not found."
            )
        pytesseract.pytesseract.tesseract_cmd = configured_path
        return

    discovered_path = shutil.which("tesseract")

    if discovered_path:
        pytesseract.pytesseract.tesseract_cmd = discovered_path
        return

    windows_default = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

    if os.path.isfile(windows_default):
        pytesseract.pytesseract.tesseract_cmd = windows_default
        return

    raise MedicationOCRUnavailable(
        "The local OCR engine is not available."
    )


def _load_valid_image(image_bytes: bytes) -> Image.Image:
    try:
        with Image.open(io.BytesIO(image_bytes)) as verification_image:
            if verification_image.format not in ALLOWED_FORMATS:
                raise InvalidMedicationImage(
                    "Use a JPEG, PNG, or WebP image."
                )

            width, height = verification_image.size

            if width <= 0 or height <= 0:
                raise InvalidMedicationImage(
                    "The image dimensions are invalid."
                )

            if width * height > MAX_IMAGE_PIXELS:
                raise InvalidMedicationImage(
                    "The image resolution is too large. Use an image "
                    "with 20 megapixels or fewer."
                )

            verification_image.verify()

        with Image.open(io.BytesIO(image_bytes)) as source:
            corrected = ImageOps.exif_transpose(source)
            corrected.load()

            if corrected.width * corrected.height > MAX_IMAGE_PIXELS:
                raise InvalidMedicationImage(
                    "The corrected image resolution is too large."
                )

            return corrected.convert("RGB")

    except InvalidMedicationImage:
        raise
    except (
        UnidentifiedImageError,
        OSError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
        ValueError,
    ):
        raise InvalidMedicationImage(
            "The uploaded file is not a valid or readable image."
        ) from None


def _prepare_base_image(image: Image.Image) -> Image.Image:
    prepared = ImageOps.grayscale(image)
    prepared = ImageOps.autocontrast(prepared, cutoff=1)

    longest_dimension = max(prepared.size)

    if longest_dimension > MAX_IMAGE_WIDTH:
        scale = MAX_IMAGE_WIDTH / longest_dimension
        prepared = prepared.resize(
            (
                max(1, int(prepared.width * scale)),
                max(1, int(prepared.height * scale)),
            ),
            Image.Resampling.LANCZOS,
        )

    elif longest_dimension < MIN_PROCESSING_DIMENSION:
        scale = min(
            2.0,
            MIN_PROCESSING_DIMENSION / longest_dimension,
        )
        prepared = prepared.resize(
            (
                max(1, int(prepared.width * scale)),
                max(1, int(prepared.height * scale)),
            ),
            Image.Resampling.LANCZOS,
        )

    return prepared


def _otsu_threshold(image: Image.Image) -> int:
    histogram = image.histogram()

    total = sum(histogram)
    weighted_total = sum(
        value * count for value, count in enumerate(histogram)
    )

    background_weight = 0
    background_sum = 0
    maximum_variance = -1.0
    threshold = 128

    for value, count in enumerate(histogram):
        background_weight += count

        if background_weight == 0:
            continue

        foreground_weight = total - background_weight

        if foreground_weight == 0:
            break

        background_sum += value * count

        background_mean = background_sum / background_weight
        foreground_mean = (
            weighted_total - background_sum
        ) / foreground_weight

        variance = (
            background_weight
            * foreground_weight
            * (background_mean - foreground_mean) ** 2
        )

        if variance > maximum_variance:
            maximum_variance = variance
            threshold = value

    return threshold


def _build_candidates(base: Image.Image):
    sharpened = base.filter(
        ImageFilter.UnsharpMask(
            radius=1.5,
            percent=150,
            threshold=3,
        )
    )

    contrast = ImageEnhance.Contrast(base).enhance(1.3)

    threshold = _otsu_threshold(contrast)
    binary = contrast.point(
        lambda pixel: 255 if pixel > threshold else 0
    )

    denoised = base.filter(ImageFilter.MedianFilter(size=3))
    high_contrast = ImageEnhance.Contrast(base).enhance(1.65)

    return [
        ("grayscale_psm3", base, 3),
        ("grayscale_psm4", base, 4),
        ("sparse_text_psm11", base, 11),
        ("denoised_psm6", denoised, 6),
        ("sharpened_psm11", sharpened, 11),
        ("high_contrast_psm4", high_contrast, 4),
        ("threshold_psm11", binary, 11),
    ]


def _extract_candidate(
    image: Image.Image,
    page_mode: int,
    timeout: int,
) -> dict[str, Any]:

    data = pytesseract.image_to_data(
        image,
        lang="eng",
        config=f"--oem 3 --psm {page_mode}",
        output_type=Output.DICT,
        timeout=timeout,
    )

    grouped_lines = {}
    confidence_values = []
    words = []

    for index, raw_word in enumerate(data["text"]):
        word = raw_word.strip()

        if not word:
            continue

        try:
            confidence = float(data["conf"][index])
        except (TypeError, ValueError):
            continue

        if confidence < 0:
            continue

        block = data["block_num"][index]
        paragraph = data["par_num"][index]
        line = data["line_num"][index]

        key = (block, paragraph, line)

        grouped_lines.setdefault(key, []).append(word)

        words.append(word)
        confidence_values.append(confidence)

    formatted_lines = []
    previous_group = None

    for key, line_words in grouped_lines.items():
        current_group = key[:2]

        if (
            previous_group is not None
            and current_group != previous_group
            and formatted_lines
        ):
            formatted_lines.append("")

        formatted_lines.append(" ".join(line_words))
        previous_group = current_group

    extracted_text = "\n".join(formatted_lines).strip()

    average_confidence = (
        round(sum(confidence_values) / len(confidence_values), 2)
        if confidence_values
        else None
    )

    return {
        "extracted_text": extracted_text,
        "word_count": len(words),
        "average_confidence": average_confidence,
        "line_count": len(grouped_lines),
    }


def _select_best_candidate(results):
    if not results:
        return None

    maximum_words = max(
        item["word_count"] for item in results
    )

    for item in results:
        confidence = item["average_confidence"] or 0

        coverage = (
            item["word_count"] / maximum_words
            if maximum_words
            else 0
        )

        line_score = min(item.get("line_count", 0) / 5, 1.0) * 100
        # Avoid selecting a tiny high-confidence fragment over a fuller label.
        item["_selection_score"] = round(
            0.60 * confidence + 0.30 * coverage * 100 + 0.10 * line_score,
            2,
        )

    return max(
        results,
        key=lambda item: (
            item["_selection_score"],
            item["average_confidence"] or 0,
            item["word_count"],
        ),
    )




def parse_medication_suggestions(extracted_text: str) -> dict[str, Any]:
    """Extract conservative medicine hints from numbered or ordinary OCR text."""
    text = extracted_text or ""
    lines = [
        re.sub(r"\s+", " ", line).strip(" :-|\t")
        for line in text.splitlines()
    ]
    lines = [line for line in lines if line]

    strength_pattern = re.compile(
        r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|ug|g|gm|ml|%|iu|units?)\b",
        re.IGNORECASE,
    )
    type_pattern = re.compile(
        r"\b(tablets?|tabs?|capsules?|caps?|syrup|suspension|"
        r"injections?|inhaler|drops?|cream|ointment|gel|solution)\b",
        re.IGNORECASE,
    )

    def normalize_type(value: str) -> str:
        token = value.lower().strip()
        if token.startswith("tab"):
            return "Tablet"
        if token.startswith("cap"):
            return "Capsule"
        if token in {"syrup", "suspension"}:
            return "Syrup"
        if token.startswith("injection"):
            return "Injection"
        if token == "inhaler":
            return "Inhaler"
        if token.startswith("drop"):
            return "Drops"
        if token in {"cream", "ointment", "gel"}:
            return "Cream"
        if token == "solution":
            return "Other"
        return ""

    def normalize_date(value: str) -> str:
        from datetime import datetime

        value = value.strip()
        for pattern, fmt in (
            (r"\d{2}/\d{2}/\d{4}", "%d/%m/%Y"),
            (r"\d{4}-\d{2}-\d{2}", "%Y-%m-%d"),
        ):
            if re.fullmatch(pattern, value):
                try:
                    return datetime.strptime(value, fmt).strftime("%Y-%m-%d")
                except ValueError:
                    return ""
        return ""

    def empty_medicine(name: str = "") -> dict[str, Any]:
        return {
            "name": name[:150],
            "dosage": "",
            "medicine_type": "",
            "frequency": "",
            "quantity": "",
            "health_condition": "",
            "start_date": "",
            "end_date": "",
            "instructions": "",
        }

    medicines = []

    # Numbered prescription sections. Field values are read from their
    # own lines so unrelated footer text cannot leak into the final field.
    header_pattern = re.compile(
        r"(?im)^\s*(?:medicine|medication)\s*#?\s*\d{1,3}\s*[:.)-]\s*([^\r\n]*)"
    )
    headers = list(header_pattern.finditer(text))

    if headers:
        # Recognize field labels anywhere, including mid-line OCR fields.
        field_pattern = re.compile(
            r"(?<![A-Za-z])(dosage\s*/?\s*strength|medicine\s*type|"
            r"start\s*date|end\s*date|frequency|instructions?|"
            r"quantity|health\s*condition)\s*:\s*",
            re.IGNORECASE,
        )

        for section_index, header in enumerate(headers):
            section_end = (
                headers[section_index + 1].start()
                if section_index + 1 < len(headers)
                else len(text)
            )
            section = text[header.end():section_end]
            field_matches = list(field_pattern.finditer(section))

            # The existing header regex captures the medicine name.
            name = re.sub(
                r"\s+", " ", header.group(1)
            ).strip(" :-|\t\r\n")

            if not name:
                name_text = (
                    section[:field_matches[0].start()]
                    if field_matches else section
                )
                name = re.sub(
                    r"\s+", " ", name_text
                ).strip(" :-|\t\r\n")

            medicine = empty_medicine(name)

            for field_index, field_match in enumerate(field_matches):
                value_start = field_match.end()
                value_end = (
                    field_matches[field_index + 1].start()
                    if field_index + 1 < len(field_matches)
                    else len(section)
                )
                raw_value = section[value_start:value_end]

                # Avoid carrying unrelated footer lines into the last field.
                if field_index + 1 == len(field_matches):
                    raw_lines = raw_value.splitlines()
                    raw_value = raw_lines[0] if raw_lines else ""

                value = re.sub(
                    r"\s+", " ", raw_value
                ).strip(" \t\r\n:|;,-")
                label = re.sub(
                    r"\s+", " ", field_match.group(1).lower()
                )

                if label.startswith("dosage"):
                    strength = strength_pattern.search(value)
                    medicine["dosage"] = (
                        strength.group(0).strip() if strength else value
                    )
                elif label == "medicine type":
                    found_type = type_pattern.search(value)
                    medicine["medicine_type"] = normalize_type(
                        found_type.group(1) if found_type else value
                    )
                elif label == "frequency":
                    medicine["frequency"] = value
                elif label == "quantity":
                    quantity_match = re.search(r"\b\d+\b", value)
                    medicine["quantity"] = (
                        quantity_match.group(0) if quantity_match else ""
                    )
                elif label == "start date":
                    medicine["start_date"] = normalize_date(value)
                elif label == "end date":
                    medicine["end_date"] = normalize_date(value)
                elif label in {"instruction", "instructions"}:
                    medicine["instructions"] = value
                elif label == "health condition":
                    medicine["health_condition"] = value

            if medicine["name"]:
                medicines.append(medicine)

    # Preserve the previous single-medicine / strength-line fallback.
    if not medicines:
        headings = {
            "medicine", "medicine label", "medication", "prescription",
            "composition", "dosage", "directions", "for demonstration only",
            "batch no", "batch number", "manufactured by", "marketed by",
            "expiry date", "mfg date", "exp date",
        }
        time_pattern = re.compile(
            r"^\d{1,2}[:.]\d{2}\s*(?:AM|PM)?$", re.IGNORECASE
        )
        seen = set()

        for index, line in enumerate(lines):
            match = strength_pattern.search(line)
            if not match:
                continue

            dosage = re.sub(r"\s+", " ", match.group(0)).strip()
            candidate = line[:match.start()]
            candidate = re.sub(
                r"^\s*\d{1,3}\s*[.)-]?\s*", "", candidate
            )
            candidate = re.sub(
                r"\b(?:ip|usp|bp|nf)\b", " ", candidate,
                flags=re.IGNORECASE,
            )
            candidate = type_pattern.sub(" ", candidate)
            candidate = re.sub(r"[^A-Za-z0-9&+().' -]", " ", candidate)
            candidate = re.sub(r"\s+", " ", candidate).strip(" -:|.")

            if (
                not candidate
                or candidate.casefold() in headings
                or not re.search(r"[A-Za-z]{3,}", candidate)
                or re.search(r"\b(?:AM|PM)\b", candidate, re.IGNORECASE)
            ):
                continue

            medicine_type = ""
            same_line_type = type_pattern.search(line)

            if same_line_type:
                medicine_type = normalize_type(same_line_type.group(1))
            else:
                next_index = index + 1
                while (
                    next_index < len(lines)
                    and time_pattern.fullmatch(lines[next_index].strip())
                ):
                    next_index += 1

                if next_index < len(lines):
                    next_type = type_pattern.fullmatch(
                        lines[next_index].strip(" .,:;")
                    )
                    if next_type:
                        medicine_type = normalize_type(next_type.group(1))

            key = (candidate.casefold(), dosage.casefold())
            if key in seen:
                continue
            seen.add(key)

            medicine = empty_medicine(candidate)
            medicine["dosage"] = dosage[:100]
            medicine["medicine_type"] = medicine_type
            medicines.append(medicine)

    first = medicines[0] if medicines else {}

    return {
        "name": first.get("name", ""),
        "dosage": first.get("dosage", ""),
        "medicine_type": first.get("medicine_type", ""),
        "frequency": first.get("frequency", ""),
        "quantity": first.get("quantity", ""),
        "health_condition": first.get("health_condition", ""),
        "start_date": first.get("start_date", ""),
        "end_date": first.get("end_date", ""),
        "instructions": first.get("instructions", ""),
        "medicines": medicines,
        "medicine_count": len(medicines),
        "review_required": True,
    }

def _has_confident_consensus(results) -> bool:
    if len(results) < 2:
        return False

    first, second = results[-2:]

    for item in (first, second):
        if item["word_count"] < 30:
            return False
        confidence = item["average_confidence"]
        if confidence is None or confidence < 85:
            return False

    import re

    first_tokens = set(re.findall(
        "[a-z0-9]+", first["extracted_text"].lower()
    ))
    second_tokens = set(re.findall(
        "[a-z0-9]+", second["extracted_text"].lower()
    ))

    union = first_tokens | second_tokens
    if not union:
        return False

    return len(first_tokens & second_tokens) / len(union) >= 0.85


def recognize_medication_image(image_bytes: bytes) -> dict[str, Any]:
    if not image_bytes:
        raise InvalidMedicationImage(
            "The uploaded image is empty."
        )

    original = _load_valid_image(image_bytes)

    try:
        _configure_tesseract()

        base = _prepare_base_image(original)
        candidates = _build_candidates(base)

        deadline = time.monotonic() + TOTAL_OCR_TIMEOUT_SECONDS

        results = []
        attempted = 0

        for candidate_index, (method, candidate_image, page_mode) in enumerate(candidates):
            remaining = deadline - time.monotonic()

            if remaining <= 0:
                break

            timeout = max(
                1,
                min(OCR_TIMEOUT_SECONDS, int(remaining)),
            )

            attempted += 1

            try:
                result = _extract_candidate(
                    candidate_image,
                    page_mode,
                    timeout,
                )

            except RuntimeError as exc:
                if "timeout" in str(exc).lower():
                    if time.monotonic() >= deadline:
                        break
                    continue

                raise

            if result["word_count"] > 0:
                result["method"] = method
                result["page_mode"] = page_mode
                results.append(result)

            if candidate_index == 1 and _has_confident_consensus(results):
                break

        if not results:
            if time.monotonic() >= deadline:
                raise MedicationOCRTimeout(
                    "Image recognition took too long. Try a clearer image."
                )

            raise MedicationOCRUnavailable(
                "The OCR engine could not extract readable text."
            )

        best = _select_best_candidate(results)

        confidence = best["average_confidence"]

        warning = (
            "OCR suggestions may contain errors. Verify all information "
            "against the original medicine packaging or prescription."
        )

        if confidence is None or confidence < 60:
            warning += (
                " Recognition confidence is low. Do not rely on this "
                "result to identify medicines or determine dosage."
            )

        return {
            "extracted_text": best["extracted_text"],
            "word_count": best["word_count"],
            "average_confidence": confidence,
            "language": "eng",
            "image_dimensions": {
                "width": base.width,
                "height": base.height,
            },
            "review_required": True,
            "message": warning,
            "ocr_method": best["method"],
            "page_segmentation_mode": best["page_mode"],
            "passes_attempted": attempted,
            "suggestions": parse_medication_suggestions(best["extracted_text"]),
        }

    except InvalidMedicationImage:
        raise
    except MedicationOCRTimeout:
        raise
    except pytesseract.pytesseract.TesseractNotFoundError:
        raise MedicationOCRUnavailable(
            "The local OCR engine could not be started."
        ) from None
    except pytesseract.TesseractError:
        raise MedicationOCRUnavailable(
            "The OCR engine encountered a processing error."
        ) from None
    except RuntimeError as exc:
        if "timeout" in str(exc).lower():
            raise MedicationOCRTimeout(
                "Image recognition took too long. Try a clearer image."
            ) from None

        raise MedicationOCRUnavailable(
            "The local OCR engine could not process the image."
        ) from None


def run_synthetic_tests() -> None:
    _configure_tesseract()

    canvas = Image.new("RGB", (1400, 700), "white")
    draw = ImageDraw.Draw(canvas)

    font_path = r"C:\Windows\Fonts\arial.ttf"

    try:
        font = ImageFont.truetype(font_path, 42)
    except OSError:
        font = ImageFont.load_default()

    lines = [
        "MEDICINE LABEL",
        "Paracetamol 500 mg",
        "Tablet",
        "For demonstration only",
    ]

    y = 80

    for line in lines:
        draw.text((80, y), line, fill="black", font=font)
        y += 120

    buffer = io.BytesIO()
    canvas.save(buffer, format="PNG")

    result = recognize_medication_image(buffer.getvalue())

    assert result["word_count"] >= 4, result
    assert result["extracted_text"], result
    assert result["review_required"] is True
    assert "\n" in result["extracted_text"], result
    assert result["passes_attempted"] >= 1
    assert result["page_segmentation_mode"] in (3, 4, 6, 11, 12)

    print("\nSYNTHETIC OCR TEST: PASSED")
    print("Extracted text:\n", result["extracted_text"])
    print("Word count:", result["word_count"])
    print("Confidence:", result["average_confidence"])
    print("Selected method:", result["ocr_method"])
    print("Segmentation mode:", result["page_segmentation_mode"])
    print("Passes attempted:", result["passes_attempted"])

    try:
        recognize_medication_image(b"not-an-image")
    except InvalidMedicationImage:
        print("INVALID IMAGE TEST: PASSED")
    else:
        raise AssertionError("Invalid image was not rejected.")

    print("\nALL SYNTHETIC OCR TESTS PASSED")


if __name__ == "__main__":
    run_synthetic_tests()
