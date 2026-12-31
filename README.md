# PillSync – Intelligent Medicine Reminder and Medication Tracking Platform

**PillSync: Medication Management, Adherence Tracking & Caregiver Monitoring**
Live Website link:https://pillsync-web-production.up.railway.app/

PillSync is a role-aware medication management platform with patient-entered medication schedules, dose tracking, inventory alerts, caregiver monitoring, and administrator-managed assignments. The existing React application uses a FastAPI API and SQLAlchemy persistence with JWT authentication and server-side role checks.

> [!NOTE]
> In-app reminders and alarm sounds run only while the patient application is open in a visible browser tab. Firebase device notifications can also be delivered in the background when Firebase is configured, the patient has granted browser notification permission, and the browser/operating system permits web push. Push delivery is best-effort, not a substitute for clinical advice or a guaranteed alarm.

In local development, the login page offers one-click access to patient, caregiver, and admin workspaces. These accounts are shared, and the admin workspace has access to the local database; do not use real patient information with them. Showcase access is disabled outside the development environment.

---

## Existing Workflows

- Patient and caregiver registration, login/logout, profile editing, role-guarded endpoints, and admin user management.
- Patient-entered medicine name, strength, dosage, frequency, duration, dates, exact dose times, food instructions, stock, and reminder preferences.
- Daily schedule generation; dose confirmation and snooze; stock decrement and refill entry; dose history and daily, weekly, and monthly adherence summaries.
- Patient dashboard with profile-completion guidance, next dose actions, schedule, adherence, stock and recent dose activity.
- Caregiver dashboard, assigned-patient directory, patient details, schedules, dose history, adherence reports, alerts, and refill monitoring. Patient-specific APIs verify the active assignment.
- Admin role management, account activation, caregiver assignment creation/removal, and management audit events.
- Patient devices can register for Firebase Cloud Messaging (FCM); the backend scheduler sends one push per due dose and snoozed reminder, with persistent delivery tracking to avoid repeats. Browser/in-app reminders remain available as a fallback.
- The patient schedule can export active, reminder-enabled medicine schedules as an `.ics` file for manual Google Calendar import. This is a one-time export, not an automatic sync; export and import again after changing a medicine schedule.
- The patient alarm repeats while a due-dose reminder is displayed and stops when the reminder is taken, snoozed, or dismissed.
- The dedicated **Scan & add** flow accepts prescription PDFs, Word documents (`.doc`/`.docx`), and PNG/JPEG/WebP images. PDF and image OCR, plus Word text extraction, run in the browser. It fills recognized details and requests only required details that are missing, then shows a read-only summary for confirmation. The medicine start date is set to the day it is added. The original file is attached to the saved medicine; prescription contents are not sent to an OCR service. OCR may download generic engine and language assets on the first scan.

---

## Database Architecture

The SQLAlchemy schema includes account, assignment, medication, dose, and security/audit tables:

| Table Name | Description | Key Relationships / Constraints |
| :--- | :--- | :--- |
| `roles` | System roles (`patient`, `caregiver`, `admin`) | Unique role name |
| `users` | User credentials, role association, active status | Unique email, foreign key to `roles.role_id` |
| `patient_profiles` | Patient demographics and contact number | 1-to-1 with `users.user_id` |
| `health_conditions` | Patient-entered health condition labels | Foreign key to `patient_profiles.patient_id` |
| `caregiver_profiles`| Caregiver profile and contact number | 1-to-1 with `users.user_id` |
| `caregiver_assignments`| Current caregiver-to-patient access link | Unique `(caregiver_id, patient_id)`; removal revokes access |
| `revoked_tokens` | Blacklisted JWT identifiers (JTI) for secure logout | Automatic expiry tracking |
| `admin_audit_events` | Security audit trail of administrative modifications | Records admin action, target user, timestamp |
| `medicines` | Patient-entered medication instructions, timing, and stock | Foreign key to `patient_profiles(patient_id)` |
| `dose_records` | Dose status, snooze time, and confirmation time | Unique medicine/scheduled-time pair |
| `patient_devices` | FCM registration tokens for patient-owned devices | Unique token; registration requires patient authentication |
| `reminder_deliveries` | Per-device push delivery and retry state | Unique dose, device, and reminder-trigger combination |

