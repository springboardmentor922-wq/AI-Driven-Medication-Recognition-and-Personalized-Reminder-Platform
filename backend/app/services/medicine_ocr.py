import re
from datetime import date
from typing import Any


_FORM_PATTERNS = {
    "tablet": r"\b(?:tablets?|tab(?:let)?s?|caplets?)\b",
    "capsule": r"\b(?:capsules?|softgels?)\b",
    "syrup": r"\bsyrups?\b",
    "liquid": r"\b(?:liquids?|suspensions?|solutions?|elixirs?)\b",
    "injection": r"\b(?:injections?|injectable|vials?|ampoules?|inj\.?)\b",
    "drops": r"\bdrops?\b",
    "cream": r"\bcreams?\b",
    "ointment": r"\bointments?\b",
    "inhaler": r"\binhalers?\b",
    "patch": r"\bpatch(?:es)?\b",
}

_NUMBER_WORDS = {
    "one": "1",
    "two": "2",
    "three": "3",
    "four": "4",
    "half": "0.5",
}


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    value = re.sub(r"\s+", " ", value).strip(" \t\r\n:;,.")
    return value or None


def _capture(text: str, patterns: tuple[str, ...]) -> str | None:
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE | re.MULTILINE)
        if match:
            value = _clean(match.group(1))
            if value:
                return value
    return None


def _parse_date_with_precision(text: str, label_pattern: str) -> tuple[date | None, bool]:
    month_names = {
        "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
        "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
    }
    label_match = re.search(
        rf"\b(?:{label_pattern})\s*[:.]?\s*([^\n,;]+)",
        text,
        re.IGNORECASE,
    )
    if not label_match:
        return None, False
    value = label_match.group(1).strip()
    exact_day = True

    iso_full = re.search(r"^\s*(\d{4})[./-](0?[1-9]|1[0-2])[./-]([0-3]?\d)\s*$", value)
    if iso_full:
        year, month, day = (int(v) for v in iso_full.groups())
    else:
        iso_month = re.search(r"^\s*(\d{4})[./-](0?[1-9]|1[0-2])\s*$", value)
        if iso_month:
            year, month = (int(v) for v in iso_month.groups())
            day = 31
            exact_day = False
        else:
            numeric = re.search(
                r"^\s*([0-3]?\d)[./-]([0-3]?\d)[./-](\d{2}|\d{4})\s*$",
                value,
            )
            if numeric:
                first, second, year_value = (int(v) for v in numeric.groups())
                year = year_value + 2000 if year_value < 100 else year_value
                if first > 12 and second <= 12:
                    day, month = first, second
                elif first <= 12 and second <= 31:
                    month, day = first, second
                else:
                    return None, False
            else:
                month_year_num = re.search(
                    r"^\s*(0?[1-9]|1[0-2])[./-](\d{2}|\d{4})\s*$",
                    value,
                )
                if month_year_num:
                    month, year_value = (int(v) for v in month_year_num.groups())
                    day = 31
                    year = year_value + 2000 if year_value < 100 else year_value
                    exact_day = False
                else:
                    day_first = re.search(
                        r"(0?[1-9]|[12]\d|3[01])\s+([A-Za-z]{3,9})[\s,./-]+(\d{2}|\d{4})",
                        value,
                    )
                    if day_first:
                        day_str, month_name, year_value_str = day_first.groups()
                        day = int(day_str)
                        month = month_names.get(month_name.lower()[:3], 0)
                        year_value = int(year_value_str)
                        year = year_value + 2000 if year_value < 100 else year_value
                    else:
                        month_year = re.search(
                            r"([A-Za-z]{3,9})[\s./-]*(\d{2}|\d{4})",
                            value,
                        )
                        if not month_year:
                            return None, False
                        month = month_names.get(month_year.group(1).lower()[:3], 0)
                        year_value = int(month_year.group(2))
                        year = year_value + 2000 if year_value < 100 else year_value
                        day = 31
                        exact_day = False

    try:
        from calendar import monthrange
        day = min(day, monthrange(year, month)[1])
        return date(year, month, day), exact_day
    except (ValueError, OverflowError):
        return None, False


