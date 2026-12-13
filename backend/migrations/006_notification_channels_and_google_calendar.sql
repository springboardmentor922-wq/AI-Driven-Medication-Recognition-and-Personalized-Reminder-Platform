CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    description TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id INTEGER PRIMARY KEY
        REFERENCES users(id) ON DELETE CASCADE,

    firebase_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    google_calendar_enabled BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS google_calendar_connections (
    user_id INTEGER PRIMARY KEY
        REFERENCES users(id) ON DELETE CASCADE,

    encrypted_credentials TEXT NOT NULL,
    calendar_id VARCHAR(255) NOT NULL DEFAULT 'primary',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS google_calendar_events (
    id BIGSERIAL PRIMARY KEY,

    schedule_id INTEGER NOT NULL UNIQUE
        REFERENCES medication_schedules(id) ON DELETE CASCADE,

    patient_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    calendar_id VARCHAR(255) NOT NULL,
    event_id VARCHAR(255) NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_google_calendar_event
        UNIQUE (calendar_id, event_id)
);

CREATE INDEX IF NOT EXISTS ix_google_calendar_events_patient
    ON google_calendar_events(patient_id);

INSERT INTO schema_migrations (version, description)
VALUES (
    '006_notification_channels_and_google_calendar',
    'Add patient notification preferences and Google Calendar connection/event mappings'
)
ON CONFLICT (version) DO NOTHING;
