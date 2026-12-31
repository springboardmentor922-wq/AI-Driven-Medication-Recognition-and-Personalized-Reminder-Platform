"""Turns raw OCR text from a prescription (or a medicine strip/box) into structured medicine entries.

A rules-based parser: a dictionary of common drugs and Indian brand names (fuzzy-matched, so OCR typos such as
'Metformln' still match), plus patterns for strength, frequency (OD/BD/TDS/1-0-1), duration and instructions.
"""
import difflib
import re
from datetime import date, timedelta

CONDITIONS = ["Blood Pressure", "Diabetes", "Thyroid", "Antibiotics", "Vitamins", "Heart", "Pain & Fever", "Stomach", "Allergy & Asthma", "Other"]

# name -> condition
DRUGS: dict[str, str] = {
    # Blood pressure
    "amlodipine": "Blood Pressure", "telmisartan": "Blood Pressure", "losartan": "Blood Pressure", "olmesartan": "Blood Pressure",
    "ramipril": "Blood Pressure", "enalapril": "Blood Pressure", "metoprolol": "Blood Pressure", "atenolol": "Blood Pressure",
    "bisoprolol": "Blood Pressure", "hydrochlorothiazide": "Blood Pressure", "chlorthalidone": "Blood Pressure", "prazosin": "Blood Pressure",
    "telma": "Blood Pressure", "amlong": "Blood Pressure", "stamlo": "Blood Pressure", "met xl": "Blood Pressure", "losar": "Blood Pressure",
    "cilnidipine": "Blood Pressure", "nebivolol": "Blood Pressure", "clonidine": "Blood Pressure",
    # Diabetes
    "metformin": "Diabetes", "glimepiride": "Diabetes", "gliclazide": "Diabetes", "sitagliptin": "Diabetes", "vildagliptin": "Diabetes",
    "teneligliptin": "Diabetes", "pioglitazone": "Diabetes", "insulin": "Diabetes", "glycomet": "Diabetes", "januvia": "Diabetes",
    "dapagliflozin": "Diabetes", "empagliflozin": "Diabetes", "glipizide": "Diabetes", "voglibose": "Diabetes", "amaryl": "Diabetes",
    # Thyroid
    "levothyroxine": "Thyroid", "thyroxine": "Thyroid", "eltroxin": "Thyroid", "thyronorm": "Thyroid", "carbimazole": "Thyroid",
    "neomercazole": "Thyroid", "thyrox": "Thyroid",
    # Antibiotics
    "amoxicillin": "Antibiotics", "azithromycin": "Antibiotics", "ciprofloxacin": "Antibiotics", "levofloxacin": "Antibiotics",
    "cefixime": "Antibiotics", "cefuroxime": "Antibiotics", "doxycycline": "Antibiotics", "metronidazole": "Antibiotics",
    "clarithromycin": "Antibiotics", "ofloxacin": "Antibiotics", "cephalexin": "Antibiotics", "augmentin": "Antibiotics",
    "azithral": "Antibiotics", "taxim": "Antibiotics", "norfloxacin": "Antibiotics", "linezolid": "Antibiotics", "clindamycin": "Antibiotics",
    "amoxyclav": "Antibiotics", "cefpodoxime": "Antibiotics", "ornidazole": "Antibiotics",
    # Vitamins
    "vitamin d3": "Vitamins", "vitamin c": "Vitamins", "vitamin b12": "Vitamins", "cholecalciferol": "Vitamins", "calcium": "Vitamins",
    "multivitamin": "Vitamins", "folic acid": "Vitamins", "iron": "Vitamins", "zinc": "Vitamins", "becosules": "Vitamins",
    "shelcal": "Vitamins", "limcee": "Vitamins", "methylcobalamin": "Vitamins", "cyanocobalamin": "Vitamins", "evion": "Vitamins",
    "neurobion": "Vitamins", "calcium carbonate": "Vitamins", "ferrous sulphate": "Vitamins", "uprise d3": "Vitamins",
    # Heart
    "atorvastatin": "Heart", "rosuvastatin": "Heart", "clopidogrel": "Heart", "aspirin": "Heart", "ecosprin": "Heart",
    "warfarin": "Heart", "isosorbide": "Heart", "nitroglycerin": "Heart", "ticagrelor": "Heart", "furosemide": "Heart",
    "digoxin": "Heart", "ivabradine": "Heart", "ranolazine": "Heart", "sacubitril": "Heart", "lasix": "Heart", "simvastatin": "Heart",
    "rosuvas": "Heart", "atorva": "Heart", "clopitab": "Heart", "spironolactone": "Heart", "apixaban": "Heart", "rivaroxaban": "Heart",
    # Pain & fever
    "paracetamol": "Pain & Fever", "acetaminophen": "Pain & Fever", "ibuprofen": "Pain & Fever", "diclofenac": "Pain & Fever",
    "naproxen": "Pain & Fever", "aceclofenac": "Pain & Fever", "tramadol": "Pain & Fever", "crocin": "Pain & Fever", "dolo": "Pain & Fever",
    "combiflam": "Pain & Fever", "calpol": "Pain & Fever", "etoricoxib": "Pain & Fever", "nimesulide": "Pain & Fever", "volini": "Pain & Fever",
    # Stomach
    "pantoprazole": "Stomach", "omeprazole": "Stomach", "rabeprazole": "Stomach", "esomeprazole": "Stomach", "ranitidine": "Stomach",
    "domperidone": "Stomach", "ondansetron": "Stomach", "pan 40": "Stomach", "pantop": "Stomach", "rantac": "Stomach", "famotidine": "Stomach",
    "lansoprazole": "Stomach", "sucralfate": "Stomach", "racecadotril": "Stomach", "digene": "Stomach", "gelusil": "Stomach", "eno": "Stomach",
    # Allergy & asthma
    "cetirizine": "Allergy & Asthma", "levocetirizine": "Allergy & Asthma", "montelukast": "Allergy & Asthma", "loratadine": "Allergy & Asthma",
    "fexofenadine": "Allergy & Asthma", "salbutamol": "Allergy & Asthma", "budesonide": "Allergy & Asthma", "formoterol": "Allergy & Asthma",
    "montair": "Allergy & Asthma", "allegra": "Allergy & Asthma", "okacet": "Allergy & Asthma", "deriphyllin": "Allergy & Asthma",
    "theophylline": "Allergy & Asthma", "asthalin": "Allergy & Asthma", "chlorpheniramine": "Allergy & Asthma", "cetzine": "Allergy & Asthma",
}
_NAMES = sorted(DRUGS, key=len, reverse=True)

