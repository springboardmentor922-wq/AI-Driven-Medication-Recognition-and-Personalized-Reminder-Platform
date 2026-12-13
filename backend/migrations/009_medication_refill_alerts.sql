CREATE TABLE medication_refill_alerts (
    id BIGSERIAL PRIMARY KEY,

    medication_id INTEGER NOT NULL
        REFERENCES medications(id) ON DELETE CASCADE,

    patient_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    status VARCHAR(20) NOT NULL DEFAULT 'active',
    threshold INTEGER NOT NULL DEFAULT 5,
    quantity_at_alert INTEGER NOT NULL,

    triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_refill_alert_status
        CHECK (status IN ('active', 'resolved')),

    CONSTRAINT ck_refill_alert_threshold
        CHECK (threshold >= 0),

    CONSTRAINT ck_refill_alert_quantity
        CHECK (quantity_at_alert >= 0),

    CONSTRAINT ck_refill_alert_resolution
        CHECK (
            (status = 'active' AND resolved_at IS NULL)
            OR
            (status = 'resolved' AND resolved_at IS NOT NULL)
        )
);

CREATE UNIQUE INDEX uq_refill_alert_active_medication
    ON medication_refill_alerts(medication_id)
    WHERE status = 'active';

CREATE INDEX ix_refill_alert_patient_status
    ON medication_refill_alerts(patient_id, status);

CREATE TABLE medication_refill_alert_deliveries (
    id BIGSERIAL PRIMARY KEY,

    alert_id BIGINT NOT NULL
        REFERENCES medication_refill_alerts(id) ON DELETE CASCADE,

    recipient_user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    recipient_role VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',

    attempt_count INTEGER NOT NULL DEFAULT 0,
    last_attempt_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_refill_alert_recipient
        UNIQUE (alert_id, recipient_user_id),

    CONSTRAINT ck_refill_delivery_role
        CHECK (recipient_role IN ('patient', 'caregiver')),

    CONSTRAINT ck_refill_delivery_status
        CHECK (status IN ('pending', 'sent')),

    CONSTRAINT ck_refill_delivery_attempt_count
        CHECK (attempt_count >= 0),

    CONSTRAINT ck_refill_delivery_sent_at
        CHECK (
            (status = 'pending' AND sent_at IS NULL)
            OR
            (status = 'sent' AND sent_at IS NOT NULL)
        )
);

CREATE INDEX ix_refill_delivery_pending
    ON medication_refill_alert_deliveries(status, alert_id);

CREATE INDEX ix_refill_delivery_recipient
    ON medication_refill_alert_deliveries(recipient_user_id, status);

INSERT INTO schema_migrations (version, description)
VALUES (
    '009_medication_refill_alerts',
    'Add low-stock alert episodes and per-recipient notification delivery tracking'
)
ON CONFLICT (version) DO NOTHING;
