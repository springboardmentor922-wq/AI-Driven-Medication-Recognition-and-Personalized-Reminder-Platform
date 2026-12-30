# PillSync

PillSync is a medication recognition and personalized reminder platform. This
repository is organized as a React + Vite frontend and a Python FastAPI backend.
PostgreSQL, JWT authentication, bcrypt password hashing, and Patient, Caregiver,
and Admin roles are part of the backend. It includes medication schedules,
reminders, refill prediction, browser OCR, analytics, Google Calendar sync, and
optional Firebase push notifications.

## Project structure

```text
PillSync/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes/
│   │   ├── core/
│   │   ├── db/
│   │   │   └── check_connection.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── create_admin.py
│   │   └── main.py
│   ├── migrations/
│   │   └── versions/
│   ├── alembic.ini
│   ├── tests/
│   ├── .env.example
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── data/
│   │   ├── layouts/
│   │   └── pages/
│   ├── package.json
│   └── vite.config.js
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js and npm
- Python 3.10 or newer
- PostgreSQL

## Cloud deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the production architecture, Render
Blueprint, environment variables, database TLS, integration setup, and
post-deployment verification steps. No production credentials are stored in
this repository.

## Set up the frontend

From the project root, install the JavaScript packages and start Vite:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). The
`npm install` command reads `frontend/package.json` and downloads React, Vite,
Axios for API requests, React Router for page navigation, Lucide icons, and the
starter project's development dependencies. For a production build, run
`npm run build`; use `npm run lint` to check the frontend code.

The frontend includes `/login` and `/register`, plus Patient (`/patient`,
`/patient/profile`), Caregiver (`/caregiver`, `/caregiver/profile`), and Admin
(`/admin`) pages. Login and registration call the FastAPI authentication APIs;
patient profile and health-condition details, assigned caregiver patient
information, and Admin user/assignment management use protected API data.
Patient and caregiver profile forms load and save their identity/contact
information through FastAPI. Patient health conditions and caregiver-assigned
patient summaries are read from authorized records. Medication schedules and
unrelated dashboard metrics remain sample preview data. Copy
`frontend/.env.example` to `frontend/.env` if the API is not available at the
default URL. The Vite dev server must be allowed by the backend's
`PILLSYNC_CORS_ORIGINS` setting.

After registration, sign in with that account. The frontend fetches the
authenticated account using `/api/v1/auth/me`, routes the user to the dashboard
for their actual backend role, and blocks dashboard routes unless a valid
session exists. Public registration offers Patient and Caregiver only; create
Admins through the backend's local `py -m app.create_admin` command.

The access token is kept in session storage by default. Selecting “Keep me
signed in” stores it in local storage instead. Signing out clears both browser
storage entries and revokes that access token on the server. Use HTTPS in
production and keep access tokens private.

## Set up the backend

In a second terminal, from the project root, create and activate a virtual
environment and install Python packages:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
Copy-Item .env.example .env
py -m pip install -r requirements-dev.txt
```

### Create the database in pgAdmin

1. Start PostgreSQL and open pgAdmin. Connect to your local server (commonly
   `localhost`, port `5432`) using your PostgreSQL administrator account.
2. In **Login/Group Roles**, create a login role for the application. Set a
   strong password in pgAdmin's password field, enable **Can login?**, and
   grant only the privileges the application needs. Keep this password out of
   source control and do not use the PostgreSQL superuser for the application.
3. In **Databases**, create a database named `pillsync` and set the new
   application login role as its owner.
4. Open `backend/.env` and set the connection fields to match the server and
   login role you created:

   ```dotenv
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=pillsync
   DB_USER=your_application_login
   DB_PASSWORD=
   ```

   Put the role's password after `DB_PASSWORD=` in this local,
   git-ignored file. The repository's `.env.example` intentionally contains no
   database password. The connection is built from these fields by SQLAlchemy
   and Psycopg, so special characters in the password are escaped correctly.
   Set a separate random `PILLSYNC_JWT_SECRET_KEY` as well.

