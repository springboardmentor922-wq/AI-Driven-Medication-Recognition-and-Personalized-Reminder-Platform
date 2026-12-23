# PillSync

PillSync is a medication-recognition and personalized-reminder platform. This
repository contains authenticated patient, caregiver, and administrator
workflows; medication inventory, schedules, reminders, OCR drafts, adherence and
refill estimates; notifications; a PostgreSQL schema managed by Alembic; and a
React dashboard.

## Technology

- **Backend:** Python 3.11+, FastAPI, Pydantic, SQLAlchemy 2, Alembic
- **Database:** PostgreSQL (local development target: `pillsync_db`)
- **Authentication:** Argon2 password hashing, signed/revocable JWT bearer tokens, role checks
- **Frontend:** React, Vite, React Router, Tailwind CSS, Axios
- **OCR:** Tesseract (local binary; optional SMTP email delivery)
- **Tests:** Pytest, FastAPI TestClient, SQLite test database, Vitest and Testing Library
- **Deployment:** Docker Compose and GitHub Actions CI

## Architecture

```text
backend/
  app/
    core/          Configuration, security, and authorization dependencies
    database/      SQLAlchemy engine, declarative base, request sessions
    models/        Users, profiles, medicines, schedules, logs, reminders, notifications
    routes/        Authentication, profiles, medication, and admin endpoints
    schemas/       Pydantic request and response models
    services/      Adherence/refill logic, OCR, admin bootstrap, scheduler
  migrations/      Alembic environment and additive schema revisions
  tests/           Isolated API and authentication tests
frontend/
  src/
    auth/          Authentication context backed by the real API
    components/    Protected route
    pages/         Authentication, dashboards, medicines, OCR, reminders, history, analytics, profile
docker-compose.yml
.github/workflows/ci.yml
```

## PostgreSQL

Install PostgreSQL 16+ and ensure its service is running on `localhost:5432`.
Create the `pillsync_db` database using your normal PostgreSQL administrator
workflow (run `CREATE DATABASE pillsync_db;` only if it does not already exist).
Do not drop or reset an existing database. The migrations are additive and
preserve existing `users` records and password hashes while adding roles,
profiles, assignments, token revocation, and medication tables. Revision
`0005_user_token_version` adds an integer token version with a default of zero;
the admin provisioning CLI increments it when resetting or promoting an
existing account so previously issued JWTs stop authorizing requests.

## Backend setup

From the repository root, create and activate a virtual environment:

```powershell
cd backend
py -3.13 -m venv venv
.\venv\Scripts\Activate.ps1
python --version
python -m pip --version
python -m pip install -r requirements.txt
```

Copy the example environment file and set the local PostgreSQL username/password
and a private JWT key:

```powershell
Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Set that output as `JWT_SECRET_KEY` in `backend/.env`. Never commit `.env` or
share the key. `DATABASE_URL` can be used instead of the individual `DB_*`
settings. `CORS_ORIGINS` is a comma-separated list of allowed frontend origins.
`TIME_ZONE` controls reminder scheduling, and `LOW_STOCK_DAYS` sets the low-stock
alert horizon (default: 7 days). For local OCR, install the Tesseract binary and
set `TESSERACT_CMD` if it is not on `PATH`. On Windows, install a Tesseract
OCR build (for example, the Windows installer linked from
[UB Mannheim's Tesseract wiki](https://github.com/UB-Mannheim/tesseract/wiki)),
then verify it from PowerShell:

```powershell
tesseract --version
```

If it is not on `PATH`, set `TESSERACT_CMD` in `backend/.env`, for example:
`C:\Program Files\Tesseract-OCR\tesseract.exe`. Docker installs Tesseract in
the backend image. SMTP variables are optional; in-app notifications work
without an email provider.

Run additive migrations from the backend directory:

```powershell
alembic upgrade head
alembic current
```

Start the API:

```powershell
uvicorn app.main:app --reload
```

In another backend terminal, start the reminder/email worker:

```powershell
python -m app.services.scheduler
```

Create or promote an administrator through the local interactive CLI (the
password is prompted and is not placed in shell history):

```powershell
python -m app.services.admin_provision --email admin@example.com --full-name "PillSync Admin"
```

The root endpoint is `http://localhost:8000/`, health check is
`http://localhost:8000/health`, and interactive OpenAPI/Swagger documentation
is at `http://localhost:8000/docs`. In Swagger, use **Authorize** and enter the
JWT returned by `/auth/login`; the HTTP Bearer scheme adds the `Bearer` prefix.

## Frontend setup

In another terminal:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

The Vite application runs at `http://localhost:5173`. Set `VITE_API_URL` in the
frontend `.env` if the API is hosted elsewhere. The UI uses the authenticated
API for patient, caregiver, and admin dashboards and medication workflows.

## Docker Compose

Copy `.env.docker.example` to a root `.env`, replace the database password and
JWT key with private values, then start the stack:

```powershell
Copy-Item .env.docker.example .env
docker compose up --build
```