def _parse_date(text: str, label_pattern: str) -> date | None:
    parsed, _ = _parse_date_with_precision(text, label_pattern)
    return parsed


_STRENGTH_RE = re.compile(
    r"\b(\d+(?:[.,]\d+)?)\s*(mcg|µg|μg|mg|g|ml|iu|units?|%)\b",
    re.IGNORECASE,
)
_MEDICINE_LABEL_RE = re.compile(
    r"^\s*(?:medicine|product|drug)(?:\s+name)?(?:\s*#?\s*\d+)?\s*[:#-]?\s*(.+)$",
    re.IGNORECASE,
)
_METADATA_LINE_RE = re.compile(
    r"^\s*(?:brand|generic|active|contains|each\b|composition|"
    r"manufacturer|manufactured|marketed|batch|lot\b|mfg\b|dom\b|exp\b|"
    r"expiry|use\s+before|best\s+before|storage|store\b|pack\s*size|"
    r"quantity|total\s+content|strength|directions?|dosage|take\b|indication|"
    r"condition|warning|caution|ingredients?)\b",
    re.IGNORECASE,
)
_PATIENT_HEADER_RE = re.compile(
    r"^\s*(?:patient|name|address|age|sex|dob|date of birth|mrn|"
    r"hospital|clinic|prescription|ref[.:]?)\b[^A-Za-z]{0,3}",
    re.IGNORECASE,
)
_RX_PREFIX_RE = re.compile(r"^\s*rx\s*[:#-]?\s*", re.IGNORECASE)
_FORM_PREFIX_RE = re.compile(
    r"^\s*(?:tab(?:let)?s?|cap(?:sule)?s?|syr(?:up)?|inj(?:ection)?|susp(?:ension)?)\.?\s+",
    re.IGNORECASE,
)
_PHYSICIAN_RE = re.compile(
    r"^\s*(?:dr\.?\s|physician|license|reg(?:istration)?\s*(?:no|number)?|"
    r"council|signature|signed\s+by|prescribing\s+doctor|qualification)\b",
    re.IGNORECASE,
)
_RULED_LINE_RE = re.compile(r"^[\s\-=_•●★★*]{5,}$")
_HOSPITAL_HEADER_RE = re.compile(
    r"^\s*(?:hospital|clinic|medical\s+center|health\s+care|pharmacy)\b",
    re.IGNORECASE,
)
_COMPANY_WORD_RE = re.compile(
    r"\b(?:pharma(?:ceuticals?)?|laborator(?:y|ies)|healthcare|"
    r"industr(?:y|ies)|pvt\.?|limited|ltd\.?|inc\.?|corporation|"
    r"manufacturer|manufactured|marketed)\b",
    re.IGNORECASE,
)


def _is_non_medicine_line(line: str) -> bool:
    if not line or not line.strip():
        return True
    if _PATIENT_HEADER_RE.search(line):
        return True
    if _RX_PREFIX_RE.match(line):
        remainder = _RX_PREFIX_RE.sub("", line).strip()
        if not remainder or re.match(r"^(?:#?\d+|date\b|no\.?\b)", remainder, re.IGNORECASE):
            return True
    if _PHYSICIAN_RE.search(line):
        return True
    if _RULED_LINE_RE.search(line.strip()):
        return True
    if _HOSPITAL_HEADER_RE.search(line):
        return True
    return False


def _is_product_line(line: str) -> bool:
    if not line or _METADATA_LINE_RE.search(line) or _COMPANY_WORD_RE.search(line):
        return False
    if any(
        re.fullmatch(pattern, line.strip(), re.IGNORECASE)
        for pattern in _FORM_PATTERNS.values()
    ):
        return False
    letters = re.findall(r"[A-Za-z]{2,}", line)
    return bool(letters) and len(line) <= 100


