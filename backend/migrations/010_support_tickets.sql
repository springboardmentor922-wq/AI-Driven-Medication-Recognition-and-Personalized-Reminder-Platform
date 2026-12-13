CREATE TABLE support_tickets (
    id BIGSERIAL PRIMARY KEY,

    user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    subject VARCHAR(160) NOT NULL,
    description TEXT NOT NULL,

    category VARCHAR(30) NOT NULL DEFAULT 'general',
    priority VARCHAR(12) NOT NULL DEFAULT 'normal',
    status VARCHAR(20) NOT NULL DEFAULT 'open',

    admin_response TEXT,
    responded_by_admin_id INTEGER
        REFERENCES users(id) ON DELETE SET NULL,
    responded_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_support_ticket_category
        CHECK (category IN (
            'general',
            'account',
            'technical',
            'medication',
            'other'
        )),

    CONSTRAINT ck_support_ticket_priority
        CHECK (priority IN ('low', 'normal', 'high')),

    CONSTRAINT ck_support_ticket_status
        CHECK (status IN (
            'open',
            'in_progress',
            'resolved',
            'closed'
        )),

    CONSTRAINT ck_support_ticket_subject
        CHECK (length(trim(subject)) > 0),

    CONSTRAINT ck_support_ticket_description
        CHECK (length(trim(description)) > 0)
);

CREATE INDEX ix_support_tickets_user_created
    ON support_tickets(user_id, created_at DESC);

CREATE INDEX ix_support_tickets_status_created
    ON support_tickets(status, created_at DESC);

CREATE INDEX ix_support_tickets_created
    ON support_tickets(created_at DESC);

INSERT INTO schema_migrations (version, description)
VALUES (
    '010_support_tickets',
    'Add persistent user support tickets and administrator responses'
)
ON CONFLICT (version) DO NOTHING;
