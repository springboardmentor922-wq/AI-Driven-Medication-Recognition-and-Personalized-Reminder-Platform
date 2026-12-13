
from backend.database import SessionLocal
from backend.models import Medication, MedicationRecurrence


def migrate_existing_medications():
    db = SessionLocal()

    try:
        medications = db.query(Medication).all()

        existing_recurrence_ids = {
            row[0]
            for row in db.query(
                MedicationRecurrence.medication_id
            ).all()
        }

        created_count = 0
        skipped_count = 0

        for medication in medications:

            # Do not overwrite an existing recurrence.
            if medication.id in existing_recurrence_ids:
                skipped_count += 1
                continue

            daily_recurrence = MedicationRecurrence(
                medication_id=medication.id,
                recurrence_type="daily",
                interval_value=1,
                interval_unit="days",
                weekdays=None,
                day_of_month=None,
                anchor_date=medication.start_date
            )

            db.add(daily_recurrence)
            created_count += 1

        db.commit()

        print("\n===== RECURRENCE MIGRATION RESULT =====")
        print(f"Existing medications: {len(medications)}")
        print(f"Daily recurrence records created: {created_count}")
        print(f"Existing recurrence records skipped: {skipped_count}")
        print("Migration completed successfully!")

    except Exception as error:
        db.rollback()
        print("Migration failed. Database changes rolled back.")
        print(error)
        raise

    finally:
        db.close()


if __name__ == "__main__":
    migrate_existing_medications()
