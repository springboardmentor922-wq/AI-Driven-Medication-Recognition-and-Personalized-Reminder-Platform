"""Settings the admin can change while the app is running. Defaults come from config.py / .env;
anything saved in the app_settings table overrides them. Values are cached in memory and
reloaded by the reminder loop on every pass, so a change reaches every worker within seconds."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..models import AppSetting

# key -> (default, min, max, label)
SPEC: dict[str, tuple[int, int, int, str]] = {
    "missed_after_minutes": (config.MISSED_AFTER_MINUTES, 5, 720, "Mark a dose as missed after (minutes)"),
    "snooze_minutes": (config.SNOOZE_MINUTES, 1, 120, "Snooze length (minutes)"),
    "max_snoozes": (config.MAX_SNOOZES, 0, 10, "Snoozes allowed per dose"),
    "refill_lead_days": (config.REFILL_LEAD_DAYS, 1, 30, "Refill alert lead time (days)"),
    "emergency_missed_count": (config.EMERGENCY_MISSED_COUNT, 2, 20, "Missed doses in 24 hours that alert caregivers"),
    "channel_push": (1, 0, 1, "Send phone and browser push"),
    "channel_email": (1, 0, 1, "Send email"),
    "channel_sms": (1, 0, 1, "Send SMS"),
}

_values: dict[str, int] = {k: v[0] for k, v in SPEC.items()}


def get(key: str) -> int:
    return _values[key]


def flag(key: str) -> bool:
    return bool(_values[key])


def reset() -> None:
    _values.update({k: v[0] for k, v in SPEC.items()})


def load(db: Session) -> None:
    """Refresh the cache from the database (missing rows fall back to the defaults)."""
    reset()
    for row in db.scalars(select(AppSetting)):
        if row.key in SPEC:
            try:
                _values[row.key] = int(row.value)
            except ValueError:
                pass


def save(db: Session, updates: dict[str, int]) -> None:
    for key, value in updates.items():
        default, lo, hi, _ = SPEC[key]
        if not lo <= value <= hi:
            raise ValueError(f"{SPEC[key][3]} must be between {lo} and {hi}")
    for key, value in updates.items():
        row = db.get(AppSetting, key)
        if row is None:
            db.add(AppSetting(key=key, value=str(value)))
        else:
            row.value = str(value)
    db.commit()
    load(db)


def snapshot() -> dict:
    return {
        k: {"value": _values[k], "default": v[0], "min": v[1], "max": v[2], "label": v[3]} for k, v in SPEC.items()
    }
