from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from .config import APP_TIMEZONE

UTC = timezone.utc
TZ = ZoneInfo(APP_TIMEZONE)


def utcnow() -> datetime:
    return datetime.now(UTC)


def as_utc(dt: datetime | None) -> datetime | None:
    """SQLite returns naive datetimes; treat them as UTC. PostgreSQL returns aware ones."""
    if dt is None:
        return None
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def local_date(dt: datetime) -> date:
    return as_utc(dt).astimezone(TZ).date()


def local_time_str(dt: datetime) -> str:
    return as_utc(dt).astimezone(TZ).strftime("%H:%M")


def combine_local(d: date, t: time) -> datetime:
    """A local date and wall-clock time -> an aware UTC datetime."""
    return datetime.combine(d, t, tzinfo=TZ).astimezone(UTC)


def day_bounds(d: date) -> tuple[datetime, datetime]:
    start = datetime.combine(d, time.min, tzinfo=TZ).astimezone(UTC)
    return start, start + timedelta(days=1)


def period_of(t: time) -> str:
    return "morning" if t.hour < 12 else "afternoon" if t.hour < 17 else "night"
