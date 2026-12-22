-- PillSync MySQL 8.x Relational Schema (Milestone 1 & Milestone 2)
-- Run against local MySQL:
--   mysql -u root -p < database/mysql_schema.sql

CREATE DATABASE IF NOT EXISTS pill
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pill;

CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(32) NOT NULL UNIQUE,
  description VARCHAR(200) NULL
) ENGINE=InnoDB;

INSERT IGNORE INTO roles (name, description) VALUES
  ('patient', 'Patient managing personal medicines, schedules, and reminders'),
  ('caregiver', 'Caregiver or clinician monitoring assigned patients and alert settings'),
  ('admin', 'Platform administrator managing user accounts and caregiver assignments');

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'patient',
  phone VARCHAR(40) NULL,
  avatar_color VARCHAR(24) NOT NULL DEFAULT '#0F766E',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS caregiver_profiles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL,
  phone VARCHAR(40) NULL,
  specialization VARCHAR(120) NULL DEFAULT 'Medication Care',
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_caregiver_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS patient_profiles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  caregiver_id INT NULL,
  full_name VARCHAR(120) NOT NULL,
  age INT NULL,
  date_of_birth VARCHAR(24) NULL,
  phone VARCHAR(40) NULL,
  email VARCHAR(180) NULL,
  relationship_label VARCHAR(64) NOT NULL DEFAULT 'Self',
  primary_condition VARCHAR(120) NOT NULL DEFAULT 'General Wellness',
  emergency_contact VARCHAR(160) NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_patient_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_patient_caregiver FOREIGN KEY (caregiver_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS health_conditions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  condition_name VARCHAR(140) NOT NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_hc_patient (patient_id),
  CONSTRAINT fk_hc_patient FOREIGN KEY (patient_id) REFERENCES patient_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS medications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  name VARCHAR(140) NOT NULL,
  medicine_type VARCHAR(40) NOT NULL DEFAULT 'Tablet',
  dosage VARCHAR(64) NOT NULL,
  condition_category VARCHAR(64) NOT NULL DEFAULT 'General Wellness',
  initial_quantity DOUBLE NOT NULL DEFAULT 30,
  remaining_stock DOUBLE NOT NULL DEFAULT 30,
  unit VARCHAR(32) NOT NULL DEFAULT 'tablets',
  qty_per_dose DOUBLE NOT NULL DEFAULT 1,
  frequency_per_day INT NOT NULL DEFAULT 1,
  schedule_slots VARCHAR(80) NOT NULL DEFAULT 'morning',
  morning_time VARCHAR(10) NOT NULL DEFAULT '08:00',
  afternoon_time VARCHAR(10) NOT NULL DEFAULT '13:30',
  night_time VARCHAR(10) NOT NULL DEFAULT '21:00',
  start_date VARCHAR(24) NULL,
  end_date VARCHAR(24) NULL,
  repeat_days VARCHAR(64) NOT NULL DEFAULT 'Daily',
  instructions VARCHAR(255) NULL,
  prescription_expiry VARCHAR(32) NULL,
  lead_time_days INT NOT NULL DEFAULT 5,
  ocr_source_text TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_meds_patient (patient_id),
  CONSTRAINT fk_meds_patient FOREIGN KEY (patient_id) REFERENCES patient_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS dose_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  medication_id INT NOT NULL,
  patient_id INT NOT NULL,
  scheduled_date VARCHAR(16) NOT NULL,
  slot VARCHAR(24) NOT NULL,
  scheduled_time VARCHAR(10) NOT NULL DEFAULT '08:00',
  status VARCHAR(24) NOT NULL DEFAULT 'pending',
  action_at DATETIME NULL,
  quantity_taken DOUBLE NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  INDEX idx_dose_med (medication_id),
  INDEX idx_dose_patient_date (patient_id, scheduled_date),
  CONSTRAINT fk_dose_med FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE,
  CONSTRAINT fk_dose_patient FOREIGN KEY (patient_id) REFERENCES patient_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notification_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  recipient_user_id INT NULL,
  medication_id INT NULL,
  alert_type VARCHAR(32) NOT NULL,
  channel VARCHAR(24) NOT NULL DEFAULT 'push',
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_patient (patient_id),
  CONSTRAINT fk_notif_patient FOREIGN KEY (patient_id) REFERENCES patient_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_user FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_notif_med FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notification_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  push_enabled TINYINT(1) NOT NULL DEFAULT 1,
  email_enabled TINYINT(1) NOT NULL DEFAULT 1,
  sms_enabled TINYINT(1) NOT NULL DEFAULT 0,
  low_stock_threshold_days INT NOT NULL DEFAULT 5,
  caregiver_escalation_minutes INT NOT NULL DEFAULT 45,
  morning_window VARCHAR(10) NOT NULL DEFAULT '08:00',
  afternoon_window VARCHAR(10) NOT NULL DEFAULT '13:30',
  night_window VARCHAR(10) NOT NULL DEFAULT '21:00',
  CONSTRAINT fk_setting_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  user_email VARCHAR(180) NULL,
  user_role VARCHAR(32) NULL,
  action VARCHAR(64) NOT NULL,
  resource VARCHAR(80) NOT NULL,
  details TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_action (action),
  INDEX idx_audit_user (user_id),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