FORMS = {"tab": "tablet", "tablet": "tablet", "tablets": "tablet", "tabs": "tablet", "cap": "capsule", "capsule": "capsule", "caps": "capsule",
         "syp": "syrup", "syrup": "syrup", "susp": "syrup", "inj": "injection", "injection": "injection", "drops": "drops", "drop": "drops",
         "oint": "ointment", "ointment": "ointment", "cream": "ointment", "gel": "ointment", "inh": "inhaler", "inhaler": "inhaler", "sachet": "other"}

# frequency -> (doses per day, default times)
FREQ = {
    "OD": (1, ["08:00"]), "BD": (2, ["08:00", "20:00"]), "TDS": (3, ["08:00", "14:00", "20:00"]),
    "QID": (4, ["08:00", "12:00", "16:00", "20:00"]), "HS": (1, ["21:00"]), "SOS": (0, []),
}
_FREQ_PATTERNS = [
    ("QID", r"\bq\.?i\.?d\b|\b4\s*times\s*(?:a|per)?\s*day\b|four\s*times|\bqds\b"),
    ("TDS", r"\bt\.?d\.?s\b|\bt\.?i\.?d\b|\b3\s*times\s*(?:a|per)?\s*day\b|thrice|three\s*times"),
    ("BD", r"\bb\.?d\.?\b|\bb\.?i\.?d\b|\b2\s*times\s*(?:a|per)?\s*day\b|twice|two\s*times"),
    ("HS", r"\bh\.?s\.?\b|at\s*bed\s*time|bedtime|at\s*night|\bnight\b"),
    ("SOS", r"\bs\.?o\.?s\b|\bprn\b|if\s*needed|when\s*required|as\s*needed"),
    ("OD", r"\bo\.?d\.?\b|\bq\.?d\b|once\s*(?:a|per|daily)?\s*(?:day)?|daily|every\s*day|\b1\s*time\s*(?:a|per)?\s*day"),
]
_PATTERN = re.compile(r"(?<!\d)([0-4](?:\.\d)?)\s*[-–]\s*([0-4](?:\.\d)?)\s*[-–]\s*([0-4](?:\.\d)?)(?:\s*[-–]\s*([0-4](?:\.\d)?))?(?!\d)")
_STRENGTH = re.compile(r"(\d+(?:\.\d+)?)\s*(mg|mcg|µg|ug|g|ml|iu|%)\b", re.I)
_DURATION = re.compile(r"(?:x|for)?\s*(\d+)\s*(day|days|d|week|weeks|wk|wks|month|months|mon)\b", re.I)
_DATE = re.compile(r"\b(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{2,4})\b|\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(\d{2,4})\b", re.I)
_MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}
_DOCTOR = re.compile(r"\b(?i:dr\.?|doctor)[ \t]+([A-Z][A-Za-z.]+(?:[ \t]+[A-Z][A-Za-z.]+){0,2})")
_INSTR = re.compile(r"(after\s+(?:food|meals?|breakfast|lunch|dinner)|before\s+(?:food|meals?|breakfast|lunch|dinner)|with\s+(?:food|water|milk)|empty\s+stomach|at\s+bed\s*time|swallow\s+whole|do\s+not\s+crush)", re.I)


