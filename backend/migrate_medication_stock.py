
from sqlalchemy import inspect, text

from backend.database import engine


def migrate_medication_stock():
    inspector = inspect(engine)

    if not inspector.has_table("medications"):
        raise RuntimeError("The medications table does not exist.")

    existing_columns = {
        column["name"]
        for column in inspector.get_columns("medications")
    }

    columns_to_add = {
        "stock_quantity": "DECIMAL(10, 2) NULL",
        "stock_unit": "VARCHAR(30) NULL",
        "quantity_per_dose": "DECIMAL(10, 2) NULL",
        "low_stock_threshold": "DECIMAL(10, 2) NULL",
    }

    with engine.begin() as connection:

        # Add missing medication columns
        for column_name, column_definition in columns_to_add.items():
            if column_name in existing_columns:
                print(f"Already exists: {column_name}")
                continue

            connection.execute(
                text(
                    f"ALTER TABLE medications "
                    f"ADD COLUMN {column_name} {column_definition}"
                )
            )
            print(f"Added column: {column_name}")

        # Create low-stock notification log table if missing
        connection.execute(text("""
            CREATE TABLE IF NOT EXISTS low_stock_notification_logs (
                id INT NOT NULL AUTO_INCREMENT,
                medication_id INT NOT NULL,
                patient_id INT NOT NULL,
                is_active BOOLEAN NOT NULL DEFAULT FALSE,
                notified_at DATETIME NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uq_low_stock_medication (medication_id),
                INDEX ix_low_stock_medication (medication_id),
                INDEX ix_low_stock_patient (patient_id),
                CONSTRAINT fk_low_stock_medication
                    FOREIGN KEY (medication_id) REFERENCES medications(id),
                CONSTRAINT fk_low_stock_patient
                    FOREIGN KEY (patient_id) REFERENCES users(id)
            )
        """))

        print("Verified table: low_stock_notification_logs")

        # Check existing delivery tracking columns
        existing_log_columns = {
            row[0]
            for row in connection.execute(
                text("""
                    SELECT COLUMN_NAME
                    FROM information_schema.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE()
                    AND TABLE_NAME = 'low_stock_notification_logs'
                """)
            ).fetchall()
        }

        log_columns_to_add = {
            "push_sent": "BOOLEAN NOT NULL DEFAULT FALSE",
            "email_sent": "BOOLEAN NOT NULL DEFAULT FALSE",
            "last_attempt_at": "DATETIME NULL",
        }

        for column_name, column_definition in log_columns_to_add.items():
            if column_name in existing_log_columns:
                print(f"Already exists: {column_name}")
                continue

            connection.execute(
                text(
                    f"ALTER TABLE low_stock_notification_logs "
                    f"ADD COLUMN {column_name} {column_definition}"
                )
            )
            print(f"Added column: {column_name}")

    print("\nMedication stock migration completed successfully.")


if __name__ == "__main__":
    migrate_medication_stock()