5. If you created the tables manually, do **not** run migrations or the
   `init_db` command. Verify connectivity with:

   ```powershell
   py -m app.db.check_connection
   ```

   `check_connection` issues `SELECT 1` and reports a nonzero exit if the
   connection fails. On startup, the application calls
   `Base.metadata.create_all(bind=engine)`. It creates mapped tables that are
   missing, but does not alter or drop existing tables. It may create every
   missing table in the model metadata, not only `medicines`.
   `py -m app.db.init_db` and `py -m alembic upgrade head` separately apply
   repository-managed migrations; do not run them against a manually managed
   database unless you intend to apply those migrations.

6. Start the API:

   ```powershell
   py -m uvicorn app.main:app --reload
   ```

If pgAdmin cannot connect, check that the PostgreSQL service is running, the
host and port match the server, the database and login role exist, the role owns
`pillsync` (or has the required privileges), and the credentials in `.env`
match. Do not paste credentials into source files, commits, or support logs.

For a database whose schema is managed by this repository, later schema
changes can use a new revision:

```powershell
py -m alembic revision --autogenerate -m "describe the schema change"
py -m alembic upgrade head
```

This is not part of connecting to an existing manually managed schema. Review
every migration before applying it, especially changes that alter or drop
columns or data. Check the current revision with `py -m alembic current` and
available revisions with `py -m alembic history`.

### Connect to an existing manually created schema

The backend uses FastAPI, SQLAlchemy 2, Psycopg 3, and Pydantic Settings.
`backend/.env.example` is the template; copy it to `backend/.env` and set the
`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` values. Keep
`.env` private and git-ignored. The application still accepts the legacy
`PILLSYNC_DB_*` environment names, but prefer `DB_*` for new configurations.
`app/core/config.py` reads these values, and `app/db/session.py` creates the
pooled PostgreSQL engine with connection pre-ping and a connect timeout.

The SQLAlchemy models map the existing lowercase `roles`, `users`,
`patient_profiles`, `caregiver_profiles`, `caregiver_assignments`, and
`health_conditions` tables. PostgreSQL unquoted identifiers are lowercase.
User, role, assignment, and condition keys are integers; users point to
`roles.role_id`; profile contact values map to `contact_number`; and the
condition fields map to `condition_name` and `description`. The assignment
foreign keys target the corresponding patient/caregiver profile keys.

The manually created schema has no account-active flag, assignment-revocation
flag, address or emergency-contact profile fields, or condition diagnosis
date/status fields. Startup table creation does not add missing columns to
existing tables, so APIs requiring those fields still return
`501 Not Implemented`. `GET /health/db` only runs `SELECT 1`.

No separate schema-creation command is needed for mapped tables. Run the
read-only connection check from `backend`:

```powershell
py -m app.db.check_connection
```

The API also exposes `GET /health/db`, which executes `SELECT 1` and returns
HTTP 503 if PostgreSQL is unavailable. `GET /health` is a liveness check only.
Once the schema is confirmed compatible, authenticated sample read/write
endpoints already exist: `POST /api/v1/auth/register` inserts a user and its
role-specific profile, `POST /api/v1/auth/login` issues a token, and
`GET /api/v1/users/me` reads the authenticated user. The profile endpoints
provide additional read/write examples. Registration expects the existing
`roles` table to contain `Patient` and `Caregiver` rows (case-insensitive
matching). These API operations are application writes, not schema changes.

For example, after starting FastAPI, register a test account and verify the
database-backed read:

```powershell
$body = @{
    email = "test.patient@example.com"
    full_name = "Test Patient"
    password = "replace-with-a-private-test-password"
    role = "patient"
} | ConvertTo-Json
$registered = Invoke-RestMethod -Method Post `
    -Uri http://127.0.0.1:8000/api/v1/auth/register `
    -ContentType "application/json" -Body $body
$login = Invoke-RestMethod -Method Post `
    -Uri http://127.0.0.1:8000/api/v1/auth/login `
    -ContentType "application/x-www-form-urlencoded" `
    -Body @{ username = "test.patient@example.com"; password = "replace-with-a-private-test-password" }
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/v1/users/me `
    -Headers @{ Authorization = "Bearer $($login.access_token)" }