---

## Frontend Routes

- **Public**: `/welcome`, `/login`, and `/register`.
- **Patient**: `/patient`, `/patient/medicines`, `/patient/schedule`, `/patient/history`, `/patient/reports`, `/patient/refills`, `/patient/settings`, and `/patient/profile`.
- **Caregiver**: `/caregiver`, `/caregiver/patients`, `/caregiver/patients/:patientId`, `/caregiver/schedule`, `/caregiver/history`, `/caregiver/adherence`, `/caregiver/refills`, `/caregiver/notifications`, `/caregiver/profile`, and `/caregiver/settings`.
- **Admin**: `/admin`, `/admin/users`, and `/admin/assignments`.

Protected routes are role-guarded in the frontend and independently authorized by the FastAPI endpoints.

---

## Project Structure

```text
PILLSYNC-1/
├── backend/
│   ├── config.py             # Pydantic BaseSettings (JWT, Database URL, CORS)
│   ├── database.py           # Engine creation, session maker, DB dependency
│   ├── create_admin.py       # Secure CLI tool for provisioning admin accounts
│   ├── main.py               # FastAPI application entrypoint & middleware
│   ├── models/
│   │   └── __init__.py       # Account, assignment, medicine, and dose models
│   ├── routes/
│   │   ├── admin.py          # Admin users, roles, assignments, and audit endpoints
│   │   ├── auth.py           # Registration, login, logout, me endpoints
│   │   ├── caregivers.py     # Assigned patients, schedules, history, and reports
│   │   ├── medicines.py      # Medicines, doses, stock, history, and adherence
│   │   ├── notifications.py  # Patient-owned FCM devices and test notification
│   │   └── patients.py       # Patient profile & health condition endpoints
│   ├── services/
│   │   ├── medications.py    # Dose schedule generation and adherence summaries
│   │   ├── push_notifications.py # Firebase Admin SDK delivery
│   │   └── reminders.py      # Scheduled FCM dispatch and duplicate prevention
│   ├── schemas/
│   │   └── api.py            # Pydantic request/response validation schemas
│   └── tests/
│       ├── test_milestone1.py # Authentication, profile, and assignment tests
│       ├── test_medication_workflows.py # Medication and caregiver monitoring tests
│       └── test_push_notifications.py # Patient device registration and FCM deduplication
├── docs/
│   ├── ER-diagram.md         # Mermaid entity-relationship diagram
│   ├── database-design.md    # Normalized relational schema specification
│   ├── requirements.md       # Functional requirements & acceptance criteria
│   ├── workflows.md          # Identity, patient, caregiver & admin workflows
│   └── wireframes.md         # Detailed design specification for 10 screens
├── frontend/
│   ├── public/
│   │   └── firebase-messaging-sw.js # Background device notification handler
│   ├── src/
│   │   ├── services/api.js   # Axios client with JWT interceptor & auto-logout
│   │   ├── services/firebaseMessaging.js # Firebase web-push registration
│   │   ├── context/AuthContext.jsx # Global auth state & role helper hooks
│   │   ├── layouts/AppLayout.jsx   # Role-aware responsive navigation shell
│   │   ├── pages/
│   │   │   ├── AdminPages.jsx      # Admin dashboard, users, and assignments
│   │   │   ├── AuthPages.jsx       # Login and registration forms
│   │   │   ├── CaregiverPages.jsx  # Caregiver dashboard, monitoring, reports, and alerts
│   │   │   ├── LandingPage.jsx     # Welcome & feature overview screen
│   │   │   ├── MedicinePages.jsx   # Medicine cabinet, schedule, history, and refills
│   │   │   └── PatientPages.jsx    # Patient dashboard and profile management
│   │   └── App.jsx           # React Router route tree with ProtectedRoute guards
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## Getting Started Locally

### Prerequisites
- **Python**: 3.11+ (tested with Python 3.14)
- **Node.js**: 20+ and `npm`
- **Database**: PostgreSQL (or SQLite for zero-config local testing)

### 1. Environment Setup
Copy the sample environment file to `.env`:
```bash
cp .env.example .env
```
Ensure `JWT_SECRET` is set to a secure string of at least 32 characters.

Firebase push delivery is optional. To enable it, add the Firebase project ID and an absolute path to a service-account JSON file in the root `.env`:

```text
FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_SERVICE_ACCOUNT_FILE=C:\secure\path\firebase-service-account.json
```

Keep the service-account file outside the repository and never commit or share it. Copy `frontend/.env.example` to `frontend/.env.local`, then fill in the Firebase Web App configuration values and the Web Push certificate key (`VITE_FIREBASE_VAPID_KEY`). Restart the frontend after changing these values.

Create a Firebase project and Web App, enable Firebase Cloud Messaging, and generate a Web Push certificate key in the Firebase console. Create a service-account key for the same project and store that JSON file outside the repository. The frontend Firebase Web App values are public configuration; the backend service-account key is private.

### 2. Backend Setup
1. Install Python dependencies:
   ```bash
   python -m pip install -r backend/requirements.txt
   ```
2. Start the PostgreSQL service (skip this if using SQLite):
   ```bash
   docker compose up -d db
   ```
3. Create the database schema and built-in roles:
   ```bash
   python -m alembic upgrade head
   ```
   SQLite is also supported by setting `DATABASE_URL=sqlite:///./pillsync_local.db` in `.env`. For a new SQLite database, run the same migration command. If using an existing database created with `AUTO_CREATE_SCHEMA=true`, do not apply the initial migration without first backing up and following the existing-database migration guidance in [backend/database/README.md](backend/database/README.md).
   The Firebase migration adds new tables only. A local database using `AUTO_CREATE_SCHEMA=true` creates them on the next API start.
