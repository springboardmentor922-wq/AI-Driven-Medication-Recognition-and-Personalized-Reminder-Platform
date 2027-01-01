# PillSync — Intelligent Medication Reminder & Tracking Platform

A full-stack **educational MVP** rebuilt from scratch based on the PillSync overview and Milestone 1 and 2 requirement documents. Built with FastAPI, React, SQLite/PostgreSQL, JWT, Tesseract OCR, a background scheduler, and optional external notification integrations.

## Quick start (Windows, VS Code)

Extract the ZIP. Open the **PillSync** folder in VS Code. Install Python 3.11 or 3.12 and Node.js 22 before proceeding. Use two terminal windows.

### Terminal 1: backend
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```
If PowerShell blocks activation, use `.\.venv\Scripts\python.exe` directly, or use Command Prompt and `.venv\Scripts\activate.bat`.

Edit `backend/.env` if you need an administrator. Uncomment ADMIN_EMAIL and ADMIN_PASSWORD; set your own strong unique password, at least 12 characters. Never commit the .env. SQLite starts automatically without installing PostgreSQL. For a deployment set JWT_SECRET to a random value of at least 32 characters (e.g. `python -c "import secrets; print(secrets.token_urlsafe(48))"`).

```powershell
python -m uvicorn app.main:app --reload --port 8000
```
Swagger: http://localhost:8000/docs. The scheduler runs every 30 seconds.

### Terminal 2: frontend
From the root PillSync folder:
```powershell
cd frontend
npm ci
npm run dev
```
Open http://localhost:5173. Register a patient or caregiver. The admin account is created only using the backend environment variables; public registration cannot create an admin.

### Demonstration
1. Register one patient and one caregiver.
2. Login as admin and assign caregiver to consenting patient.
3. Login as patient, add a **fictional demo medicine** with quantity and dates.
4. Create a schedule for a minute or two in the future, using your profile timezone (default Asia/Kolkata); do not use invented dosage instructions for a real medication.
5. Wait for the due time and up to 30 seconds for the scheduler (frontend refreshes approximately every 30 seconds). Select Taken, Missed, or Snooze.
6. Observe stock decrement on Taken, adherence analytics, history and export CSV.
7. Scan a sample printed label or prescription. Review the OCR text before saving.
8. Sign in as caregiver to see assigned patient records and caregiver alerts.
9. Test a different patient login to confirm records are isolated.

## PostgreSQL setup

Install PostgreSQL or use Docker. Create a database and a restricted application login using pgAdmin or psql:
```sql
CREATE USER pillsync WITH PASSWORD 'your_unique_password';
CREATE DATABASE pillsync OWNER pillsync;
```
In backend/.env set DATABASE_URL=postgresql://pillsync:your_unique_password@localhost:5432/pillsync. URL-encode special characters in the password. Initial tables are created at startup. This is a new database, not a data migration from your earlier project. The app uses parameterized SQL and PostgreSQL/SQLite drivers.

## Docker
Copy the root .env.example to .env, replace values (use a URL-safe database password) and run:
```bash
docker compose up --build
```
Frontend: http://localhost:8080. API docs: http://localhost:8000/docs. PostgreSQL volume persists after container restart. Docker installs Tesseract and Poppler automatically. The setup is deployment-ready for local demonstration; HTTPS and production hardening are separate tasks.

## OCR setup
Install Tesseract OCR system executable. On Windows, put it on PATH or set TESSERACT_CMD in backend/.env to its executable path. Validate with `tesseract --version`. Install Poppler and add pdftoppm to PATH for PDF scanning (first 3 pages only). Images are limited to 10 MB and 20 million pixels. OCR uses local text extraction: no external LLM API required. The UI requires review and saves editable transcriptions, not source images. It does not recognize unlabelled pills, verify identity, prescribe doses or automatically apply extracted text to a schedule.

## Notifications
In-app notifications work without credentials. External push/email/SMS deliver generic notification text without medication names.
- Firebase: create your own Firebase project and Web app, enable Cloud Messaging, create a Web Push VAPID key and a backend service-account credential. Store credential outside the repository. Set GOOGLE_APPLICATION_CREDENTIALS in backend/.env. Copy frontend/.env.example to .env and set the public VITE_FIREBASE_* values. Restart both processes and use Settings → Register this browser. Push requires HTTPS or localhost and browser permission. The service worker loads Firebase's public SDK from its CDN. Keep service-account keys server-side.
- Email: configure SMTP_HOST/PORT/FROM/USER/PASSWORD in backend/.env, then opt in from Settings.
- SMS: configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM, then add an appropriate phone number and opt in. Delivery may incur provider charges.
- External delivery is optional and has not been verified with live credentials. Retries may duplicate delivery if an external provider accepted a message before a later channel failed. In-app event IDs are unique. Keep one scheduler process. Unconfigured channels are skipped; no historical backfill is sent when enabled later.

## Architecture & source files
- backend/app/main.py — FastAPI routes and scheduler lifespan
- backend/app/db.py — database schema and parameterized transaction adapter
- backend/app/security.py — password hashing, signed JWT, role checks
- backend/app/schemas.py — validation
- backend/app/engine.py — schedule occurrence generation, reminder alerts, adherence-based reporting and stock estimates
- backend/app/ocr.py — Tesseract extraction
- backend/app/delivery.py — optional Firebase/SMTP/Twilio delivery
- frontend/src/ — responsive React views, forms, API client and push client
- backend/tests/ — integration and OCR tests
- docs/ — data design, requirements mapping, test evidence and limitations

## Test commands
```bash
cd backend
python -m pytest -q
cd ../frontend
npm ci
npm run build
```

## Important limitations
This is a semester-project MVP, not a clinically validated healthcare product. It is not intended for emergencies, prescribing, diagnosis, or dependable critical-dose alerting. Confirm medication instructions independently. A missed dose status is based on a configurable grace period, not clinical advice. In-app reminders require the server running. The scheduler recovers up to 30 days of eligible occurrences, generates today’s occurrences and uses local patient timezone. Refill predictions use schedule arithmetic and manual/confirmed stock changes (not a trained AI model); actual supply needs may differ, especially for changing schedules. OAuth2 password-flow bearer token support is included, not third-party Google login. Figma deliverables and actual cloud deployment are not included. Before real patient data: obtain consent, implement verified contacts, audit logging, migrations, encrypted storage/backups, rate limiting, session revocation, trusted clinical validation and operational monitoring. External provider settings, actual PostgreSQL execution and production deployment require separate environment testing.
