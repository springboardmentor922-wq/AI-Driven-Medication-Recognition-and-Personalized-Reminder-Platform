import re
from datetime import datetime, timezone
from typing import Any

import requests

OPENFDA_DRUG_LABEL_URL = "https://api.fda.gov/drug/label.json"

_STRENGTH_RE = re.compile(
    r"\b(\d+(?:[.,]\d+)?)\s*(mcg|µg|μg|mg|g|ml|iu|units?|%)\b", re.IGNORECASE
)
_DOSAGE_FORM_RE = re.compile(
    r"\b(tablet|tablets|tab(?:let)?s?|caplet|caplets|capsule|capsules|syrup|syrups|"
    r"liquid|liquids|injection|injections|injectable|vial|vials|ampoule|ampoules|"
    r"drop|drops|cream|creams|ointment|ointments|inhaler|inhalers|patch|patches|"
    r"solution|suspension|elixir|lozenge|lozenges|powder|powders|gel|gels|"
    r"pessary|pessaries|suppository|suppositories)\b",
    re.IGNORECASE,
)


def _clean(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, list):
        value = " ".join(str(item) for item in value if item)
    value = str(value).strip()
    return value or None


def _first(record: dict[str, Any], *keys: str) -> str | None:
    for key in keys:
        value = record.get(key)
        if value is not None:
            cleaned = _clean(value)
            if cleaned:
                return cleaned
    return None


def _extract_strength(text: str | None) -> str | None:
    """Extract a strength/dosage value (e.g. '500 mg') from free text."""
    if not text:
        return None
    match = _STRENGTH_RE.search(text)
    if not match:
        return None
    amount = match.group(1).replace(",", ".")
    unit = match.group(2).lower().replace("µg", "mcg").replace("μg", "mcg")
    return f"{amount} {unit}"


def _extract_dosage_form(text: str | None) -> str | None:
    """Extract a dosage form (e.g. 'tablet') from free text."""
    if not text:
        return None
    match = _DOSAGE_FORM_RE.search(text)
    if not match:
        return None
    form = match.group(1).lower()
    singular_map = {
        "tablets": "tablet", "tabs": "tablet", "tab": "tablet",
        "caplets": "caplet",
        "capsules": "capsule",
        "syrups": "syrup",
        "liquids": "liquid",
        "injections": "injection",
        "vials": "vial",
        "ampoules": "ampoule",
        "drops": "drop",
        "creams": "cream",
        "ointments": "ointment",
        "inhalers": "inhaler",
        "patches": "patch",
        "solutions": "solution",
        "suspensions": "suspension",
        "elixirs": "elixir",
        "lozenges": "lozenge",
        "powders": "powder",
        "gels": "gel",
        "pessaries": "pessary",
        "suppositories": "suppository",
    }
    return singular_map.get(form, form)


def _build_openfda_query(name: str) -> list[str]:
    """Build a prioritized list of OpenFDA search queries for a medicine name."""
    query_name = name.strip()
    escaped = query_name.replace('"', '\\"')
    return [
        f'openfda.brand_name:"{escaped}"',
        f'openfda.generic_name:"{escaped}"',
        f'openfda.substance_name:"{escaped}"',
        f'active_ingredient:"{escaped}"',
        f'openfda.brand_name:*{escaped}*',
        f'openfda.generic_name:*{escaped}*',
    ]


def _fetch_openfda_record(params: dict[str, str]) -> dict[str, Any] | None:
    """Fetch a single OpenFDA drug label record. Returns None on error or no results."""
    try:
        response = requests.get(OPENFDA_DRUG_LABEL_URL, params=params, timeout=10)
        response.raise_for_status()
        data = response.json()
    except (requests.RequestException, ValueError):
        return None
    results = data.get("results") or []
    return results[0] if results else None


def search_medicine_info(name: str) -> dict[str, Any]:
    if not name or not name.strip():
        return {"found": False, "error": "Medicine name is required."}

    query_name = name.strip()
    retrieved_at = datetime.now(timezone.utc).isoformat()

    record = None
    matched_query = None
    for query in _build_openfda_query(query_name):
        record = _fetch_openfda_record({"search": query, "limit": 1})
        if record is not None:
            matched_query = query
            break

    if record is None:
        return {
            "found": False,
            "error": "No matching medicine information found.",
            "retrieved_at": retrieved_at,
            "source": "OpenFDA (U.S. FDA drug label database)",
            "source_url": "https://api.fda.gov/drug/label.json",
        }

    openfda = record.get("openfda") or {}

    brand_name = _first(openfda, "brand_name")
    generic_name = _first(openfda, "generic_name")
    manufacturer = _first(openfda, "manufacturer_name")

    descriptive_text = " ".join(
        str(v)
        for v in [
            brand_name,
            generic_name,
            _first(record, "active_ingredient"),
            _first(record, "indications_and_usage"),
            _first(record, "dosage_and_administration"),
            _first(openfda, "substance_name"),
        ]
        if v
    )

    strength = _extract_strength(descriptive_text)
    dosage_form = _extract_dosage_form(descriptive_text)

    medicine_name = brand_name or generic_name or query_name

    info = {
        "medicine_name": medicine_name,
        "brand_name": brand_name,
        "generic_name": generic_name,
        "active_ingredients": _first(record, "active_ingredient"),
        "strength": strength,
        "dosage_form": dosage_form,
        "manufacturer": manufacturer,
        "indications": _first(record, "indications_and_usage"),
        "how_it_works": _first(record, "mechanism_of_action"),
        "side_effects_common": _first(record, "adverse_reactions"),
        "serious_side_effects": _first(record, "warnings", "boxed_warning"),
        "precautions": _first(record, "precautions"),
        "contraindications": _first(record, "contraindications"),
        "drug_interactions": _first(record, "drug_interactions"),
        "storage_instructions": _first(record, "storage_and_handling"),
        "source": "OpenFDA (U.S. FDA drug label database)",
        "source_url": "https://api.fda.gov/drug/label.json",
        "retrieved_at": retrieved_at,
        "matched_query": matched_query,
        "disclaimer": (
            "Information from the U.S. FDA public drug label database (OpenFDA). "
            "Coverage of Indian brands may be limited. Verify with a pharmacist or clinician before use."
        ),
    }

    clinical_fields = [
        "brand_name", "generic_name", "active_ingredients", "strength",
        "dosage_form", "indications", "how_it_works", "side_effects_common",
        "serious_side_effects", "precautions", "contraindications",
        "drug_interactions", "storage_instructions", "manufacturer",
    ]
    populated = [f for f in clinical_fields if info.get(f)]
    info["data_completeness"] = {
        "populated_count": len(populated),
        "total_count": len(clinical_fields),
        "populated_fields": populated,
        "missing_fields": [f for f in clinical_fields if not info.get(f)],
    }

    return {"found": True, "info": info}