On Windows, install and start [Docker Desktop](https://www.docker.com/products/docker-desktop/)
with its WSL 2 backend enabled. Verify the CLI and Compose plugin in PowerShell:

```powershell
docker version
docker compose version
docker compose config
docker compose up --build -d
docker compose ps
curl.exe http://localhost:8000/health
curl.exe -I http://localhost:5173/
```

The API is at `http://localhost:8000`, the web UI at `http://localhost:5173`,
and PostgreSQL data is kept in the named `postgres_data` volume. Compose binds
the API and frontend to `127.0.0.1` by default, preserving local development
while preventing direct exposure on other host interfaces. The scheduler is a
separate service. Do not remove the volume if you need to preserve data.

For network deployment, keep the application ports private and configure a
reverse proxy on the same host to terminate TLS with certificates from your
certificate authority (for example, Let's Encrypt). Proxy HTTPS app traffic to
`http://127.0.0.1:5173` and API traffic to `http://127.0.0.1:8000`; publish
only the proxy's HTTPS port. Set `VITE_API_URL` to the public HTTPS API origin
and `CORS_ORIGINS` to the public HTTPS frontend origin before building the web
image. Do not expose the HTTP ports directly to the internet or set either
bind address to `0.0.0.0` unless a firewall and TLS-terminating proxy protect
them.

Use `docker compose run --rm api python -m app.services.admin_provision ...`
to provision the initial admin account.

## API endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/auth/register` | Register a patient or caregiver |
| `POST` | `/auth/login` | Verify credentials and issue a JWT |
| `POST` | `/auth/logout` | Revoke the current access token |
| `GET` | `/auth/me` | Return the authenticated user's account |
| `PATCH` | `/auth/me` | Update the authenticated user's name and/or email |
| `GET` | `/profiles/me` | View the authenticated user's profile |
| `PUT` | `/profiles/me/patient` | Create or update the current patient's profile |
| `PUT` | `/profiles/me/caregiver` | Create or update the current caregiver's profile |
| `GET` | `/profiles/patients/{patient_id}` | View own or actively assigned patient details |
| `POST` | `/profiles/assignments` | Caregiver requests a patient association |
| `GET` | `/profiles/assignments` | List the caller's assignments |
| `PATCH` | `/profiles/assignments/{assignment_id}` | Patient accepts or rejects a pending request |
| `GET` | `/admin/users` | Admin-only user list, optionally filtered by role |
| `GET` | `/admin/summary` | Admin-only system account totals |
| `PATCH` | `/admin/users/{user_id}/status` | Admin-only account activation/deactivation; status changes invalidate existing tokens |
| `GET` | `/admin/assignments` | Admin-only caregiver assignment directory |
| `PATCH` | `/admin/assignments/{assignment_id}` | Admin-only rejection or revocation; administrators cannot grant patient consent |
| `POST`, `GET` | `/medicines` | Create/list medicines |
| `GET`, `PATCH`, `DELETE` | `/medicines/{medicine_id}` | Read, update, or remove medicine |
| `GET` | `/medicines/{medicine_id}/history` | Read retained medicine change history |
| `POST` | `/medicines/recognize` | Extract editable OCR draft from an uploaded image |
| `POST`, `GET` | `/schedules` | Create/list medication schedules |
| `PATCH`, `DELETE` | `/schedules/{schedule_id}` | Edit or deactivate schedule |
| `GET` | `/reminders/today` | Generate/list today's reminders and due notifications |
| `GET` | `/reminders` | List reminder history |
| `POST` | `/reminders/{reminder_id}/taken` | Record taken dose and update stock |
| `POST` | `/reminders/{reminder_id}/missed` | Record missed dose |
| `POST` | `/reminders/{reminder_id}/snooze` | Snooze a pending reminder |
| `GET` | `/medication-logs` | Read taken/missed dose history |
| `GET` | `/analytics/adherence` | Daily, weekly, or monthly adherence summary |
| `GET` | `/refills` | Estimated depletion dates and low-stock alerts |
| `GET` | `/dashboard` | Role-scoped dashboard totals and predictions |
| `GET` | `/notifications` | List current user's in-app/email notifications |
| `POST` | `/notifications/{notification_id}/read` | Mark own notification as read |
| `GET` | `/` | API welcome endpoint |
| `GET` | `/health` | Liveness endpoint |

Public registration accepts only the `patient` and `caregiver` roles. Admin is
not publicly assignable. Caregiver access to patient profile and medication
data requires an active assignment and an active patient account; only the
patient can approve a pending assignment. Administrators can reject requests
or revoke active assignments but cannot grant consent.

## Database tables

The Alembic revisions manage `users`, `roles`, `patient_profiles`,
`caregiver_profiles`, `caregiver_assignments`, `revoked_tokens`, `medicines`,
`medication_schedules`, `reminders`, `medication_logs`, `medication_history`,
and `notifications`. If `users` already exists,
its rows and password hashes are preserved; the migration attaches role records
to existing role names, lowercases legacy role names, and adds the missing
timestamps and token version. Profile rows are
one-to-one with users, and assignment rows have unique caregiver/patient pairs,
foreign keys, status validation, timestamps, and lookup indexes. Medication
history stores before/after snapshots; deleting a medicine preserves history
and dose logs. OCR output is saved only as an unverified draft unless the user
confirms the corrected details.

Refill depletion is a rule-based estimate derived from active weekly schedules
and recent taken/missed logs; it is not a trained AI/ML prediction and is not
medical advice. Low-stock notifications are produced when the dashboard or
refill estimate endpoint evaluates stock.

## Tests

Run from `backend/` after installing the requirements:

```powershell
pytest
```

Backend tests use an isolated in-memory SQLite database and do not alter the
configured PostgreSQL user records. They cover authentication, role boundaries,
profiles/consent, medication CRUD/history, reminders, dose actions, adherence,
refill estimates, OCR review, and admin provisioning. Frontend tests:

```powershell
cd frontend
npm test
npm run build
```

GitHub Actions runs backend tests and PostgreSQL migrations, frontend tests and
builds, and Docker image builds. SMTP is optional; push notifications have a
stored channel boundary but need a push provider/service-worker configuration
before delivery can be enabled.