4. (Optional) Provision an administrator account via the secure CLI:
   ```bash
   python -m backend.create_admin
   ```
5. Start the FastAPI development server:
   ```bash
   python -m uvicorn backend.main:app --reload --port 8000
   ```
   - Interactive Swagger API docs: `http://localhost:8000/docs`
   - Health check: `http://localhost:8000/health`

### 3. Frontend Setup
1. Navigate to the frontend directory and install dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. Start the Vite development server:
   ```bash
   npm run dev
   ```
3. Open your browser at `http://localhost:5173`.

When Firebase is configured, log in as a patient, allow notifications in **Settings**, and use **Send Firebase test notification** to verify device delivery. Set a medicine's notification preference to **Browser notification** to receive scheduled FCM reminders. The backend scheduler checks every 30 seconds; reminders may be delayed or suppressed by browser/OS settings, network availability, or Firebase configuration.

---

## Automated Verification Suite

Run the backend integration tests:
```bash
python -m pytest backend/tests -v
```

Tests cover authentication and role access, profile/assignment persistence, medication CRUD and schedules, taken/missed/snoozed doses, history filters, patient-owned notification tokens, duplicate FCM prevention, caregiver-visible schedules/history/reports, assignment removal, and safe role changes. FCM dispatch tests use a mocked sender; verify actual delivery with the patient Settings test button after configuring Firebase.

The Postman collection for the patient-to-caregiver workflow is in `postman/PillSync.postman_collection.json`. Configure its local administrator email/password variables and use unique test email addresses before running the registration and assignment requests. Milestone checklist status and external access blockers are tracked in [docs/milestone-audit.md](docs/milestone-audit.md).

## Deploying with GitHub

The repository is prepared for a split deployment:

1. Push this repository to GitHub on the `main` branch.
2. In GitHub, open **Settings > Pages**, set **Source** to **GitHub Actions**, and enable Pages.
3. Add a repository variable named `VITE_API_URL` containing the public backend URL plus `/api/v1`, for example `https://pillsync-api.onrender.com/api/v1`.
4. Use **Blueprint** in Render or another Docker host and deploy the root `Dockerfile`/`render.yaml`.
5. Set `CORS_ORIGINS` on the backend to the exact GitHub Pages origin, for example `https://YOUR-USERNAME.github.io`.
6. Set `JWT_SECRET` to a secure random value and `APP_ENVIRONMENT=production` on the backend.
7. Never commit `.env`, database files, Firebase service-account JSON, or JWT secrets. The checked-in `.env.example` and `frontend/.env.example` files are safe templates.
