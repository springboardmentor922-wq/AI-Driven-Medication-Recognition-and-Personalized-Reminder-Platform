from datetime import date, timedelta
import json
import re
from typing import Dict, List, Optional
import httpx

from backend.app.core.config import settings
from backend.app.services.ocr_parser import parse_prescription_text

LIFESTYLE_RULES = [
    (["bp", "hypertension", "blood pressure", "lisinopril", "amlodipine", "losartan"],
     "Limit sodium/salt intake (<2g/day) and monitor blood pressure twice weekly."),
    (["diabetes", "glucose", "sugar", "metformin", "insulin", "hba1c"],
     "Follow a balanced low-glycemic diet, stay hydrated, and walk 20-30 minutes after meals."),
    (["cholesterol", "lipid", "atorvastatin", "statin"],
     "Choose heart-healthy fats, avoid grapefruit juice, and limit fried foods."),
    (["thyroid", "hypothyroid", "levothyroxine"],
     "Take thyroid medication first thing in the morning with water on an empty stomach, 45 minutes before food or coffee."),
    (["infection", "antibiotic", "amoxicillin", "azithromycin", "ciprofloxacin", "kefuclav", "fever"],
     "Complete the entire antibiotic course even if symptoms improve early, and rest adequately."),
    (["pain", "ibuprofen", "gastritis", "acidity", "omeprazole", "pantoprazole"],
     "Avoid taking NSAIDs on an empty stomach and limit spicy/acidic trigger foods."),
]

RED_FLAG_DEFAULTS = [
    "Severe dizziness, fainting, chest pain, or shortness of breath",
    "Allergic reaction (skin rash, facial/lip swelling, difficulty breathing)",
    "Persistent high fever or worsening symptoms after 48-72 hours",
]


def _extract_follow_up_date(notes_lower: str) -> str:
    iso_m = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", notes_lower)
    if iso_m:
        return iso_m.group(1)

    days_m = re.search(r"(?:follow[\-\s]?up|review|revisit|after|in)\s+(\d{1,2})\s*(days?|weeks?|months?)", notes_lower)
    if days_m:
        qty = int(days_m.group(1))
        unit = days_m.group(2)
        if unit.startswith("week"):
            delta = qty * 7
        elif unit.startswith("month"):
            delta = qty * 30
        else:
            delta = qty
        return (date.today() + timedelta(days=min(180, max(1, delta)))).isoformat()

    return (date.today() + timedelta(days=14)).isoformat()


def _generate_with_llm_optional(notes: str) -> Optional[Dict]:
    """Optionally refine patient-friendly summary using Gemini or OpenAI when API keys are set."""
    prompt = (
        "Convert these clinical consultation notes into strictly valid JSON (no markdown) with keys:\n"
        'patient_summary (2-3 plain-English patient-friendly sentences), '
        'follow_up_date ("YYYY-MM-DD" or null), '
        'lifestyle_recommendations (array of 2-4 concise actionable tips), '
        'red_flag_symptoms (array of 2-3 warning signs to seek urgent care).\n\nNotes:\n' + notes
    )
    if settings.GEMINI_API_KEY:
        try:
            url = (
                "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
                f"?key={settings.GEMINI_API_KEY}"
            )
            with httpx.Client(timeout=12.0) as client:
                r = client.post(url, json={"contents": [{"parts": [{"text": prompt}]}]})
                if r.status_code == 200:
                    raw = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                    raw = re.sub(r"^```(?:json)?|```$", "", raw, flags=re.MULTILINE).strip()
                    return json.loads(raw)
        except Exception:
            return None

    if settings.OPENAI_API_KEY:
        try:
            with httpx.Client(timeout=12.0) as client:
                r = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [{"role": "user", "content": prompt}],
                        "temperature": 0.2,
                    },
                )
                if r.status_code == 200:
                    raw = r.json()["choices"][0]["message"]["content"].strip()
                    raw = re.sub(r"^```(?:json)?|```$", "", raw, flags=re.MULTILINE).strip()
                    return json.loads(raw)
        except Exception:
            return None
    return None