```

Run this write check against a nonproduction database because registration
creates persistent test rows. Clean up the test account according to your
database retention process; do not use production patient data for a
connectivity check.

The existing manually managed schema contains:

| Table | Important fields and constraints |
| --- | --- |
| `roles` | `role_id` integer primary key; unique `role_name` (`VARCHAR(30)`); existing values are Patient, Caregiver, Admin. |
| `users` | `user_id` integer primary key; `full_name` (`VARCHAR(100)`), unique `email` (`VARCHAR(150)`), `password_hash` (`TEXT`), nullable `role_id`, nullable `created_at`. |
| `patient_profiles` | `patient_id` integer primary/foreign key; optional `date_of_birth` and `contact_number` (`VARCHAR(20)`). |
| `caregiver_profiles` | `caregiver_id` integer primary/foreign key; optional `contact_number` (`VARCHAR(20)`). |
| `caregiver_assignments` | `assignment_id` integer primary key; nullable patient/caregiver profile foreign keys; nullable `assigned_at`. |
| `health_conditions` | `condition_id` integer primary key; nullable patient profile foreign key; required `condition_name` (`VARCHAR(150)`); optional `description` (`TEXT`). |

The manually created baseline does not include `revoked_tokens`,
`medications`, `medication_reminders`, or `medicines`. Startup
`Base.metadata.create_all` creates any of these mapped tables that are missing,
without altering or dropping existing tables. The legacy medication/reminder
routes remain disabled; the `/api/v1/patients/me/medicines` endpoints use the
new `medicines` table.

Alembic files in `backend/migrations/` describe a different, repository-managed
schema. Do not run `py -m app.db.init_db` or `py -m alembic upgrade head` on the
manually managed database; those commands apply schema changes.

The backend runs at `http://127.0.0.1:8001` in the local setup. Check
`http://127.0.0.1:8001/health` for the health response or visit
`http://127.0.0.1:8001/docs` to explore the interactive API documentation.
During development, Vite proxies `/api` requests to the backend so the browser
does not need to connect directly to the backend port. Set
`VITE_API_PROXY_TARGET` in `frontend/.env` if the backend uses another port.

Patient and Caregiver accounts can be created through
`POST /api/v1/auth/register`; the default role is Patient. Admin accounts cannot
be created through public signup. After initializing the database, create one
through the trusted local command `py -m app.create_admin`, which prompts for
the admin details and does not echo the password. Sign in at
`POST /api/v1/auth/login` with form fields `username` (the email) and `password`;
send its bearer token to `GET /api/v1/auth/me`.

