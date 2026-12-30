# PillSync — Architecture and Healthcare Workflows

## Current application architecture

```text
React + Vite + Tailwind + React Router
        | Axios / JSON / Bearer JWT
        v
FastAPI REST API
  auth | patients | caregivers | admin
        medicines | doses | patient uploads
        | SQLAlchemy 2.x / transactions
        v
PostgreSQL
```

The frontend owns presentation and client-side validation. FastAPI owns identity, validation, authorization, business rules, and response shaping. PostgreSQL is the source of truth. Keep secrets in environment variables; commit only `.env.example`. The browser sends the access token in the Authorization header. CORS is restricted to configured frontend origins.

### Suggested module responsibilities
- `backend/database/`: engine, session dependency, connection settings.
- `backend/models/`: SQLAlchemy mappings and relationships.
- `backend/schemas/`: Pydantic request/response validation; never expose password hashes.
- `backend/routes/`: versioned REST endpoints and dependencies.
- `backend/services/`: transactional domain logic.
- `backend/utils/`: token/password helpers and role dependencies.
- `frontend/src/services/`: Axios client and API modules.
- `frontend/src/context/`: authenticated-user/session state.
- `frontend/src/components/`, `layouts/`, `pages/`: reusable UI, role layouts, screens.

## Identity and account workflows

### Patient/caregiver registration
1. User chooses Patient or Caregiver; no Admin choice is presented.
2. Browser validates required inputs and submits to `POST /auth/register`.
3. API trims name, normalizes email, validates fields, rejects an existing normalized email, and hashes the password with Argon2id (bcrypt is an acceptable alternative if library constraints require it).
4. In one database transaction, API inserts the user with the selected allowed role and its corresponding profile. Any failure rolls back both records.
5. API returns safe account data; authenticated use begins through login. Registration never accepts an arbitrary `role_id`.

### Admin provisioning
An authorized operator provisions the first admin using a documented, one-time CLI/bootstrap command with credentials supplied securely at execution time. The command creates or verifies the admin role and account, is not routable over HTTP, and refuses unsafe repeat use. Do not hard-code credentials or check them into source control.

### Login, authorization, and logout
1. `POST /auth/login` checks normalized email and password hash; return a generic 401 on failure.
2. Issue a short-lived signed JWT containing subject/user ID, role, expiry, issued-at, and unique token ID (`jti`). Signing secret/algorithm are configured outside source control.
3. Auth dependency validates signature, expiry, account active status, and that `jti` is not revoked. Resolve current role from the database for authorization rather than trusting stale role claims alone.
4. `POST /auth/logout` records token ID and expiry in a revocation table; the current token then fails protected requests. Expired revocation records may be cleaned later.
5. `GET /auth/me` returns safe identity and role data.

## Patient workflow
- Sign in and land on the Patient Dashboard.
- Complete own profile; read/update name, email (with uniqueness validation), date of birth, contact number, and health conditions. The dashboard prompts for a date of birth and contact number when either is missing.
- View and maintain basic health conditions on the own profile. No diagnosis or treatment advice is generated.
- View authorized caregiver names/contact details only for caregivers with active assignments to this patient.
- Add one or more medicines using patient-confirmed prescription instructions, exact local dose times, course dates, food instructions, and stock details.
- Scan a prescription image/document with the existing in-browser Tesseract OCR flow; review editable extracted fields and the source text, and explicitly confirm details that OCR could not identify before saving.
- The schedule is derived from active medicine records and each medicine's timing slots. Confirming a dose or snoozing it creates/updates its unique dose record and updates stock when taken.
- Stock forecasts use recorded per-dose stock consumption and scheduled times. Refill notifications are deduplicated within each refill cycle, patient-scoped, and can be marked read.
- In-app reminders are polled while the patient application is open. Browser notifications require explicit permission. Closing the browser stops reminder polling; no background push delivery is configured.
- Review recorded dose actions, current stock/refill warnings, and daily, weekly, or monthly adherence summaries.
- Every patient API derives the patient ID from the authenticated user; do not accept a client-selected patient ID for self-service endpoints.

