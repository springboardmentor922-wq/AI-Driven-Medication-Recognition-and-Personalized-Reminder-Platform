# PillSync — Intelligent Medicine Reminder & Medication Tracking Platform

**PillSync** is a full-stack healthcare medication adherence, prescription OCR, and refill forecasting platform built with **FastAPI**, **React (Vite + Tailwind CSS)**, and **SQLAlchemy (PostgreSQL / SQLite)**. It supports role-based workflows across **Patients** (including multi-member **Household / Family Profiles**), **Caregivers**, and **System Administrators**.

---

## Key Capabilities & Milestones

| Milestone | Scope | Implemented Features |
| :--- | :--- | :--- |
| **Milestone 1** *(Weeks 1–2)* | Core Auth, RBAC & Profiles | `bcrypt` password hashing, HS256 **JWT** & **Google OAuth2** Sign-In (`/api/v1/auth/google`), strict `require_role` guards (`PATIENT`, `CAREGIVER`, `ADMIN`), Patient Profiles & Chronic Conditions CRUD, Household **Family Member Profiles** switcher, Caregiver Supervision Portal, and Admin Governance (User Directory, Activate/Suspend toggle, Caregiver-Patient assignment, Global Notification Settings, and **Audit Logs**). |
| **Milestone 2** *(Weeks 3–4)* | Medication, Scheduling & Reminders | **My Medicines** full CRUD with search, active/discontinued status & disease filters; **Dosage Scheduling** (Morning/Afternoon/Evening/Night) with **Google Calendar** 1-click links & RFC 5545 `.ics` export; **Smart Reminder Modal** (`Taken` stock auto-decrement / `Missed` / `Snooze` + Web Audio alarm); **Multi-Channel Notification Hub** (Web Push/FCM, SMTP Email, Twilio SMS, Prescription Expiry & Automated Background Scheduler); and **Medication History** (Daily/Weekly/Monthly). |
| **Milestone 3** *(Weeks 5–6)* | AI OCR & Refill Prediction Engine | Client-side **Tesseract.js** + canvas preprocessing + **PyPDF** + optional **Gemini / OpenAI Vision AI** for handwritten cursive prescriptions; Clinical NLP entity extraction (`OD/BD/TID/1-0-1`, dosage, form, meal timing, noisy handwriting candidates) with editable verification drawer & 1-click schedule import; and **AI Refill Forecast Engine** computing adherence-weighted burn rates, depletion dates, and patient/caregiver low-stock escalations. |
| **Milestone 4** *(Weeks 7–8)* | Analytics, Testing & Containerization | **Adherence Analytics Dashboard** (7-day & 30-day trends, consistency score, streak counter, period & disease-category breakdown, downloadable JSON reports), Admin/Caregiver **Platform Telemetry** (`/api/v1/analytics/platform`), automated **Pytest (46 tests)** + **Vitest / React Testing Library (9 tests)** suites, and production **Docker Compose** (`postgres:16-alpine` + FastAPI + Nginx). |
| **Milestone 5** *(Capstone Innovations)* | Clinical Safety, AI Care Plans, SOS & PDF Reports | **Drug-Drug & Food-Drug Interaction Engine** (polypharmacy risk analysis + candidate check + optional openFDA lookup), **1-Touch Emergency SOS** with GPS coordinates & caregiver escalation, **AI Post-Consultation Care Plan Generator** (consultation notes → patient-friendly schedules, follow-up dates & lifestyle tips with mandatory clinician approval gate & workflow metrics), and **Physician Consultation PDF Report Export**. |

---

## Tech Stack

- **Backend:** Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.0, `psycopg2-binary`, `python-jose`, `bcrypt`, `pypdf`, `httpx`
- **Frontend:** React 19, Vite 8, React Router 7, Tailwind CSS 4, Axios, Lucide Icons, `tesseract.js`
- **Database:** PostgreSQL 16 (Docker / production) and SQLite (zero-config local development)
- **Testing & Containers:** Pytest (`46` tests), Vitest + Testing Library (`9` tests), Docker, Docker Compose, Nginx

---

## Database Schema (17 Relational Tables)

1. **`users`** — Accounts, email, bcrypt hash, active flag, role FK, timestamps.
2. **`roles`** — `PATIENT`, `CAREGIVER`, `ADMIN` role definitions.
3. **`patient_profiles`** — Patient demographics, contact, emergency contact, blood group, address.
4. **`health_conditions`** — Diagnosed chronic conditions, severity, notes.
5. **`family_members`** — Multi-profile household care members (`Self`, `Mother`, `Father`, `Child`, etc.).
6. **`caregiver_profiles`** — Caregiver contact details, qualification, relationship role.
7. **`caregiver_assignments`** — Active supervision mapping between caregivers and patients.
8. **`medicines`** — Medication inventory, dosage, form, disease category, stock, low-stock threshold, dates, `family_member_id` FK.
9. **`medicine_schedules`** — Scheduled intake times, dosage per dose, repeat days, period metadata.
10. **`dose_logs`** — Taken / Missed / Snoozed intake history, `snooze_until`, `snooze_count`, notes.
11. **`notification_tokens`** — Registered FCM / web push device tokens.
12. **`notification_logs`** — Multi-channel delivery history (`Medicine Reminder`, `Missed Dose`, `Snoozed Reminder`, `Schedule Update`, `Prescription Expiry`).
13. **`prescription_scans`** — Stored OCR scan metadata, confidence scores, and imported medication counts.
14. **`system_notification_settings`** — Admin-managed global toggles (Push, Email, SMS, Caregiver Escalation, refill lead days, quiet hours).
15. **`audit_logs`** — Security & governance trail for registrations, logins, OAuth2 sign-ins, assignments, status changes, and settings updates.
16. **`care_plans`** — Clinician-reviewed post-consultation care plans (`DRAFT` → `APPROVED_SHARED`), medication schedules, follow-up dates, lifestyle tips, and edit/time-saved telemetry.
17. **`emergency_sos_alerts`** — One-touch SOS dispatch records with optional GPS location, emergency contact details, and caregiver escalation counts.

