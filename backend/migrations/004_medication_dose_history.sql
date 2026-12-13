CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    description TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medication_dose_history (
    id BIGSERIAL PRIMARY KEY,
    reminder_id INTEGER UNIQUE
        REFERENCES reminders(id) ON DELETE SET NULL,
    patient_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    medication_id INTEGER
        REFERENCES medications(id) ON DELETE SET NULL,
    schedule_id INTEGER
        REFERENCES medication_schedules(id) ON DELETE SET NULL,
    medication_name VARCHAR(255) NOT NULL,
    dosage VARCHAR(255),
    scheduled_for TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    actual_action_at TIMESTAMPTZ,
    snooze_until TIMESTAMPTZ,
    snooze_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_dose_history_status
        CHECK (status IN ('pending', 'taken', 'missed', 'snoozed')),
    CONSTRAINT ck_dose_history_snooze_count
        CHECK (snooze_count >= 0)
);

CREATE INDEX IF NOT EXISTS ix_dose_history_patient_scheduled
    ON medication_dose_history(patient_id, scheduled_for DESC);

CREATE INDEX IF NOT EXISTS ix_dose_history_patient_status
    ON medication_dose_history(patient_id, status);

CREATE INDEX IF NOT EXISTS ix_dose_history_medication_scheduled
    ON medication_dose_history(medication_id, scheduled_for DESC);

CREATE TABLE IF NOT EXISTS medication_dose_events (
    id BIGSERIAL PRIMARY KEY,
    history_id BIGINT NOT NULL
        REFERENCES medication_dose_history(id) ON DELETE CASCADE,
    patient_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    event_type VARCHAR(30) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    snooze_until TIMESTAMPTZ,
    snooze_minutes INTEGER,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_dose_event_type
        CHECK (event_type IN (
            'generated', 'taken', 'snoozed', 'missed', 'reopened'
        ))
);

CREATE INDEX IF NOT EXISTS ix_dose_events_history_time
    ON medication_dose_events(history_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS ix_dose_events_patient_time
    ON medication_dose_events(patient_id, occurred_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_dose_event_generated
    ON medication_dose_events(history_id)
    WHERE event_type = 'generated';

INSERT INTO medication_dose_history (
    reminder_id,
    patient_id,
    medication_id,
    schedule_id,
    medication_name,
    dosage,
    scheduled_for,
    status,
    actual_action_at,
    snooze_until,
    snooze_count,
    created_at,
    updated_at
)
SELECT
    r.id,
    r.patient_id,
    r.medication_id,
    r.schedule_id,
    COALESCE(m.name, 'Unknown medication'),
    m.dosage,
    r.scheduled_for,
    r.status,
    r.actual_action_at,
    r.snooze_until,
    r.snooze_count,
    r.created_at,
    r.updated_at
FROM reminders r
LEFT JOIN medications m ON m.id = r.medication_id
ON CONFLICT (reminder_id) DO NOTHING;

INSERT INTO medication_dose_events (
    history_id,
    patient_id,
    event_type,
    occurred_at,
    metadata
)
SELECT
    h.id,
    h.patient_id,
    'generated',
    h.created_at,
    jsonb_build_object(
        'source', 'legacy_reminder_backfill',
        'note', 'Generation inferred from existing reminder record'
    )
FROM medication_dose_history h
WHERE h.reminder_id IS NOT NULL
AND NOT EXISTS (
    SELECT 1
    FROM medication_dose_events e
    WHERE e.history_id = h.id
      AND e.event_type = 'generated'
);

INSERT INTO schema_migrations (version, description)
VALUES (
    '004_medication_dose_history',
    'Create dose history and append-only dose event foundation'
)
ON CONFLICT (version) DO NOTHING;