def _to_date(m: re.Match) -> date | None:
    try:
        if m.group(1):
            d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        else:
            d, mo, y = int(m.group(4)), _MONTHS[m.group(5).lower()[:3]], int(m.group(6))
        y += 2000 if y < 100 else 0
        return date(y, mo, d)
    except ValueError:
        return None


def match_drug(text: str) -> tuple[str | None, float]:
    """Best dictionary match for a word or phrase: (name, score 0..1). Exact/prefix hits score 1."""
    t = re.sub(r"[^a-z0-9 ]", "", text.lower()).strip()
    if not t:
        return None, 0.0
    for n in _NAMES:
        if t == n or (len(n) >= 4 and re.search(rf"\b{re.escape(n)}\b", t)):
            return n, 1.0
    best = difflib.get_close_matches(t.split()[0] if len(t.split()[0]) >= 5 else t, _NAMES, n=1, cutoff=0.78)
    if best:
        return best[0], round(difflib.SequenceMatcher(None, t.split()[0], best[0]).ratio(), 2)
    return None, 0.0


def _frequency(line: str) -> tuple[str | None, list[str] | None]:
    m = _PATTERN.search(line)
    if m:
        parts = [float(x) for x in m.groups() if x is not None]
        n = sum(1 for p in parts if p > 0)
        if len(parts) == 3 and n:
            times = [t for p, t in zip(parts, ["08:00", "14:00", "20:00"]) if p > 0]
            if parts == [1, 0, 1]:
                times = ["08:00", "20:00"]
            if parts == [1, 1, 1]:
                times = ["08:00", "14:00", "20:00"]
            if parts == [0, 0, 1]:
                times = ["21:00"]
            return {1: "OD", 2: "BD", 3: "TDS"}.get(n, "TDS"), times
        if len(parts) == 4 and n:
            times = [t for p, t in zip(parts, ["08:00", "12:00", "16:00", "20:00"]) if p > 0]
            return {1: "OD", 2: "BD", 3: "TDS", 4: "QID"}[n], times
    low = line.lower()
    for key, pat in _FREQ_PATTERNS:
        if re.search(pat, low):
            return key, FREQ[key][1]
    return None, None


def _duration_days(line: str) -> int | None:
    m = _DURATION.search(line)
    if not m:
        return None
    n, unit = int(m.group(1)), m.group(2).lower()
    if n > 400:
        return None
    return n * (7 if unit.startswith(("w",)) else 30 if unit.startswith("mon") else 1)