---

## Quick Start

### Option A: Local Development (Python + Vite)

**Prerequisites:** Python 3.10+, Node.js 18+

```powershell
# 1. Start Backend (from project root)
.\backend\venv\Scripts\activate
pip install -r backend\requirements.txt
uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

```powershell
# 2. Start Frontend (in a second terminal)
cd frontend
npm install
npm run dev
```

Or launch both together on Windows:
```powershell
.\start.ps1
```

- **Web App:** `http://127.0.0.1:5173`
- **Swagger API Docs:** `http://127.0.0.1:8000/docs`
- **ReDoc:** `http://127.0.0.1:8000/redoc`

### Option B: Docker Compose (PostgreSQL 16 + FastAPI + Nginx)

```bash
docker compose up --build
```

- **Frontend (Nginx):** `http://localhost:5173`
- **Backend API:** `http://localhost:8000`
- **PostgreSQL:** `localhost:5432` (`pillsync` / `pillsync`)

---

## Optional Environment Configuration (`.env`)

All core workflows run out of the box with zero external keys. Configure optional integrations in `.env`:

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | Defaults to `sqlite:///./pillsync.db`; set `postgresql+psycopg2://...` for PostgreSQL |
| `SECRET_KEY` | JWT signing key (change in production) |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | Enables Google Identity Services OAuth2 Sign-In |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | Optional Vision AI backend fallback for cursive handwritten prescriptions |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` | Enables live SMTP email reminder dispatch |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Enables live Twilio SMS reminder dispatch |
| `FCM_SERVER_KEY` | Enables live Firebase Cloud Messaging push delivery |
| `SCHEDULER_ENABLED`, `SCHEDULER_INTERVAL_SECONDS` | Background sweep interval (`true` / `60` by default) for due, expiry, and refill alerts |

---

## Demo Accounts

| Role | Email | Password | Portal Highlights |
| :--- | :--- | :--- | :--- |
| **Patient** | `anu@gmail.com` | `Password123!` | Live Intake Tracker, Household Family Profiles, My Medicines, Schedules & Calendar Sync, AI OCR, Refill Forecast, Adherence Analytics |
| **Caregiver** | `bob_caregiver@example.com` | `CaregiverPassword123!` | Supervised Patients Grid, Today's Intake Inspection, Refill & Adherence Oversight |
| **Admin** | `admin_system@example.com` | `AdminPassword123!` | User Directory & Suspend/Activate Controls, Caregiver-Patient Assignment, Global Notification Settings, Audit Logs, Platform Analytics |

---

## Automated Verification

Run the complete backend and frontend test suites and verify the production bundle:

```powershell
# Backend test suite (46 tests)
.\backend\venv\Scripts\pytest -v backend\tests

# Frontend unit & component tests (9 tests)
npm --prefix frontend test

# Production bundle build
npm --prefix frontend run build
```

**Verified Test Coverage (`55` automated tests):**
- `backend/tests/test_health.py` (`2/2`): API root & health endpoints
- `backend/tests/test_milestone1.py` (`8/8`): Auth, duplicate registration, RBAC `403` guards, patient profile & condition CRUD, caregiver supervision
- `backend/tests/test_medicines.py` (`6/6`): Medicine CRUD, filters, refill, timeline dose actions, delete, iCal & Google Calendar export
- `backend/tests/test_milestone2.py` (`10/10`): Medicine fields, search/filter, discontinue, scheduling CRUD, taken/missed/snooze actions, push notifications, history intervals, unauthorized access protection
- `backend/tests/test_milestone3_4.py` (`7/7`): Clinical NLP OCR parse, file upload & scan history, schedule import, noisy handwriting candidates, burn-rate refill forecast & alerts, adherence analytics, platform RBAC
- `backend/tests/test_milestone5_careplans.py` (`4/4`): Drug-Drug & Food-Drug safety engine, Emergency SOS caregiver escalation, clinician-approved AI Care Plan draft/approval/sync workflow, and Physician PDF generation
- `backend/tests/test_admin_family_docker.py` (`4/4`): Docker Postgres config verification, admin notification settings persistence, user suspension/activation & audit logs, household multi-family profile isolation
- `backend/tests/test_notifications_scheduler.py` (`2/2`): Multi-channel status, prescription expiry, low-stock refill sweep, and same-day deduplication
- `backend/tests/test_oauth2.py` (`3/3`): OAuth2 config, Google ID-token verification & user provisioning/reuse, invalid token rejection
- `frontend/src/test/` (`9/9` across 4 Vitest suites): Family switcher & household CRUD, Admin settings & audit log panel, Notification Hub scheduler & calendar URLs, Prescription OCR key safety & warning banners, Google OAuth2 modal, and Milestone 5 Care Plans / Safety / SOS UI

---

## Repository & Branch Structure

- **Active Development Branch:** `aishwarya-appannagol-pillsync`
- **Personal Repository (`personal`):** `Aishwarya095/PillSync-Medication-Reminder`
- **Springboard Mentor Repository (`origin`):** `springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform`