def _candidate_name(line: str) -> str | None:
    labelled = _MEDICINE_LABEL_RE.match(line)
    if labelled:
        return _clean(labelled.group(1))

    unnumbered = re.sub(r"^\s*\d+\s*[.)-]\s*", "", line)
    unnumbered = _RX_PREFIX_RE.sub("", unnumbered)
    unnumbered = _FORM_PREFIX_RE.sub("", unnumbered)
    strength = _STRENGTH_RE.search(unnumbered)
    if strength:
        name = _clean(unnumbered[: strength.start()].strip(" -*:"))
        if _is_product_line(name or ""):
            return name
        return None
    if _is_product_line(unnumbered):
        return _clean(unnumbered)
    return None


def _medicine_sections(text: str) -> list[tuple[str, str | None]]:
    lines = text.splitlines()

    def _is_genuine_medicine_anchor(line: str) -> bool:
        name = _candidate_name(line)
        if not name:
            return False
        stripped = line.strip()
        numbered = bool(re.match(r"^\s*\d+\s*[.)-]\s", stripped))
        labelled = bool(_MEDICINE_LABEL_RE.match(stripped))
        has_strength = bool(_STRENGTH_RE.search(stripped))
        return numbered or labelled or (has_strength and _is_product_line(stripped))

    medicine_lines = [
        (index, line)
        for index, line in enumerate(lines)
        if not _is_non_medicine_line(line)
    ]

    anchors: list[tuple[int, str]] = []
    for index, line in medicine_lines:
        if _is_genuine_medicine_anchor(line):
            name = _candidate_name(line)
            if name:
                anchors.append((index, name))

    if len(anchors) < 2:
        name = anchors[0][1] if anchors else next(
            (candidate for line in lines if (candidate := _candidate_name(line))),
            None,
        )
        return [(text, name)]

    sections: list[tuple[str, str | None]] = []
    for index, (start, name) in enumerate(anchors):
        end = anchors[index + 1][0] if index + 1 < len(anchors) else len(lines)
        sections.append(("\n".join(lines[start:end]), name))
    return sections


def _normalize_strengths(matches: list[tuple[str, str]]) -> list[str]:
    result: list[str] = []
    for amount, unit in matches:
        normalized_unit = unit.lower().replace("µg", "mcg").replace("μg", "mcg")
        value = f"{amount.replace(',', '.')} {normalized_unit}"
        if value not in result:
            result.append(value)
    return result