def generate_care_plan_draft(notes: str, *, use_ai_refinement: bool = False) -> Dict:
    """
    Parse consultation notes into a structured, plain-language Care Plan draft:
    reuses parse_prescription_text() for structured medication schedules + extracts
    follow-up date, lifestyle advice, and red-flag symptoms.
    """
    notes_clean = (notes or "").strip()
    notes_lower = notes_clean.lower()

    # Split prose clauses (e.g. "... Qty: 30 and continue Tab. Metformin ...") onto separate lines so every drug parses cleanly
    parse_ready = re.sub(
        r"\s*(?:;|\band\s+(?=(?:start|continue|take|add|tab\.?|cap\.?|syp\.?|inj\.?)))",
        "\n",
        notes_clean,
        flags=re.IGNORECASE,
    )
    parse_ready = re.sub(r"\.\s+(?=(?:start|continue|take|tab\.?|cap\.?|syp\.?|inj\.?))", "\n", parse_ready, flags=re.IGNORECASE)

    extracted_meds, _, _ = parse_prescription_text(parse_ready)
    meds_list = [
        {
            "name": m.name,
            "dosage": m.dosage,
            "form": m.form,
            "frequency": m.frequency,
            "meal_relation": m.meal_relation,
            "schedule_times": m.schedule_times or ["08:00"],
            "quantity": m.quantity or 30,
            "instructions": m.instructions or f"Take {m.dosage} {m.frequency.lower()} ({m.meal_relation.lower()}).",
        }
        for m in extracted_meds
    ]

    follow_up_date = _extract_follow_up_date(notes_lower)

    lifestyle: List[str] = []
    for keywords, tip in LIFESTYLE_RULES:
        if any(k in notes_lower for k in keywords) and tip not in lifestyle:
            lifestyle.append(tip)

    # Also capture explicit lifestyle hints from notes
    if "hydrate" in notes_lower or "water" in notes_lower or "fluid" in notes_lower:
        tip = "Drink 2-2.5 liters of water daily unless fluid-restricted by your doctor."
        if tip not in lifestyle:
            lifestyle.append(tip)
    if not lifestyle:
        lifestyle = [
            "Take all medications consistently at scheduled times and do not skip doses.",
            "Stay hydrated, maintain balanced meals, and get adequate rest.",
        ]

    red_flags = list(RED_FLAG_DEFAULTS)

    med_names_str = ", ".join(f"{m['name']} ({m['dosage']})" for m in meds_list[:4])
    if meds_list:
        summary = (
            f"Your doctor has reviewed your consultation and recommended starting or continuing: {med_names_str}. "
            f"Follow the daily schedule carefully, adopt the lifestyle guidance below, and return for your follow-up review on {follow_up_date}."
        )
    else:
        summary = (
            f"Based on today's consultation, please follow the personalized care and lifestyle guidance below carefully "
            f"and schedule your follow-up visit on {follow_up_date}."
        )

    if use_ai_refinement:
        llm_out = _generate_with_llm_optional(notes_clean)
        if isinstance(llm_out, dict):
            if llm_out.get("patient_summary"):
                summary = str(llm_out["patient_summary"]).strip()
            if llm_out.get("follow_up_date"):
                follow_up_date = str(llm_out["follow_up_date"]).strip()
            if isinstance(llm_out.get("lifestyle_recommendations"), list) and llm_out["lifestyle_recommendations"]:
                lifestyle = [str(x).strip() for x in llm_out["lifestyle_recommendations"][:5]]
            if isinstance(llm_out.get("red_flag_symptoms"), list) and llm_out["red_flag_symptoms"]:
                red_flags = [str(x).strip() for x in llm_out["red_flag_symptoms"][:4]]

    return {
        "patient_summary": summary,
        "medications": meds_list,
        "follow_up_date": follow_up_date,
        "lifestyle_recommendations": lifestyle,
        "red_flag_symptoms": red_flags,
        "estimated_minutes_saved": 6.5,
    }
