-- PillSync initial production schema
-- Generated from the current SQLAlchemy ORM metadata.
-- Intended only for a verified empty PostgreSQL production database.
-- Do not execute historical migrations 004-010 after this baseline.

BEGIN;

CREATE TABLE schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    description TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
	id SERIAL NOT NULL,
	email VARCHAR(255) NOT NULL,
	hashed_password VARCHAR(255) NOT NULL,
	role VARCHAR(20) NOT NULL,
	is_active BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	CONSTRAINT check_user_role CHECK (role IN ('patient', 'caregiver', 'admin'))
);

CREATE TABLE appointments (
	id SERIAL NOT NULL,
	patient_id INTEGER NOT NULL,
	doctor_name VARCHAR(150) NOT NULL,
	specialty VARCHAR(120),
	clinic_name VARCHAR(200) NOT NULL,
	appointment_datetime TIMESTAMP WITH TIME ZONE NOT NULL,
	location TEXT,
	notes TEXT,
	status VARCHAR(20) DEFAULT 'scheduled' NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT check_appointment_status CHECK (status IN ('scheduled', 'completed', 'cancelled')),
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE caregiver_profiles (
	id SERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	full_name VARCHAR(150) NOT NULL,
	phone VARCHAR(20),
	relationship_to_patient VARCHAR(100),
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	UNIQUE (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE device_tokens (
	id BIGSERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	token VARCHAR(4096) NOT NULL,
	platform VARCHAR(20) NOT NULL,
	is_active BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_device_tokens_platform CHECK (platform IN ('web', 'android', 'ios')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	UNIQUE (token)
);

CREATE TABLE google_calendar_connections (
	user_id INTEGER NOT NULL,
	encrypted_credentials TEXT NOT NULL,
	calendar_id VARCHAR(255) DEFAULT 'primary' NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE medications (
	id SERIAL NOT NULL,
	patient_id INTEGER NOT NULL,
	name VARCHAR(150) NOT NULL,
	medicine_type VARCHAR(60),
	dosage VARCHAR(100) NOT NULL,
	quantity INTEGER,
	frequency VARCHAR(100) NOT NULL,
	health_condition VARCHAR(200),
	start_date DATE NOT NULL,
	end_date DATE,
	instructions TEXT,
	is_active BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT check_medication_quantity CHECK (quantity IS NULL OR quantity >= 0),
	CONSTRAINT check_medication_dates CHECK (end_date IS NULL OR end_date >= start_date),
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE notification_preferences (
	user_id INTEGER NOT NULL,
	firebase_enabled BOOLEAN DEFAULT 'false' NOT NULL,
	google_calendar_enabled BOOLEAN DEFAULT 'false' NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE patient_profiles (
	id SERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	full_name VARCHAR(150) NOT NULL,
	date_of_birth DATE,
	gender VARCHAR(30),
	phone VARCHAR(20),
	address TEXT,
	emergency_contact_name VARCHAR(150),
	emergency_contact_phone VARCHAR(20),
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	UNIQUE (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE support_tickets (
	id BIGSERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	subject VARCHAR(160) NOT NULL,
	description TEXT NOT NULL,
	category VARCHAR(30) DEFAULT 'general' NOT NULL,
	priority VARCHAR(12) DEFAULT 'normal' NOT NULL,
	status VARCHAR(20) DEFAULT 'open' NOT NULL,
	admin_response TEXT,
	responded_by_admin_id INTEGER,
	responded_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_support_ticket_category CHECK (category IN ('general', 'account', 'technical', 'medication', 'other')),
	CONSTRAINT ck_support_ticket_priority CHECK (priority IN ('low', 'normal', 'high')),
	CONSTRAINT ck_support_ticket_status CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
	CONSTRAINT ck_support_ticket_subject CHECK (length(trim(subject)) > 0),
	CONSTRAINT ck_support_ticket_description CHECK (length(trim(description)) > 0),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(responded_by_admin_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE care_chat_conversations (
	id SERIAL NOT NULL,
	patient_profile_id INTEGER NOT NULL,
	caregiver_profile_id INTEGER NOT NULL,
	last_message_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_care_chat_patient_caregiver UNIQUE (patient_profile_id, caregiver_profile_id),
	FOREIGN KEY(patient_profile_id) REFERENCES patient_profiles (id) ON DELETE CASCADE,
	FOREIGN KEY(caregiver_profile_id) REFERENCES caregiver_profiles (id) ON DELETE CASCADE
);

CREATE TABLE caregiver_patient_assignments (
	id SERIAL NOT NULL,
	caregiver_profile_id INTEGER NOT NULL,
	patient_profile_id INTEGER NOT NULL,
	relationship_label VARCHAR(100),
	assigned_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	CONSTRAINT unique_caregiver_patient UNIQUE (caregiver_profile_id, patient_profile_id),
	FOREIGN KEY(caregiver_profile_id) REFERENCES caregiver_profiles (id) ON DELETE CASCADE,
	FOREIGN KEY(patient_profile_id) REFERENCES patient_profiles (id) ON DELETE CASCADE
);

CREATE TABLE medication_refill_alerts (
	id BIGSERIAL NOT NULL,
	medication_id INTEGER NOT NULL,
	patient_id INTEGER NOT NULL,
	status VARCHAR(20) DEFAULT 'active' NOT NULL,
	threshold INTEGER DEFAULT '5' NOT NULL,
	quantity_at_alert INTEGER NOT NULL,
	triggered_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	resolved_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_refill_alert_status CHECK (status IN ('active', 'resolved')),
	CONSTRAINT ck_refill_alert_threshold CHECK (threshold >= 0),
	CONSTRAINT ck_refill_alert_quantity CHECK (quantity_at_alert >= 0),
	CONSTRAINT ck_refill_alert_resolution CHECK ((status = 'active' AND resolved_at IS NULL) OR (status = 'resolved' AND resolved_at IS NOT NULL)),
	FOREIGN KEY(medication_id) REFERENCES medications (id) ON DELETE CASCADE,
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE medication_refills (
	id SERIAL NOT NULL,
	medication_id INTEGER NOT NULL,
	patient_id INTEGER NOT NULL,
	quantity_before INTEGER NOT NULL,
	quantity_added INTEGER NOT NULL,
	quantity_after INTEGER NOT NULL,
	notes VARCHAR(500),
	recorded_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT check_refill_quantity_before CHECK (quantity_before >= 0),
	CONSTRAINT check_refill_quantity_added CHECK (quantity_added > 0),
	CONSTRAINT check_refill_quantity_after CHECK (quantity_after = quantity_before + quantity_added),
	FOREIGN KEY(medication_id) REFERENCES medications (id) ON DELETE CASCADE,
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE medication_schedules (
	id SERIAL NOT NULL,
	medication_id INTEGER NOT NULL,
	patient_id INTEGER NOT NULL,
	dosage VARCHAR(100) NOT NULL,
	frequency_type VARCHAR(30) NOT NULL,
	weekdays JSON NOT NULL,
	reminder_time TIME WITHOUT TIME ZONE NOT NULL,
	start_date DATE NOT NULL,
	end_date DATE,
	timezone VARCHAR(64) NOT NULL,
	instructions VARCHAR(500),
	is_active BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT check_schedule_dates CHECK (end_date IS NULL OR end_date >= start_date),
	CONSTRAINT check_schedule_frequency CHECK (frequency_type IN ('daily', 'selected_days')),
	FOREIGN KEY(medication_id) REFERENCES medications (id) ON DELETE CASCADE,
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE care_chat_messages (
	id SERIAL NOT NULL,
	conversation_id INTEGER NOT NULL,
	sender_user_id INTEGER NOT NULL,
	content TEXT NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	read_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	FOREIGN KEY(conversation_id) REFERENCES care_chat_conversations (id) ON DELETE CASCADE,
	FOREIGN KEY(sender_user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE google_calendar_events (
	id BIGSERIAL NOT NULL,
	schedule_id INTEGER NOT NULL,
	patient_id INTEGER NOT NULL,
	calendar_id VARCHAR(255) NOT NULL,
	event_id VARCHAR(255) NOT NULL,
	is_active BOOLEAN DEFAULT 'true' NOT NULL,
	synced_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_google_calendar_event UNIQUE (calendar_id, event_id),
	FOREIGN KEY(schedule_id) REFERENCES medication_schedules (id) ON DELETE CASCADE,
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE medication_refill_alert_deliveries (
	id BIGSERIAL NOT NULL,
	alert_id BIGINT NOT NULL,
	recipient_user_id INTEGER NOT NULL,
	recipient_role VARCHAR(20) NOT NULL,
	status VARCHAR(20) DEFAULT 'pending' NOT NULL,
	attempt_count INTEGER DEFAULT '0' NOT NULL,
	last_attempt_at TIMESTAMP WITH TIME ZONE,
	sent_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_refill_alert_recipient UNIQUE (alert_id, recipient_user_id),
	CONSTRAINT ck_refill_delivery_role CHECK (recipient_role IN ('patient', 'caregiver')),
	CONSTRAINT ck_refill_delivery_status CHECK (status IN ('pending', 'sent')),
	CONSTRAINT ck_refill_delivery_attempt_count CHECK (attempt_count >= 0),
	CONSTRAINT ck_refill_delivery_sent_at CHECK ((status = 'pending' AND sent_at IS NULL) OR (status = 'sent' AND sent_at IS NOT NULL)),
	FOREIGN KEY(alert_id) REFERENCES medication_refill_alerts (id) ON DELETE CASCADE,
	FOREIGN KEY(recipient_user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE reminders (
	id SERIAL NOT NULL,
	patient_id INTEGER NOT NULL,
	medication_id INTEGER NOT NULL,
	schedule_id INTEGER NOT NULL,
	scheduled_for TIMESTAMP WITH TIME ZONE NOT NULL,
	status VARCHAR(20) DEFAULT 'pending' NOT NULL,
	actual_action_at TIMESTAMP WITH TIME ZONE,
	snooze_until TIMESTAMP WITH TIME ZONE,
	snooze_count INTEGER DEFAULT 0 NOT NULL,
	delivered_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_reminder_schedule_occurrence UNIQUE (schedule_id, scheduled_for),
	CONSTRAINT check_reminder_status CHECK (status IN ('pending', 'taken', 'missed', 'snoozed')),
	CONSTRAINT check_reminder_snooze_count CHECK (snooze_count >= 0),
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(medication_id) REFERENCES medications (id) ON DELETE CASCADE,
	FOREIGN KEY(schedule_id) REFERENCES medication_schedules (id) ON DELETE CASCADE
);

CREATE TABLE medication_dose_history (
	id BIGSERIAL NOT NULL,
	reminder_id INTEGER,
	patient_id INTEGER NOT NULL,
	medication_id INTEGER,
	schedule_id INTEGER,
	medication_name VARCHAR(255) NOT NULL,
	dosage VARCHAR(255),
	scheduled_for TIMESTAMP WITH TIME ZONE NOT NULL,
	status VARCHAR(20) DEFAULT 'pending' NOT NULL,
	actual_action_at TIMESTAMP WITH TIME ZONE,
	snooze_until TIMESTAMP WITH TIME ZONE,
	snooze_count INTEGER DEFAULT 0 NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_dose_history_status CHECK (status IN ('pending', 'taken', 'missed', 'snoozed')),
	CONSTRAINT ck_dose_history_snooze_count CHECK (snooze_count >= 0),
	UNIQUE (reminder_id),
	FOREIGN KEY(reminder_id) REFERENCES reminders (id) ON DELETE SET NULL,
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(medication_id) REFERENCES medications (id) ON DELETE SET NULL,
	FOREIGN KEY(schedule_id) REFERENCES medication_schedules (id) ON DELETE SET NULL
);

CREATE TABLE medication_dose_events (
	id BIGSERIAL NOT NULL,
	history_id BIGINT NOT NULL,
	patient_id INTEGER NOT NULL,
	event_type VARCHAR(30) NOT NULL,
	occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
	snooze_until TIMESTAMP WITH TIME ZONE,
	snooze_minutes INTEGER,
	metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_dose_event_type CHECK (event_type IN ('generated', 'taken', 'snoozed', 'missed', 'reopened')),
	FOREIGN KEY(history_id) REFERENCES medication_dose_history (id) ON DELETE CASCADE,
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_appointments_appointment_datetime ON appointments (appointment_datetime);

CREATE INDEX ix_appointments_id ON appointments (id);

CREATE INDEX ix_appointments_patient_id ON appointments (patient_id);

CREATE INDEX ix_care_chat_conversations_id ON care_chat_conversations (id);

CREATE INDEX ix_care_chat_messages_conversation_created ON care_chat_messages (conversation_id, created_at);

CREATE INDEX ix_care_chat_messages_id ON care_chat_messages (id);

CREATE INDEX ix_caregiver_patient_assignments_id ON caregiver_patient_assignments (id);

CREATE INDEX ix_caregiver_profiles_id ON caregiver_profiles (id);

CREATE INDEX ix_device_tokens_active_user ON device_tokens (user_id, is_active);

CREATE INDEX ix_device_tokens_id ON device_tokens (id);

CREATE INDEX ix_device_tokens_user_id ON device_tokens (user_id);

CREATE INDEX ix_google_calendar_events_id ON google_calendar_events (id);

CREATE INDEX ix_google_calendar_events_patient_id ON google_calendar_events (patient_id);

CREATE UNIQUE INDEX ix_google_calendar_events_schedule_id ON google_calendar_events (schedule_id);

CREATE INDEX ix_dose_events_history_time ON medication_dose_events (history_id, occurred_at);

CREATE INDEX ix_dose_events_patient_time ON medication_dose_events (patient_id, occurred_at);

CREATE UNIQUE INDEX uq_dose_event_generated ON medication_dose_events (history_id) WHERE event_type = 'generated';

CREATE INDEX ix_dose_history_medication_scheduled ON medication_dose_history (medication_id, scheduled_for);

CREATE INDEX ix_dose_history_patient_scheduled ON medication_dose_history (patient_id, scheduled_for);

CREATE INDEX ix_dose_history_patient_status ON medication_dose_history (patient_id, status);

CREATE INDEX ix_refill_delivery_pending ON medication_refill_alert_deliveries (status, alert_id);

CREATE INDEX ix_refill_delivery_recipient ON medication_refill_alert_deliveries (recipient_user_id, status);

CREATE INDEX ix_refill_alert_patient_status ON medication_refill_alerts (patient_id, status);

CREATE UNIQUE INDEX uq_refill_alert_active_medication ON medication_refill_alerts (medication_id) WHERE status = 'active';

CREATE INDEX ix_medication_refills_id ON medication_refills (id);

CREATE INDEX ix_medication_refills_medication_id ON medication_refills (medication_id);

CREATE INDEX ix_medication_refills_patient_id ON medication_refills (patient_id);

CREATE INDEX ix_medication_refills_recorded_at ON medication_refills (recorded_at);

CREATE INDEX ix_medication_schedules_id ON medication_schedules (id);

CREATE INDEX ix_medication_schedules_medication_id ON medication_schedules (medication_id);

CREATE INDEX ix_medication_schedules_patient_id ON medication_schedules (patient_id);

CREATE INDEX ix_medications_id ON medications (id);

CREATE INDEX ix_medications_patient_id ON medications (patient_id);

CREATE INDEX ix_patient_profiles_id ON patient_profiles (id);

CREATE INDEX ix_reminders_id ON reminders (id);

CREATE INDEX ix_reminders_medication_id ON reminders (medication_id);

CREATE INDEX ix_reminders_patient_id ON reminders (patient_id);

CREATE INDEX ix_reminders_schedule_id ON reminders (schedule_id);

CREATE INDEX ix_reminders_scheduled_for ON reminders (scheduled_for);

CREATE INDEX ix_support_tickets_created ON support_tickets (created_at);

CREATE INDEX ix_support_tickets_id ON support_tickets (id);

CREATE INDEX ix_support_tickets_status_created ON support_tickets (status, created_at);

CREATE INDEX ix_support_tickets_user_created ON support_tickets (user_id, created_at);

CREATE UNIQUE INDEX ix_users_email ON users (email);

CREATE INDEX ix_users_id ON users (id);


INSERT INTO schema_migrations (version, description)
VALUES (
    '000_pillsync_initial_schema',
    'Initial production schema generated from current SQLAlchemy ORM metadata'
);

COMMIT;