def _extract_medicine_fields(
    text: str,
    name_hint: str | None,
) -> dict[str, Any]:
    labelled_medicine_name = _capture(
        text,
        (
            r"^\s*(?:medicine|product|drug)(?:\s+name)?(?:\s*#?\s*\d+)?\s*[:#-]?\s*(.+)$",
            r"^\s*trade\s*(?:name)?\s*[:#-]?\s*(.+)$",
        ),
    )
    brand_name = _capture(
        text,
        (r"^\s*brand(?:\s+name)?\s*[:#-]?\s*(.+)$",),
    )
    generic_name = _capture(
        text,
        (
            r"^\s*(?:generic(?:\s+name)?|active\s*(?:ingredients?)|composition)"
            r"\s*[:#-]?\s*(.+)$",
            r"^\s*(?:each\s+(?:tablet|capsule)\s+)?contains\s*[:#-]?\s*(.+)$",
        ),
    )
    if generic_name and re.match(
        r"^\d+\s*(?:tablets?|capsules?|sachets?|units?)\b",
        generic_name,
        re.IGNORECASE,
    ):
        generic_name = None
    medicine_name = labelled_medicine_name or name_hint or brand_name or generic_name
    manufacturer = _capture(
        text,
        (r"^\s*(?:manufacturer|manufactured\s+by)\s*[:#-]?\s*(.+)$",),
    )
    batch_number = _capture(
        text,
        (
            r"^\s*(?:batch|lot)\s*(?:no\.?|number|#)?\s*[:#-]\s*"
            r"([A-Z0-9][A-Z0-9./-]*)",
            r"\b(?:batch|lot)\s*(?:no\.?|number|#)?\s*[:#-]?\s*"
            r"([A-Z0-9][A-Z0-9./-]*)",
        ),
    )

    candidate_line = next(
        (line for line in text.splitlines() if name_hint and name_hint in line),
        "",
    )
    strength_matches = _normalize_strengths(_STRENGTH_RE.findall(candidate_line))
    if not strength_matches:
        all_strengths = _normalize_strengths(_STRENGTH_RE.findall(text))
        if len(all_strengths) == 1:
            strength_matches = all_strengths
    strength_label = _capture(text, (r"^\s*strength\s*[:#-]\s*(.+)$",))
    strength = (
        strength_label
        if strength_label
        else " / ".join(strength_matches)
        if strength_matches
        else None
    )

    labelled_form = _capture(
        text,
        (r"^\s*(?:dosage\s+)?form\s*[:#-]\s*(.+)$",),
    )
    medicine_type = None
    form_explicit = False
    if labelled_form:
        for form, pattern in _FORM_PATTERNS.items():
            if re.search(pattern, labelled_form, re.IGNORECASE):
                medicine_type = form
                form_explicit = True
                break
    if not medicine_type:
        candidate_type = next(
            (
                form
                for form, pattern in _FORM_PATTERNS.items()
                if candidate_line and re.search(pattern, candidate_line, re.IGNORECASE)
            ),
            None,
        )
        if candidate_type:
            medicine_type = candidate_type
        else:
            forms = [
                form
                for form, pattern in _FORM_PATTERNS.items()
                if re.search(pattern, text, re.IGNORECASE)
            ]
            if len(forms) == 1:
                medicine_type = forms[0]

    quantity_match = re.search(
        r"\b(?:total\s*(?:quantity|content)|(?:net\s*)?quantity|pack\s*size)"
        r"\s*[:#-]?\s*(\d+(?:[.,]\d+)?)\s*"
        r"(tablets?|capsules?|ml|mg|g|sachets?|ampoules?|vials?|"
        r"patch(?:es)?|units?)?\b",
        text,
        re.IGNORECASE,
    )
    if not quantity_match:
        quantity_match = re.search(
            r"^\s*pack\s+of\s+(\d+(?:[.,]\d+)?)\s*"
            r"(tablets?|capsules?|sachets?|ampoules?|vials?|patch(?:es)?|units?)?\b",
            text,
            re.IGNORECASE | re.MULTILINE,
        )
    if not quantity_match:
        quantity_match = re.search(
            r"^\s*(\d+(?:[.,]\d+)?)\s*(tablets?|capsules?|sachets?|"
            r"ampoules?|vials?|patch(?:es)?)\s*$",
            text,
            re.IGNORECASE | re.MULTILINE,
        )
    total_quantity = None
    if quantity_match:
        total_quantity = quantity_match.group(1).replace(",", ".")
        if quantity_match.group(2):
            total_quantity = f"{total_quantity} {quantity_match.group(2).lower()}"

    expiry_date, expiry_exact = _parse_date_with_precision(
        text,
        r"(?:exp(?:iry|iration)?(?:\s*date)?|use\s*before|best\s*before)",
    )
    manufacturing_date, mfg_exact = _parse_date_with_precision(
        text,
        r"(?:mfg(?:\.|\s*date)?|manufacturing(?:\s*date)?|dom)",
    )
    storage_match = re.search(
        r"\b(?:storage|store)\b[^\n.]*(?:\.[^\n.]*)?",
        text,
        re.IGNORECASE,
    )
    usage_match = re.search(
        r"\b(?:directions?|dosage(?:\s*instructions)?|how\s*to\s*use|"
        r"usage|instructions?\s*for\s*use)\s*[:#-]?\s*([^\n]{5,300})",
        text,
        re.IGNORECASE,
    )
    usage_explicit = bool(usage_match)
    indications = _capture(
        text,
        (r"^\s*(?:medical\s+)?(?:uses|indications?)(?:\s+and\s+usage)?\s*[:#-]\s*(.+)$",),
    )
    if not usage_match:
        usage_match = re.search(
            r"^\s*(?:take|apply|swallow|chew|inhale|shake\s+well|for\s+external\s+use)"
            r"\b([^\n]{3,290})",
            text,
            re.IGNORECASE | re.MULTILINE,
        )
        usage_text = _clean(usage_match.group(0)) if usage_match else None
    else:
        usage_text = _clean(usage_match.group(1))

    dosage_match = re.search(
        r"\b(?:take|dose|dosage)\s*[:#-]?\s*"
        r"(\d+(?:\s*-\s*\d+)?(?:[./]\d+)?|one|two|three|four|half)\s*"
        r"(tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?|sachets?|teaspoons?|tsp)\b",
        text,
        re.IGNORECASE,
    )
    dosage_explicit = bool(dosage_match)
    if not dosage_match:
        dosage_match = re.search(
            r"\b(\d+(?:\s*-\s*\d+)?(?:[./]\d+)?)\s*"
            r"(tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?|sachets?)\b"
            r"(?=\s+(?:once|twice|three|four|every|daily|a\s+day|od|bd|bid|tid|"
            r"before|after|with|at\s+bedtime))",
            text,
            re.IGNORECASE,
        )
    if dosage_match:
        raw_amount = dosage_match.group(1).lower().strip()
        normalized_amount = _NUMBER_WORDS.get(raw_amount, raw_amount)
        dosage_per_dose = _clean(f"{normalized_amount} {dosage_match.group(2)}")
    else:
        dosage_per_dose = None

    frequency_patterns = (
        (r"\b(?:three\s+times?|thrice|3\s*(?:times?|x))\s+(?:daily|a\s+day)\b|\b(?:every\s+8\s+hours?|q\s*8\s*h)\b", "three times daily", "three_times_daily"),
        (r"\b(?:twice|two\s+times?|2\s*(?:times?|x))\s+(?:daily|a\s+day)\b|\b(?:every\s+12\s+hours?|q\s*12\s*h)\b", "twice daily", "twice"),
        (r"\b(?:once|one\s+time|1\s*(?:time|x))\s+(?:daily|a\s+day)\b|\b(?:every\s+24\s+hours?|q\s*24\s*h)\b", "once daily", "once"),
        (r"\b(?:every\s+\d+\s+hours?|q\s*\d+\s*h)\b", None, None),
        (r"\b(?:four\s+times?|qid)\s+(?:daily|a\s+day)?\b", "four times daily", None),
        (r"\b(?:at\s+bedtime|before\s+sleep|every\s+night)\b", "once daily at bedtime", "once"),
    )
    frequency = None
    schedule_frequency = None
    frequency_explicit = False
    for pattern, description, schedule in frequency_patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            frequency = description or _clean(match.group(0))
            schedule_frequency = schedule
            frequency_explicit = True
            break
    if frequency is None:
        abbreviation = re.search(r"\b(OD|BD|BID|TID|QD|QHS|HS)\b", text, re.IGNORECASE)
        if abbreviation:
            frequency, schedule_frequency = {
                "od": ("once daily", "once"),
                "qd": ("once daily", "once"),
                "hs": ("once daily at bedtime", "once"),
                "qhs": ("once daily at bedtime", "once"),
                "bd": ("twice daily", "twice"),
                "bid": ("twice daily", "twice"),
                "tid": ("three times daily", "three_times_daily"),
            }[abbreviation.group(1).lower()]

    scheduled_times: list[str] = []
    for hour12, minute, meridiem in re.findall(
        r"\b(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*(am|pm)\b",
        text,
        re.IGNORECASE,
    ):
        hour = (int(hour12) % 12) + (12 if meridiem.lower() == "pm" else 0)
        scheduled_times.append(f"{hour:02d}:{int(minute or 0):02d}")
    for hour, minute in re.findall(
        r"\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*(?:am|pm)\b)",
        text,
        re.IGNORECASE,
    ):
        scheduled_times.append(f"{int(hour):02d}:{int(minute):02d}")
    scheduled_times = list(dict.fromkeys(scheduled_times))

    food_match = re.search(
        r"\b(?:before|after)\s+(?:food|meals?|eating|breakfast|lunch|dinner)\b|"
        r"\b(?:with\s+(?:food|meals?|water))\b|"
        r"\b(?:on\s+an\s+)?empty\s+stomach\b|"
        r"\b(?:at\s+bedtime|before\s+sleep)\b",
        text,
        re.IGNORECASE,
    )
    condition = _capture(
        text,
        (r"^\s*(?:indication|health\s*condition|condition)\s*[:#-]\s*(.+)$",),
    )

    fields = {
        "medicine_name": medicine_name,
        "brand_name": brand_name,
        "generic_name": generic_name,
        "active_ingredients": generic_name,
        "indications": indications,
        "strength": strength,
        "medicine_type": medicine_type,
        "dosage_form": medicine_type,
        "total_quantity": total_quantity,
        "manufacturer": manufacturer,
        "batch_number": batch_number,
        "manufacturing_date": manufacturing_date.isoformat() if manufacturing_date else None,
        "expiry_date": expiry_date.isoformat() if expiry_date else None,
        "storage_instructions": _clean(storage_match.group(0)) if storage_match else None,
        "usage_instructions": usage_text,
        "dosage_per_dose": dosage_per_dose,
        "frequency": frequency,
        "schedule_frequency": schedule_frequency,
        "scheduled_times": scheduled_times,
        "food_instructions": _clean(food_match.group(0)) if food_match else None,
        "health_condition": condition,
        "duration_end_date": None,
    }
    confidence_flags = {
        "medicine_name": bool(labelled_medicine_name),
        "brand_name": bool(brand_name),
        "generic_name": bool(generic_name),
        "active_ingredients": bool(generic_name),
        "indications": bool(indications),
        "strength": bool(strength_label or len(strength_matches) == 1),
        "medicine_type": bool(form_explicit or (candidate_line and medicine_type)),
        "dosage_form": bool(form_explicit or (candidate_line and medicine_type)),
        "manufacturer": bool(manufacturer),
        "batch_number": bool(batch_number),
        "manufacturing_date": bool(manufacturing_date and mfg_exact),
        "expiry_date": bool(expiry_date and expiry_exact),
        "usage_instructions": usage_explicit,
        "dosage_per_dose": dosage_explicit,
        "frequency": frequency_explicit,
        "schedule_frequency": frequency_explicit and bool(schedule_frequency),
        "scheduled_times": bool(scheduled_times),
        "food_instructions": bool(food_match),
        "health_condition": bool(condition),
    }
    return {"fields": fields, "confident_fields": confidence_flags}


