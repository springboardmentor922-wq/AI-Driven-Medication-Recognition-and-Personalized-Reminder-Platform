
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.database import SessionLocal
from app.models import Dose, Schedule

LOCAL_TIMEZONE = ZoneInfo("Asia/Kolkata")


def to_utc_naive(value):
    if value.tzinfo is None:
        return value

    return value.astimezone(timezone.utc).replace(tzinfo=None)


def main():
    db = SessionLocal()

    try:
        now_utc = datetime.now(timezone.utc).replace(tzinfo=None)

        schedules = {
            schedule.id: schedule
            for schedule in db.query(Schedule).all()
        }

        outdated = []

        doses = (
            db.query(Dose)
            .filter(
                Dose.status == "pending",
                Dose.schedule_id.isnot(None),
                Dose.scheduled_time > now_utc,
            )
            .all()
        )

        for dose in doses:
            schedule = schedules.get(dose.schedule_id)

            if not schedule or not schedule.is_active:
                outdated.append(dose)
                continue

            local_time = to_utc_naive(
                dose.scheduled_time
            ).replace(tzinfo=timezone.utc).astimezone(
                LOCAL_TIMEZONE
            )

            scheduled_times = schedule.times or []

            if local_time.strftime("%H:%M") not in scheduled_times:
                outdated.append(dose)
                continue

            if schedule.start_date and local_time.date() < schedule.start_date:
                outdated.append(dose)
                continue

            if schedule.end_date and local_time.date() > schedule.end_date:
                outdated.append(dose)
                continue

            repeat = (schedule.repeat or "daily").lower()

            if repeat == "weekly":
                if local_time.weekday() != schedule.start_date.weekday():
                    outdated.append(dose)
                    continue

            elif repeat == "monthly":
                if local_time.day != schedule.start_date.day:
                    outdated.append(dose)
                    continue

        print("\nOutdated future pending doses found:", len(outdated))

        for dose in outdated[:30]:
            print(
                f"Dose ID: {dose.id} | "
                f"Schedule ID: {dose.schedule_id} | "
                f"Time: {dose.scheduled_time}"
            )

        if not outdated:
            print("Nothing to clean.")
            return

        confirmation = input(
            "\nType DELETE to remove only these outdated records: "
        )

        if confirmation != "DELETE":
            print("Cancelled. No records were deleted.")
            return

        deleted_count = 0

        for dose in outdated:
            db.delete(dose)
            deleted_count += 1

        db.commit()

        print(f"\nSuccessfully deleted {deleted_count} outdated doses.")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()
