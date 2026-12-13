CREATE TABLE medication_refills (
    id SERIAL PRIMARY KEY,

    medication_id INTEGER NOT NULL,
    patient_id INTEGER NOT NULL,

    quantity_before INTEGER NOT NULL,
    quantity_added INTEGER NOT NULL,
    quantity_after INTEGER NOT NULL,

    notes VARCHAR(500),

    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_medication_refills_medication
        FOREIGN KEY (medication_id)
        REFERENCES medications(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_medication_refills_patient
        FOREIGN KEY (patient_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT check_refill_quantity_before
        CHECK (quantity_before >= 0),

    CONSTRAINT check_refill_quantity_added
        CHECK (quantity_added > 0),

    CONSTRAINT check_refill_quantity_after
        CHECK (quantity_after = quantity_before + quantity_added)
);

CREATE INDEX ix_medication_refills_medication_id
    ON medication_refills(medication_id);

CREATE INDEX ix_medication_refills_patient_id
    ON medication_refills(patient_id);

CREATE INDEX ix_medication_refills_recorded_at
    ON medication_refills(recorded_at DESC);

INSERT INTO schema_migrations (version, description)
VALUES (
    '008_medication_refills',
    'Add patient-scoped medication refill history and stock tracking'
)
ON CONFLICT (version) DO NOTHING;
