# PillSync — Entity Relationship Diagram

This Mermaid ER diagram reflects the current SQLAlchemy schema for accounts, assignments, medication schedules, dose records, and audit/security data.

```mermaid
erDiagram
    ROLES ||--o{ USERS : defines_role_for
    USERS ||--o| PATIENT_PROFILES : has
    USERS ||--o| CAREGIVER_PROFILES : has
    CAREGIVER_PROFILES ||--o{ CAREGIVER_ASSIGNMENTS : assigned_to
    PATIENT_PROFILES ||--o{ CAREGIVER_ASSIGNMENTS : receives_caregiver
    PATIENT_PROFILES ||--o{ HEALTH_CONDITIONS : records
    PATIENT_PROFILES ||--o{ MEDICINES : manages
    MEDICINES ||--o{ DOSE_RECORDS : schedules
    PATIENT_PROFILES ||--o{ REFILL_NOTIFICATIONS : receives
    MEDICINES ||--o{ REFILL_NOTIFICATIONS : triggers
    USERS ||--o{ REVOKED_TOKENS : revokes
    USERS ||--o{ ADMIN_AUDIT_EVENTS : performs
    USERS o|--o{ ADMIN_AUDIT_EVENTS : targets

    ROLES {
        uuid role_id PK
        varchar role_name UK "patient, caregiver, admin"
    }

    USERS {
        uuid user_id PK
        varchar full_name "User full name"
        varchar email UK "Normalized lowercase unique email"
        varchar password_hash "Argon2 / bcrypt hash"
        uuid role_id FK "References roles(role_id)"
        timestamptz created_at "Account creation timestamp"
        boolean is_active "Account status flag"
        timestamptz updated_at "Last update timestamp"
    }

    PATIENT_PROFILES {
        uuid patient_id PK
        uuid user_id FK,UK "1-to-1 references users(user_id)"
        date date_of_birth "Patient date of birth"
        varchar contact_number "Contact phone number"
    }

    CAREGIVER_PROFILES {
        uuid caregiver_id PK
        uuid user_id FK,UK "1-to-1 references users(user_id)"
        varchar contact_number "Contact phone number"
    }

    CAREGIVER_ASSIGNMENTS {
        uuid assignment_id PK
        uuid caregiver_id FK "References caregiver_profiles(caregiver_id)"
        uuid patient_id FK "References patient_profiles(patient_id)"
        timestamptz assigned_at "Timestamp of assignment"
    }

    HEALTH_CONDITIONS {
        uuid condition_id PK
        uuid patient_id FK "References patient_profiles(patient_id)"
        varchar condition_name "e.g. Hypertension, Diabetes"
        text description "Optional description"
        timestamptz created_at "Condition record timestamp"
    }

    MEDICINES {
        uuid medicine_id PK
        uuid patient_id FK
        varchar name
        varchar brand_name "Optional"
        varchar generic_name "Optional"
        varchar strength
        varchar dosage_amount
        varchar dosage_unit "Optional"
        float units_per_dose
        varchar frequency
        int duration_days
        date start_date
        date end_date
        json timing_slots
        varchar food_instruction
        text instructions "Optional"
        varchar prescriber_name "Optional"
        varchar prescriber_contact "Optional"
        float initial_quantity
        float current_stock
        float low_stock_threshold
        int refill_cycle
        boolean reminders_enabled
        varchar status
    }

    DOSE_RECORDS {
        uuid dose_id PK
        uuid medicine_id FK
        timestamp scheduled_for UK
        varchar status
        timestamp snoozed_until
        timestamp taken_at
    }

    REFILL_NOTIFICATIONS {
        uuid notification_id PK
        uuid patient_id FK
        uuid medicine_id FK
        varchar event_type
        varchar event_key UK "Unique per medicine refill cycle"
        text message
        float remaining_quantity
        varchar quantity_unit
        date expected_refill_date
        boolean is_read
        timestamptz resolved_at
        timestamptz created_at
    }

    REVOKED_TOKENS {
        uuid jti PK "JWT Token Identifier"
        uuid user_id FK "References users(user_id)"
        timestamptz expires_at "Token original expiry"
        timestamptz revoked_at "Revocation timestamp"
    }

    ADMIN_AUDIT_EVENTS {
        uuid event_id PK
        uuid actor_user_id FK "Admin who performed action"
        varchar action "e.g. user.updated, caregiver.assigned, caregiver.unassigned"
        uuid target_user_id FK "Target user or patient"
        jsonb metadata "Event payload / diff"
        timestamptz created_at "Audit timestamp"
    }
```

## Schema Relationships and Multiplicity
1. **Roles to Users (1 : N)**: Each user must belong to exactly one role (`patient`, `caregiver`, or `admin`).
2. **Users to Patient Profiles (1 : 0..1)**: A user with role `patient` has exactly one corresponding `patient_profiles` record.
3. **Users to Caregiver Profiles (1 : 0..1)**: A user with role `caregiver` has exactly one corresponding `caregiver_profiles` record.
4. **Caregiver to Patient Assignments (M : N)**: A caregiver can be assigned to multiple patients, and a patient can have multiple authorized caregivers. This is bridged by `caregiver_assignments` with a composite unique constraint on `(caregiver_id, patient_id)`.
5. **Patient Profiles to Health Conditions (1 : N)**: Each patient can maintain multiple basic health conditions.
6. **Patient Profiles to Medicines (1 : N)**: Each patient can enter multiple medicines with patient-confirmed instructions, timing, and stock.
7. **Medicines to Dose Records (1 : N)**: Each scheduled medicine occurrence is unique by `(medicine_id, scheduled_for)` and records its status/snooze/taken timestamp.
8. **Refill Notifications**: Patient-scoped notifications record stock events and are deduplicated by medicine and refill cycle.
9. **Security Tables**: `revoked_tokens` tracks tokens invalidated on user logout until expiration; `admin_audit_events` logs management actions and caregiver assignment changes.