## Caregiver workflow
- Sign in and land on the Caregiver Dashboard.
- Read/update own caregiver profile and contact number.
- List assigned patients. Only current assignment relationships are returned.
- Open a patient detail only after the backend verifies the caregiver-to-patient assignment. A guessed/unassigned patient ID returns 404 or 403 without leaking the profile.
- Patient details include shared conditions, active medicines, today's schedule and stock, adherence summaries, and recorded medication history.
- Caregiver schedule, history, and adherence report APIs re-check the caregiver assignment for each patient-specific request.
- Dashboard alerts and recent activity are generated from assigned patients' medication and dose data.

## Admin workflow
- Admin signs in and lands on the Admin Dashboard.
- Review database-backed user, patient, caregiver, and unassigned-patient totals, recent registrations, and current assignment overview.
- Search/list accounts and view patient/caregiver profile summaries. Enable or disable accounts through the validated account-management API; record actor, action, target, time, and minimal metadata in the audit table. Never place passwords, JWTs, or condition text in audit logs.
- Assign an existing caregiver to an existing patient. Enforce unique caregiver/patient pair; record acting admin and timestamp in audit activity. Provide clear errors for invalid IDs or duplicate assignments.
- Change the caregiver on an existing assignment without creating a duplicate relationship; record the change in audit activity.
- Change a user's role only when their existing role-specific data and assignment dependencies can be safely removed; preserve accounts with medication, condition, or assignment data by rejecting unsafe role changes.
- Remove an assignment through the admin console. The relationship is deleted and an audit event is recorded; only current assignment rows grant access.
- Update the administrator's name and email from My Profile.
- Admin endpoints require an active admin account on the server.

## Data/access rules
- Email is normalized (trimmed and lowercase) and uniquely enforced in PostgreSQL.
- A patient account has one patient profile; a caregiver account has one caregiver profile; admin accounts do not require either. Enforce role/profile consistency in transactional service logic.
- Assignment is many-to-many over time; an assignment is considered current while its row exists in this milestone.
- Database foreign keys use restrictive deletion semantics for referenced accounts/assignments; prefer deactivation over destructive deletion.
- Return only fields needed by each screen. Use transaction boundaries for registration, profile changes with related records, assignments, and audit writes.

## API baseline
- Authentication:
  - `POST /auth/register`
  - `POST /auth/login`
  - `POST /auth/logout`
  - `GET /auth/me`
- Patient:
  - `GET /patients/me`
  - `PUT /patients/me`
  - `GET /medicines`
  - `POST /medicines`
  - `GET /medicines/schedule`
  - `GET /medicines/history`
  - `GET /medicines/reports/adherence`
  - `GET /notifications`
  - `POST /notifications/{notification_id}/read`
- Caregiver:
  - `GET /caregivers/me`
  - `PUT /caregivers/me`
  - `GET /caregivers/assigned-patients`
  - `GET /caregivers/assigned-patients/{patient_id}`
  - `GET /caregivers/dashboard`
  - `GET /caregivers/assigned-patients/{patient_id}/schedule`
  - `GET /caregivers/assigned-patients/{patient_id}/history`
  - `GET /caregivers/assigned-patients/{patient_id}/reports/adherence?period=daily|weekly|monthly`
- Admin:
  - `GET /admin/dashboard`
  - `GET /admin/users`
  - `GET /admin/users/{user_id}`
  - `PUT /admin/users/{user_id}`
  - `GET /admin/patients`
  - `GET /admin/caregivers`
  - `POST /admin/assign-caregiver`
  - `GET /admin/assignments`
  - `PUT /admin/assignments/{assignment_id}`
  - `DELETE /admin/assignments/{assignment_id}`
  - `GET /admin/audit-events`
- Use `/api/v1` prefix consistently. Typical statuses: 200 read/update, 201 create, 204 logout, 401 unauthenticated, 403 forbidden, 404 missing/out-of-scope resource, 409 duplicate email/assignment, 422 invalid payload.

## Operational assumptions to settle during implementation
- PostgreSQL connection URL, JWT secret, and allowed CORS origins come from local environment configuration.
- Local database may be supplied by an installed PostgreSQL service or a documented Docker Compose service; no credentials are committed.
- Tests use an isolated test database and must not mutate developer data.
- Figma wireframes are handoff-ready specifications in `wireframes.md`; actual Figma links/assets can be attached by the project owner.
