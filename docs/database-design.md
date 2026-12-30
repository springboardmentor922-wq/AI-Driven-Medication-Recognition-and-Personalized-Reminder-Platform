# PillSync — Database Design

The application supports PostgreSQL and SQLite through SQLAlchemy. Alembic migrations manage schema changes; `Base.metadata.create_all` is an optional development convenience for missing tables only. IDs are UUIDs; dose schedule timestamps are stored as timezone-naive local times.

## Tables

### `roles`
- `role_id` UUID primary key.
- `role_name` VARCHAR(24) not null, unique; seed exactly `patient`, `caregiver`, `admin`.
- Seed roles through migration/startup-safe seed logic. Do not allow public role creation.

### `users`
- `user_id` UUID primary key.
- `full_name` VARCHAR(120) not null; trimmed and non-empty.
- `email` VARCHAR(320) not null; normalized lowercase/trimmed; unique constraint on normalized value (store normalized value and enforce `UNIQUE(email)`).
- `password_hash` VARCHAR(255) not null; Argon2id/bcrypt encoded hash only.
- `role_id` UUID not null references `roles.role_id` with `ON DELETE RESTRICT`.
- `created_at` TIMESTAMPTZ not null default `now()`.
- `is_active` BOOLEAN not null default true; deactivation blocks login and API access.
- Optional `updated_at` TIMESTAMPTZ not null default `now()` for account-management updates.

### `patient_profiles`
- `patient_id` UUID primary key.
- `user_id` UUID not null unique references `users.user_id` with `ON DELETE RESTRICT`.
- `date_of_birth` DATE nullable (must not be in the future when provided).
- `contact_number` VARCHAR(32) nullable; store a normalized phone string, do not assume one national format.

### `caregiver_profiles`
- `caregiver_id` UUID primary key.
- `user_id` UUID not null unique references `users.user_id` with `ON DELETE RESTRICT`.
- `contact_number` VARCHAR(32) nullable.

### `caregiver_assignments`
- `assignment_id` UUID primary key.
- `caregiver_id` UUID not null references `caregiver_profiles.caregiver_id` with `ON DELETE RESTRICT`.
- `patient_id` UUID not null references `patient_profiles.patient_id` with `ON DELETE RESTRICT`.
- `assigned_at` TIMESTAMPTZ not null default `now()`.
- Unique constraint `(caregiver_id, patient_id)` prevents duplicate active assignments.
- Indexes on `(caregiver_id, assigned_at)` and `(patient_id, assigned_at)` support both dashboards.

### `health_conditions`
- `condition_id` UUID primary key.
- `patient_id` UUID not null references `patient_profiles.patient_id` with `ON DELETE RESTRICT`.
- `condition_name` VARCHAR(120) not null; trimmed and non-empty.
- `description` TEXT nullable; length-limited at API boundary.
- Optional `created_at` TIMESTAMPTZ not null default `now()`.
- Index on `patient_id`. Patient owns changes; assigned caregiver/admin reads are authorization-checked.

### `medicines`
- `medicine_id` UUID primary key; `patient_id` references `patient_profiles.patient_id`.
- Stores patient-entered medicine name/type/strength, dosage, units per dose, frequency, duration, start/end dates, JSON timing slots, food instructions, and optional notes.
- Stores initial/current quantity, quantity unit, low-stock threshold, refill cycle, reminder preference, snooze interval, active/completed status, and archive timestamp.
- Indexes support patient/status and patient/date schedule lookups.
- Dose values come from the patient's prescription or care instructions; PillSync does not calculate clinical dosing.

### `dose_records`
- `dose_id` UUID primary key; `medicine_id` references `medicines.medicine_id` with `ON DELETE CASCADE`.
- `scheduled_for` stores the scheduled local date/time; `status` records `taken`, `missed`, `snoozed`, or `upcoming`.
- `taken_at` stores the confirmation time; `snoozed_until` stores the requested snooze time.
- Unique constraint `(medicine_id, scheduled_for)` prevents duplicate records for a dose occurrence.
- Schedule reads reconcile overdue occurrences into missed records. This is request-driven; it is not a background scheduler.

### `refill_notifications`
- `notification_id` UUID primary key; `patient_id` and `medicine_id` reference their owning profile/medicine with `ON DELETE CASCADE`.
- Stores event type/key, message, remaining quantity, expected refill date, read state, resolution time, and creation time.
- Unique `(medicine_id, event_key)` prevents duplicate alerts for the same event in one refill cycle. A successful refill increments `medicines.refill_cycle`.
- Forecasts are derived from recorded units-per-dose, scheduled times, remaining stock, and patient-entered threshold; they do not prescribe or alter medication.
## Supporting security/operations tables
These tables support token revocation and admin auditing.

### `revoked_tokens`
- `jti` UUID primary key; `user_id` UUID not null references `users.user_id` with `ON DELETE CASCADE`.
- `expires_at` TIMESTAMPTZ not null; `revoked_at` TIMESTAMPTZ not null default `now()`.
- Used by logout to invalidate an otherwise valid JWT until expiry. Index `expires_at` for cleanup.

### `admin_audit_events`
- `event_id` UUID primary key; `actor_user_id` UUID not null references `users.user_id` with `ON DELETE RESTRICT`.
- `action` VARCHAR(64) not null; `target_user_id` UUID nullable references `users.user_id` with `ON DELETE SET NULL`.
- `metadata` JSONB not null default `{}`; `created_at` TIMESTAMPTZ not null default `now()`.
- Record account status changes and assignment operations. Do not log secrets, password hashes, JWTs, or health-condition text.

## Relationships and integrity
- `roles 1 — many users`.
- `users 1 — 0..1 patient_profiles`; `users 1 — 0..1 caregiver_profiles`.
- `caregiver_profiles many — many patient_profiles` through `caregiver_assignments`.
- `patient_profiles 1 — many health_conditions`.
- `patient_profiles 1 — many medicines` and `patient_profiles 1 — many refill_notifications`; each medicine has many dose records and refill notifications.
- All profile/account pairing and role consistency must be checked in transactional application services: patient role requires patient profile, caregiver role requires caregiver profile, and admin has neither. A cross-table SQL constraint is not straightforward; do not rely on frontend validation.
- Use restrictive foreign keys for core records and account deactivation rather than cascade deletion. The revocation table is the intentional exception.

## Indexing and privacy
- Unique index/constraint on normalized `users.email`.
- Index role/user lookup, profile `user_id` unique keys, assignment endpoints, condition `patient_id`, and audit `created_at`/actor.
- Select explicit response fields; never serialize ORM entities or `password_hash` directly.
- Restrict health-condition data by authenticated patient ownership, active caregiver assignment, or admin role.
- Store secrets outside the database/source repository; database backups and transport should be protected in deployment.
- Assignment rows represent current access; removal deletes the row and writes an admin audit event. There is no assignment-status column or retained assignment history.

