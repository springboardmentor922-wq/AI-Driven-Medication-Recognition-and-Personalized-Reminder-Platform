CREATE TABLE care_chat_conversations (
    id SERIAL PRIMARY KEY,
    patient_profile_id INTEGER NOT NULL,
    caregiver_profile_id INTEGER NOT NULL,
    last_message_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_care_chat_conversations_patient
        FOREIGN KEY (patient_profile_id)
        REFERENCES patient_profiles(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_care_chat_conversations_caregiver
        FOREIGN KEY (caregiver_profile_id)
        REFERENCES caregiver_profiles(id)
        ON DELETE CASCADE,

    CONSTRAINT uq_care_chat_patient_caregiver
        UNIQUE (patient_profile_id, caregiver_profile_id)
);

CREATE INDEX ix_care_chat_conversations_id
    ON care_chat_conversations(id);


CREATE TABLE care_chat_messages (
    id SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL,
    sender_user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ,

    CONSTRAINT fk_care_chat_messages_conversation
        FOREIGN KEY (conversation_id)
        REFERENCES care_chat_conversations(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_care_chat_messages_sender
        FOREIGN KEY (sender_user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

CREATE INDEX ix_care_chat_messages_id
    ON care_chat_messages(id);

CREATE INDEX ix_care_chat_messages_conversation_created
    ON care_chat_messages(conversation_id, created_at);


INSERT INTO schema_migrations (version, description)
VALUES (
    '007_care_chat',
    'Create isolated patient-caregiver private chat conversations and messages'
)
ON CONFLICT (version) DO NOTHING;