def extract_medicine_details(raw_text: str) -> dict[str, Any]:
    text = re.sub(r"[ \t]+", " ", raw_text or "")
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    def confidence(value: Any, label_specific: bool = False) -> float:
        if not value:
            return 0.0
        return 0.92 if label_specific else 0.78

    sections = _medicine_sections(text)
    extracted_by_medicine = [
        _extract_medicine_fields(section, name_hint)
        for section, name_hint in sections
    ]
    fields_by_medicine = [entry["fields"] for entry in extracted_by_medicine]
    flags_by_medicine = [entry["confident_fields"] for entry in extracted_by_medicine]
    if len(fields_by_medicine) > 1:
        package_entry = _extract_medicine_fields(text, None)
        package_fields = package_entry["fields"]
        package_flags = package_entry["confident_fields"]
        for fields, flags in zip(fields_by_medicine, flags_by_medicine, strict=True):
            for key in (
                "expiry_date",
                "manufacturing_date",
                "batch_number",
                "manufacturer",
                "storage_instructions",
            ):
                if not fields[key] and package_fields[key]:
                    fields[key] = package_fields[key]
                    flags[key] = package_flags.get(key, False)

    confidence_by_medicine = [
        {
            key: confidence(value, flags.get(key, False))
            for key, value in fields.items()
        }
        for fields, flags in zip(fields_by_medicine, flags_by_medicine, strict=True)
    ]
    fields = fields_by_medicine[0]
    confidence_scores = confidence_by_medicine[0]

    return {
        "fields": fields,
        "confidence": confidence_scores,
        "medicines": [
            {"fields": medicine_fields, "confidence": medicine_confidence}
            for medicine_fields, medicine_confidence in zip(
                fields_by_medicine,
                confidence_by_medicine,
                strict=True,
            )
        ],
        "raw_text": text,
        "warnings": [
            "Verify all extracted values against the original packaging."
        ] if not text else [],
    }