### Backend API

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/auth/register` | Public; Patient/Caregiver only | Create a user and the matching role profile |
| `POST /api/v1/auth/login` | Public | Verify email/password and issue a signed, expiring JWT |
| `GET /api/v1/auth/me` | Authenticated | Read the current account |
| `POST /api/v1/auth/logout` | Authenticated | Revoke the current access token |
| `GET`, `PATCH /api/v1/users/me` | Authenticated | Read or update your name/email |
| `GET /api/v1/users` | Admin | List users (`offset` and `limit`, maximum 100) |
| `PATCH /api/v1/users/{user_id}` | Admin | Update account name/email; active-status updates return 501 |
| `GET`, `POST`, `PATCH /api/v1/patients/me/profile` | Patient | Read, create a missing profile, or update your name, email, date of birth, and contact number |
| `GET /api/v1/patients/{patient_id}/profile` | Patient, assigned caregiver, Admin | Read an authorized patient profile |
| `GET`, `POST`, `PATCH /api/v1/caregivers/me/profile` | Caregiver | Read, create a missing profile, or update your name, email, and contact number |
| `GET /api/v1/caregivers/{caregiver_id}/profile` | Caregiver, assigned patient, Admin | Read an authorized caregiver profile |
| `GET /api/v1/caregiver-assignments/me` | Authenticated | List assignments for your account |
| `POST /api/v1/caregiver-assignments` | Admin | Assign a caregiver to a patient |
| `DELETE /api/v1/caregiver-assignments/{assignment_id}` | Admin | Returns 501; the schema has no revocation field |
| `GET /api/v1/patients/{patient_id}/health-conditions` | Patient, assigned caregiver, Admin | Read a patient's conditions |
| `POST /api/v1/patients/{patient_id}/health-conditions` | Patient (own record only) | Add a health condition |
| `PATCH`, `DELETE /api/v1/patients/{patient_id}/health-conditions/{condition_id}` | Patient (own record only) | Update name/description or remove a health condition |
| `GET`, `POST /api/v1/patients/me/medicines` | Patient | List or add medicines for the authenticated patient |
| `GET`, `POST /api/v1/patients/me/medicine-scans` | Patient | List confirmed scan history or save patient-confirmed medicine details |
| `GET /api/v1/caregivers/me/dashboard` | Caregiver | Read assignment-scoped patient medicines, schedules, dose status, refill estimates, and confirmed scan details |
| Legacy medication and reminder routes | Authenticated | Return 501; these routes are not wired to the `Medicine` model |

The Medicine Scanner uses browser-side Tesseract.js for camera captures and
JPEG, PNG, or WebP uploads (up to 10 MB). Images are processed in the browser
and are not sent to the backend. Only fields reviewed and submitted by the
authenticated patient are stored in the `medicines` and `medicine_scans`
tables; possible duplicates require an explicit patient choice.

### Backend file guide

- `app/main.py` creates the FastAPI application, installs configured CORS
  middleware, creates missing model tables at startup without altering
  existing tables, mounts the versioned API, and exposes `/health`.
- `app/core/config.py` reads `PILLSYNC_` settings from the environment or
  `.env`; it rejects weak JWT secrets in production.
- `app/core/security.py` hashes and verifies passwords with bcrypt and creates
  HS256 access tokens with expiration.
- `app/db/base.py`, `app/db/session.py`, `app/db/init_db.py`, and
  `app/db/check_connection.py` define the SQLAlchemy model base,
  environment-configured PostgreSQL engine/session dependency, repository
  migration command, and standalone connection check.
- `migrations/` and `alembic.ini` describe a separate repository-managed
  schema. Do not apply those migrations to the manually managed database.
- `app/models/` defines persisted User/Role, PatientProfile, CaregiverProfile,
  CaregiverAssignment, HealthCondition, and Medicine mappings.
- `app/schemas/` defines and validates the input/output shapes for
  authentication, users, profiles, assignments, health conditions, and
  medicines.
- `app/api/deps.py` verifies bearer JWTs, loads the current user and role, and
  provides reusable role authorization dependencies. Token revocation and
  account activation are unavailable in the manual schema.
- `app/api/router.py` mounts the versioned API. `app/api/routes/` contains
  separate endpoints for auth, user accounts, patient profiles, caregiver
  profiles, caregiver assignments, health conditions, and patient medicines.
- `app/services/access.py` centralizes patient/caregiver relationship checks so
  protected profile and condition reads are scoped to existing assignments.
- `app/create_admin.py` is a local, password-prompted command for bootstrapping
  an administrator; public registration cannot grant the Admin role.
- `tests/conftest.py` provides an isolated in-memory test database.
  `test_auth_api.py` and `test_profiles_and_access.py` cover authentication,
  validation, profile persistence, assignments, and role-based access.

Health-condition writes are limited to the patient who owns the record.
Caregivers can read patient profiles and conditions only when an assignment
exists. An Admin can create assignments and update account identity fields.
The existing schema has no account-active or assignment-revocation columns;
those actions return `501`. The backend verifies each JWT, loads the current
role from PostgreSQL, and checks requested records against ownership or
assignment rows. Frontend route checks improve navigation but are not the
authorization boundary. Admin health-condition access is read-only.

Run backend tests from the `backend` folder with `py -m pytest`.

### Run the complete application

1. Start PostgreSQL and make sure `backend/.env` contains the local database
   credentials and a private JWT secret.
2. In terminal 1, verify the existing schema connection and launch FastAPI
   without applying migrations:

   ```powershell
   cd backend
   .\.venv\Scripts\Activate.ps1
   python -m app.db.check_connection
   python -m uvicorn app.main:app --reload
   ```

3. In terminal 2, start Vite:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   If needed, copy `frontend/.env.example` to `frontend/.env` and set
   `VITE_API_PROXY_TARGET=http://127.0.0.1:8001`. Open the Vite URL (normally
   `http://localhost:5173`). FastAPI's configured CORS origins must include
   that exact frontend origin.

4. Register a Patient or Caregiver, sign in, and test the role dashboard and
   supported profile/health-condition edits. Create an Admin in terminal 1
   with `python -m app.create_admin`, then sign in to manage user identity and
   create caregiver assignments. Logout clears the browser token, but the
   backend cannot revoke it in this schema. Medication schedules and reminder
   delivery remain preview data.

