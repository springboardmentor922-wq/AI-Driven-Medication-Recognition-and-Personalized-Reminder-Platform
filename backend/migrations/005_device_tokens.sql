CREATE TABLE IF NOT EXISTS device_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(4096) NOT NULL UNIQUE,
    platform VARCHAR(20) NOT NULL DEFAULT 'web',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_device_tokens_platform
        CHECK (platform IN ('web', 'android', 'ios'))
);

CREATE INDEX IF NOT EXISTS ix_device_tokens_user_id
    ON device_tokens(user_id);

CREATE INDEX IF NOT EXISTS ix_device_tokens_active_user
    ON device_tokens(user_id, is_active);

INSERT INTO schema_migrations (version, description)
VALUES (
    '005_device_tokens',
    'Create authenticated user device-token registration'
)
ON CONFLICT (version) DO NOTHING;
