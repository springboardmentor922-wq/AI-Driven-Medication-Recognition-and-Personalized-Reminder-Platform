# PillSync Database Schema Design

PillSync uses a unified relational schema via SQLAlchemy ORM supporting **PostgreSQL** in production and **SQLite** in local development/testing.

## Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ USER_SESSIONS : has
    USERS ||--o{ PATIENT_PROFILES : owns
    USERS ||--o{ CAREGIVER_ASSIGNMENTS : monitors
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--|| NOTIFICATION_PREFERENCES : configures
    USERS ||--o{ AUDIT_LOGS : generates

    PATIENT_PROFILES ||--o{ CAREGIVER_ASSIGNMENTS : monitored_by
    PATIENT_PROFILES ||--o{ PRESCRIPTIONS : has
    PATIENT_PROFILES ||--o{ MEDICINES : takes
    PATIENT_PROFILES ||--o{ REMINDER_LOGS : receives
    PATIENT_PROFILES ||--o{ ADHERENCE_RECORDS : tracks

    PRESCRIPTIONS ||--o{ MEDICINES : links
    MEDICINES ||--o{ DOSAGE_SCHEDULES : scheduled_by
    MEDICINES ||--o{ REMINDER_LOGS : triggers
    MEDICINES ||--o{ ADHERENCE_RECORDS : logs
    MEDICINES ||--o{ STOCK_TRANSACTIONS : tracks
    DOSAGE_SCHEDULES ||--o{ REMINDER_LOGS : generates
    REMINDER_LOGS ||--o| ADHERENCE_RECORDS : records
```

## Core Tables Summary
1. **`users`**: Account credentials, role (`patient`, `caregiver`, `admin`), OAuth2 provider metadata, emergency contacts.
2. **`user_sessions`**: Refresh token JTIs, user-agent, IP, expiry, and revocation status for active session management.
3. **`patient_profiles`**: Supports multi-profile family tracking (e.g., self, elderly parent, child) with chronic conditions & allergies.
4. **`caregiver_assignments`**: Maps caregivers to patient profiles with granular alert flags (`notify_missed_dose`, `notify_low_stock`, `notify_emergency`).
5. **`prescriptions`**: Uploaded prescription images, doctor/clinic metadata, expiry dates, raw OCR text, and extracted structured JSON.
6. **`medicines`**: Disease-categorized medicines (`Blood Pressure`, `Diabetes`, `Thyroid`, `Antibiotics`, `Vitamins`, `Heart Medications`, `Other`), stock quantities, dosage per intake, and low-stock alert thresholds.
7. **`dosage_schedules`**: Morning/Afternoon/Night/Custom time slots, repeat reminder intervals, and active days of week.
8. **`reminder_logs`**: Individual scheduled reminder instances with states (`pending`, `sent`, `snoozed`, `taken`, `missed`) and snooze timestamps.
9. **`adherence_records`**: Immutable consumption history (`taken`, `missed`, `skipped`) powering adherence % and consistency analytics.
10. **`stock_transactions`**: Ledger of initial stock, automatic dose deductions, and manual refills.
11. **`notifications`**: Multi-channel delivery log (`push`, `email`, `sms`, `whatsapp`, `in_app`) for reminders, refills, missed doses, prescription expiries, and emergency caregiver alerts.
12. **`notification_preferences`**: Per-user channel toggles, quiet hours, and refill alert lead days.
13. **`audit_logs`**: Platform-wide security & operational audit trail for Admin monitoring.