The backend dependencies include FastAPI/Uvicorn for serving the API,
SQLAlchemy/Alembic/Psycopg for PostgreSQL models and migrations, Pydantic Settings for environment
configuration, PyJWT for signed access tokens, bcrypt for password hashing,
Email Validator for validating email addresses, and python-multipart for the
OAuth2 login form. Development dependencies add pytest and HTTPX2 for endpoint
tests.

## Planned implementation stages

1. Project scaffold and dependency installation (complete).
2. PostgreSQL configuration, database models, and Patient/Caregiver/Admin
   authentication, profiles, assignments, and health-condition APIs (complete).
3. Medication records and personalized reminders (implemented for the
   repository-managed schema; unavailable in the current manual schema).
4. Browser-based medicine scanning, OCR, confirmation, and caregiver-visible
   scan history (implemented); deployment hardening remains.
5. React/Vite frontend with role-based page layouts and sample data (complete).
6. Connect frontend registration/login to FastAPI with role-based routing and
   logout, protected role workflows, patient profile/condition editing, and
   Admin account/assignment controls (adapted to existing tables; logout
   revocation and unsupported status controls return `501`).

Each stage should be reviewed before moving on to the next.

## Google Calendar medication reminders

Google Calendar sync is optional and patient-authorized. The backend stores
each patient's OAuth credentials encrypted using a dedicated Fernet key; client
secrets and refresh tokens are never sent to the frontend. Calendar sync adds
one recurring Google Calendar event per scheduled time, with a popup reminder
10 minutes before each dose. Schedule edits update the corresponding event
series, and deactivating a schedule removes its PillSync-created series.

### Configure Google Cloud

1. In Google Cloud Console, select or create a project and enable the **Google
   Calendar API**.
2. Configure the OAuth consent screen. Use **External** for patient Google
   accounts, complete the required application details, and add test users
   while the app remains in testing.
3. Create an OAuth client ID of type **Web application**. Add the exact backend
   callback URI below to **Authorized redirect URIs**:
   `http://localhost:8000/api/v1/google-calendar/oauth/callback`
   Add the actual frontend URL to **Authorized JavaScript origins** if Google
   requests it. For deployment, use HTTPS and configure the public API
   callback URL instead.
4. In `backend/.env`, set the following server-only values. The client ID,
   client secret, exact redirect URI, and token encryption key are all required
   for the integration to be configured. Keep the client secret and encryption
   key out of source control and logs:

   ```dotenv
   PILLSYNC_GOOGLE_OAUTH_CLIENT_ID=your-web-client-id
   PILLSYNC_GOOGLE_OAUTH_CLIENT_SECRET=your-web-client-secret
   PILLSYNC_GOOGLE_OAUTH_REDIRECT_URI=http://localhost:8000/api/v1/google-calendar/oauth/callback
   PILLSYNC_GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY=your-generated-fernet-key
   PILLSYNC_GOOGLE_CALENDAR_FRONTEND_URL=http://localhost:5173/patient
   PILLSYNC_GOOGLE_CALENDAR_TIMEZONE=Asia/Kolkata
   ```

   Generate the encryption key in the backend virtual environment:

   ```powershell
   py -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```

   Back up this key securely. Existing encrypted connections cannot be
   decrypted if the key is lost or changed.
5. Install updated backend dependencies and restart FastAPI. The application
   creates the Google connection and event-mapping tables on startup for the
   manually managed schema. For a database managed by repository migrations,
   review the migration and apply it according to the migration guidance above.
6. Patients can connect or disconnect from the **Google Calendar** panel on
   their dashboard. Calendar status reports sync failures; existing in-app and
   push reminders continue working independently of Google Calendar.

The OAuth redirect URI must match exactly in three places: the
`PILLSYNC_GOOGLE_OAUTH_REDIRECT_URI` value, the Google Cloud **Authorized
redirect URIs** entry, and the callback URL reachable on the running backend.
The local API starts on port `8000`; do not configure the Vite frontend URL or
port `5173` as the OAuth callback.

Google OAuth and real event creation require a configured Google Cloud OAuth
client, a patient who grants access, an available Google Calendar API, and a
valid backend encryption key. Do not copy OAuth secrets or refresh tokens into
frontend environment files.