def parse_prescription(text: str, today: date | None = None) -> dict:
    today = today or date.today()
    lines = [re.sub(r"\s+", " ", ln).strip(" |•*_~") for ln in text.replace("\r", "\n").split("\n")]
    lines = [ln for ln in lines if len(ln) > 2]
    doctor = None
    m = _DOCTOR.search(text)
    if m:
        doctor = "Dr. " + re.sub(r"\s+(MD|MBBS|MS|DM|BDS)\b.*$", "", m.group(1).strip())
    issued, valid_until = None, None
    for ln in lines:
        for dm in _DATE.finditer(ln):
            d = _to_date(dm)
            before = ln[max(0, dm.start() - 14):dm.start()].lower()
            if not d:
                continue
            if any(k in before for k in ("valid", "expir", "exp", "upto", "up to", "till", "until")):
                valid_until = valid_until or d
            elif issued is None and not any(k in before for k in ("mfg", "batch")):
                issued = d

    items: list[dict] = []
    seen: set[str] = set()
    for idx, ln in enumerate(lines):
        # Join the following line when it only carries the dose pattern / instructions of this medicine.
        ctx = ln
        if idx + 1 < len(lines) and len(lines[idx + 1]) < 70 and not re.match(r"^\s*(?:\d+[.)]|tab|cap|syp|inj|drops?|oint|inh)", lines[idx + 1], re.I) and match_drug(lines[idx + 1])[0] is None:
            ctx = f"{ln} {lines[idx + 1]}"
        first = ln
        form = None
        fm = re.match(r"^\s*(?:\d+[.)]\s*)?(tab|tablet|tabs|tablets|cap|caps|capsule|syp|syrup|susp|inj|injection|drops?|oint|ointment|cream|gel|inh|inhaler|sachet)\b\.?\s*(.*)", first, re.I)
        had_prefix = bool(fm)
        cand = first
        if fm:
            form = FORMS[fm.group(1).lower()]
            cand = fm.group(2)
        cand = re.sub(r"^\s*\d+[.)]\s*", "", cand)
        name, score = match_drug(re.split(r"\d|\(|-|–|,", cand, maxsplit=1)[0].strip() or cand)
        if not name:
            name, score = match_drug(cand)
        if not name and had_prefix and len(cand.strip()) >= 3:
            word = re.split(r"\d|\(|,", cand, maxsplit=1)[0].strip()  # unknown drug, but it clearly starts a medicine line
            name, score = word.lower(), 0.0
        if not name:
            continue
        known = name in DRUGS
        display = " ".join(w.capitalize() if not re.search(r"\d", w) else w.upper() for w in name.split())
        if known and score < 1.0:
            display = display  # fuzzy-corrected spelling
        key = display.lower()
        if key in seen:
            continue
        seen.add(key)
        sm = _STRENGTH.search(ctx)
        bare = None if sm else re.search(r"\b(\d{3,4})\b(?!\s*[-–/])", ln)
        strength = f"{sm.group(1)} {sm.group(2).lower().replace('µg','mcg').replace('ug','mcg')}" if sm else (f"{bare.group(1)} mg" if bare else "")
        freq, times = _frequency(ctx)
        days = _duration_days(ctx)
        im = _INSTR.search(ctx)
        as_needed = freq == "SOS"
        per_day = FREQ[freq][0] if freq in FREQ else 0
        if freq and times and len(times) != per_day and not as_needed:
            per_day = len(times)
        units = 1.0
        um = re.search(r"(\d+(?:\.\d+)?|1/2|½)\s*(?:tab|cap|tablet|capsule)", ctx, re.I)
        if um:
            units = 0.5 if um.group(1) in ("1/2", "½") else float(um.group(1))
        qty = int(round(per_day * units * days)) if (per_day and days) else None
        mtype = form or "tablet"
        conf = round(min(1.0, (0.5 if known else 0.15) + 0.3 * score + (0.1 if strength else 0) + (0.1 if freq else 0)), 2)
        items.append({
            "name": display, "medicine_type": mtype, "dosage": strength or "", "dose_amount": f"{int(units) if units == int(units) else units} {'tablet' if mtype=='tablet' else 'capsule' if mtype=='capsule' else 'dose'}{'s' if units > 1 else ''}",
            "frequency": freq, "times": times or [], "duration_days": days, "total_quantity": qty,
            "instructions": (im.group(1).capitalize() if im else ""),
            "health_condition": DRUGS.get(name, "Other"), "known": known, "as_needed": as_needed, "confidence": conf,
            "source_line": ln[:160],
        })
    out = {"doctor_name": doctor, "issued_date": issued, "valid_until": valid_until, "items": items}
    if issued is None and items:
        out["issued_date"] = None
    if valid_until is None and issued and items:
        longest = max((i["duration_days"] or 0) for i in items)
        out["suggested_valid_until"] = issued + timedelta(days=max(longest, 30))
    return out


def parse_medicine_label(text: str) -> dict:
    """For a photo of a strip or box: name, strength and pack expiry date."""
    res = parse_prescription(text)
    expiry = None
    for ln in text.splitlines():
        if re.search(r"exp|use\s*before|best\s*before", ln, re.I):
            mm = re.search(r"(\d{1,2})\s*[/\-.]\s*(\d{2,4})\b", ln)
            if mm:
                y = int(mm.group(2)) + (2000 if int(mm.group(2)) < 100 else 0)
                try:
                    expiry = date(y, int(mm.group(1)), 28)
                except ValueError:
                    pass
            else:
                dm = _DATE.search(ln)
                expiry = _to_date(dm) if dm else None
    if not res["items"]:
        word = match_drug(text)
        if word[0]:
            sm = _STRENGTH.search(text)
            res["items"] = [{
                "name": word[0].title(), "medicine_type": "tablet", "dosage": f"{sm.group(1)} {sm.group(2).lower()}" if sm else "", "dose_amount": "1 tablet",
                "frequency": None, "times": [], "duration_days": None, "total_quantity": None, "instructions": "",
                "health_condition": DRUGS[word[0]], "known": True, "as_needed": False, "confidence": 0.6, "source_line": "",
            }]
    res["pack_expiry"] = expiry
    return res
