# PillSync (Milestones 1 to 4)

Medicine reminder and tracking platform.
**Milestone 1:** register, log in, role-based dashboards (Patient / Caregiver / Admin), profiles, caregiver assignment.
**Milestone 2:** medicines, dosage schedules, automatic reminders (Taken / Missed / Snooze), push notifications, medication history.

**Stack:** React 19 + Vite + Tailwind CSS 4 · FastAPI · SQLAlchemy · PostgreSQL · JWT (PyJWT) · bcrypt

## Run it (about 5 minutes)

### 1. Database
Option A (Docker): `docker compose up -d`
Option B: install PostgreSQL, then create a database named `pillsync`.

### 2. Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # Windows: copy .env.example .env  (then edit DATABASE_URL and SECRET_KEY)
uvicorn app.main:app --reload
```
Open http://localhost:8000/docs for the interactive API (test it here, or in Postman).
On first start the app creates all tables, the 3 roles and an admin account:
`admin@pillsync.com` / `Admin@12345` (change it in `.env`).

### 3. Frontend
```bash
cd frontend
npm install
cp .env.example .env
npm run dev                      # http://localhost:5173
```

### 4. Tests
```bash
cd backend && pytest -q          # 78 tests (Milestones 1 to 4), in-memory SQLite
```

## What a user can do
| Role | Can do |
|---|---|
| Patient | Register, log in, view dashboard, edit own profile and health conditions |
| Caregiver | Register, log in, edit own profile, view **only** patients assigned to them |
| Admin | See all users, activate/deactivate accounts, assign/remove caregiver-patient links |

Admins cannot be created from the public form (it only offers Patient and Caregiver); they are seeded.

## Database design
```mermaid
erDiagram
  roles ||--o{ users : has
  users ||--o| patient_profiles : "has (patients)"
  users ||--o| caregiver_profiles : "has (caregivers)"
  patient_profiles ||--o{ health_conditions : has
  caregiver_profiles ||--o{ caregiver_assignments : has
  patient_profiles ||--o{ caregiver_assignments : "assigned in"
```
| Table | Key columns |
|---|---|
| roles | id, name (patient / caregiver / admin) |
| users | id, full_name, email (unique), password_hash, role_id FK, is_active, created_at |
| patient_profiles | id, user_id FK (unique), date_of_birth, contact_number |
| caregiver_profiles | id, user_id FK (unique), contact_number |
| caregiver_assignments | id, caregiver_id FK, patient_id FK, unique pair |
| health_conditions | id, patient_id FK, name |

## API summary
| Method and path | Who | Purpose |
|---|---|---|
| POST /auth/register | public | Create patient or caregiver account |
| POST /auth/login | public | Returns JWT and user |
| GET /auth/me | any logged in | Current user |
| GET, PUT /patients/me | patient | Own profile |
| GET /patients/me/caregivers | patient | Names of own caregivers |
| GET /patients/{id} | caregiver (assigned only), admin | Patient profile |
| GET, PUT /caregivers/me | caregiver | Own profile + assigned patients |
| GET /admin/users, PATCH /admin/users/{id}/active | admin | Manage accounts |
| GET /admin/patients, /admin/caregivers | admin | Lists for assignment |
| GET, POST /admin/assignments, DELETE /admin/assignments/{id} | admin | Caregiver to patient links |

## How security works (good for interviews)
1. Passwords are hashed with **bcrypt** and never stored or returned in plain text.
2. Login returns a signed **JWT** (HS256, 60 minute expiry) holding the user id and role.
3. The frontend sends it as `Authorization: Bearer <token>`; the backend re-loads the user from the database on every request, so a deactivated user is locked out immediately.
4. `require_roles(...)` guards each endpoint (**RBAC on the server**). The React `ProtectedRoute` only improves the experience; it is not the real protection.
5. A caregiver reading `/patients/{id}` is checked against `caregiver_assignments`, so they cannot see other patients.

## Folder structure
```
backend/app   config, database, models, schemas, security, deps (auth + roles), routers/{auth,profiles,admin}, seed, main
backend/tests conftest + test_milestone1 (the Step 11 test table)
frontend/src  api.js, auth/ (context + protected route), components/, pages/
```

## Suggested Git workflow (Step 12)
```bash
git init && git add . && git commit -m "Milestone 1: auth, RBAC, profiles"
git branch -M main
git remote add origin <your-repo-url> && git push -u origin main
```
Add to the repo before submitting: screenshots of each page, the Figma/design link, this ER diagram, and the report.


---

# Milestone 2: Medication management and reminders

## What was added
| Area | Where |
|---|---|
| Medicines (add, view, edit, delete, search, active/discontinued filter) | `routers/medicines.py`, pages `Medicines`, `MedicineForm`, `MedicineDetail` |
| Dosage schedules (several times a day, daily or chosen weekdays, pause, edit) | `routers/schedules.py`, page `Schedule` |
| Reminder engine + background task | `services/reminders.py`, loop in `main.py` |
| Taken / Missed / Snooze | `POST /doses/{id}/action`, component `DueReminders` (pop-up) |
| Push notifications (Firebase Cloud Messaging) | `services/push.py`, `services/notifier.py`, `frontend/src/firebase.js`, `public/firebase-messaging-sw.js` |
| Medication history (daily / weekly / monthly) | `GET /doses/history`, page `History` |
| Dashboard with live data | `GET /dashboard/patient`, page `PatientDashboard` |

## New tables
`medicines`, `schedules`, `schedule_times`, `dose_logs` (the medication history), `device_tokens`, `notifications`.
`dose_logs` has a unique key on (schedule, scheduled time), which is what prevents duplicate reminders.

## How a reminder travels (explain this in your interview)
1. A background task runs `process_reminders()` every 30 seconds (setting `REMINDER_POLL_SECONDS`), even when nobody has the site open.
2. For every active schedule of an active medicine it works out today's dose times. If a time is due and has no `dose_logs` row yet, it creates the row (status `pending`), saves the reminder time, stores an in-app notification and sends a push through FCM.
3. The React app polls `/doses/due` and shows the reminder pop-up with **Taken / Missed / Snooze**.
4. *Taken* and *Missed* set the status and the response time. *Snooze* hides the reminder for 10 minutes (`SNOOZE_MINUTES`) and a **snoozed reminder** is sent when it ends (at most 3 times).
5. A dose nobody answers for 60 minutes (`MISSED_AFTER_MINUTES`) is marked **missed** automatically and a *missed dose* notification is sent.
6. Editing or pausing a schedule only affects future doses (`effective_from`), and a schedule created at 3 PM never creates a "missed" 8 AM dose.

Times are interpreted in `APP_TIMEZONE` (default `Asia/Kolkata`).

## New API endpoints
| Method and path | Purpose |
|---|---|
| GET, POST /medicines  (`?q=`, `?status=`) | List/search/filter, add |
| GET, PUT, DELETE /medicines/{id} | Detail, edit, delete (blocked with 409 once the medicine has history; discontinue it instead) |
| GET, POST /schedules, GET, PUT, DELETE /schedules/{id}, PATCH /schedules/{id}/active | Manage schedules |
| GET /doses/today, GET /doses/due | Today's doses, reminders waiting for an answer |
| POST /doses/{id}/action  `{"action": "taken" or "missed" or "snooze"}` | Answer a reminder |
| GET /doses/history  (`?range=day/week/month&on=YYYY-MM-DD&status=`) | Daily, weekly, monthly history with summary |
| GET /dashboard/patient | Dashboard data |
| GET /notifications, POST /notifications/{id}/read, POST /notifications/read-all | In-app notifications |
| POST, DELETE /devices | Register or remove this browser's FCM token |
| POST /admin/reminders/run | Run one reminder pass now (demo and debugging) |

## Optional email and SMS channels (Step 4.3)

The guide says email and SMS can be added as extra channels. They are off until you add keys to `backend/.env`:

- Email through SendGrid: `SENDGRID_API_KEY` and `SENDGRID_FROM_EMAIL` (a sender verified in SendGrid).
- SMS through Twilio: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`. The patient's phone number must include the country code, for example `+919876543210`.

Every reminder, snoozed reminder, missed-dose and schedule-update message is also sent on any channel that is switched on. A failure on one channel never stops the reminder itself.

## Firebase setup (Step 4), about 10 minutes
Push works only after this. Without it everything else still works (reminders show inside the app).
1. Go to https://console.firebase.google.com and create a project.
2. **Project settings > General > Your apps > Web (</>)**: register an app and copy the config values into `frontend/.env` (`VITE_FIREBASE_*`).
3. **Project settings > Cloud Messaging > Web Push certificates**: generate a key pair and put the public key in `VITE_FIREBASE_VAPID_KEY`.
4. **Project settings > Service accounts > Generate new private key**: save the JSON file in `backend/` (never commit it) and set `FIREBASE_CREDENTIALS=firebase-key.json` in the backend `.env`.
5. Restart both servers, log in as a patient, open **Notifications > Turn on alerts** and allow notifications.
6. Add a medicine, schedule it one or two minutes ahead, close the tab and wait. Push needs `localhost` or HTTPS.

## Demo script
1. Register a patient, add *Metformin 500 mg*, open **Medication schedule**, create a schedule two minutes from now.
2. Wait: the reminder pop-up appears (and a push if Firebase is set up). Press **Snooze**, then **Taken** when it returns.
3. Open **Medication history** to see the dose under Taken, and the dashboard to see the updated status.

## Milestone 2 test table (Step 7) mapped to tests in `tests/test_milestone2.py`
| Expected result | Test |
|---|---|
| Add medicine saved | `test_add_medicine_saved`, `test_medicine_validation` |
| Edit and delete | `test_edit_search_filter_delete`, `test_delete_blocked_once_history_exists` |
| Create schedule, timings saved | `test_schedule_saved_with_multiple_times`, `test_schedule_validation`, `test_schedule_update_and_pause` |
| Multiple doses of one medicine | `test_multiple_doses_same_medicine` |
| Reminder at configured time | `test_reminder_generated_at_configured_time_only`, `test_weekly_schedule_only_on_chosen_days` |
| No duplicate reminders | `test_no_duplicate_reminders` |
| Inactive schedules give no reminders | `test_inactive_schedule_or_discontinued_medicine_gives_no_reminder`, `test_end_date_stops_reminders` |
| Taken / Missed / Snooze | `test_taken_action`, `test_missed_action`, `test_snooze_postpones_then_reminds_again`, `test_snooze_limit` |
| Auto missed + notification | `test_unanswered_reminder_becomes_missed_and_notifies`, `test_server_downtime_catch_up_records_missed_without_reminder` |
| Push notification record and tokens | `test_device_token_and_notification_flow`, `test_no_token_status` |
| History daily / weekly / monthly | `test_history_day_week_month_filters` |
| Unauthorized access | `test_unauthorized_access_to_medication_records`, `test_history_is_private`, `test_cannot_act_on_someone_elses_dose` |

**Not covered by automated tests:** delivery of a real push to a phone (needs your Firebase project). Test it by hand with the setup above.




See `TESTING.md` for the test report that matches the guide's Step 7 table.


---

# Milestones 3 and 4 (added)

## Make notifications work (read this first)
Open **Alerts** in the app. It now shows every channel with a status and a **Send test** button that tells you exactly why something did not arrive.

| Channel | Needs | Works when |
|---|---|---|
| In-app | nothing | always (Alerts page + pop-up when a dose is due) |
| Browser pop-up + beep | press **Turn on** once | PillSync is open in any tab |
| Email | Gmail app password in `backend/.env` (below) | always, even when the browser is closed |
| Phone/browser push | Firebase (optional) | app closed too |
| SMS | Twilio (optional) | always |

Email in 2 minutes: Google Account > Security > 2-Step Verification > App passwords. Then in `backend/.env`:
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASSWORD=your16letterapppassword
SMTP_FROM=you@gmail.com
```
Restart the backend, open Alerts, press **Send test** under Email. Caregivers now also receive missed-dose, refill, prescription-expiry and emergency alerts (3 missed doses in 24 hours by default, changeable by the admin).

## What Milestone 3 added
- **Scan page** (`/patient/scan`): upload or photograph a prescription, medicine strip or PDF. Tesseract reads it, the parser finds medicine, strength, frequency (OD/BD/TDS/1-0-1), duration, instructions and condition. You check and edit, then one click creates the medicines, stock and reminder schedules. If the server has no Tesseract, the browser reads the image itself (tesseract.js).
- **Disease groups:** the Medicines page groups by condition (Blood Pressure, Diabetes, Thyroid, Antibiotics, Vitamins, Heart, ...).
- **Refill prediction** (`/patient/refills`): remaining = counted stock minus tablets taken. Daily use = what you really take (last 14 days), never more than planned. Example: 60 tablets at 2 per day = 30 days. "Your Metformin is expected to finish in 5 days. Please arrange a refill." goes to you and your caregivers once a day.
- **Prescription expiry reminders** at 7, 3, 1 and 0 days.
- Editing a medicine's quantity counts as a new stock count; "I bought more" adds to what is left.

## What Milestone 4 added
- **Insights** (`/patient/insights`): adherence %, streaks, trend vs last week, on-time rate, by medicine / time of day / weekday, calendar heat map, plain-language tips, printable report.
- **Caregiver patient page**: adherence, missed doses, refills and medicines for each assigned patient.
- **Admin Analytics and Settings**: platform adherence, notification delivery, refill status; change reminder rules (missed-after minutes, snooze, refill lead days, emergency count) and switch channels on or off without restarting.
- **Deployment:** `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.prod.yml`, `render.yaml`, `.github/workflows/ci.yml`. See `docs/DEPLOYMENT.md`.
- **Docs:** `docs/ARCHITECTURE.md`, `docs/DEMO_SCRIPT.md`, `TESTING.md`. Performance: `python backend/scripts/perf_check.py http://localhost:8000`.

## New API endpoints
`GET /notifications/channels`, `POST /notifications/test`, `GET /ocr/status`, `POST /ocr/scan`, `POST /ocr/parse-text`, `POST /ocr/confirm`, `GET/PUT/DELETE /prescriptions`, `GET /prescriptions/{id}/file`, `GET /refills`, `GET /refills/{id}`, `POST /refills/{id}/stock`, `PUT /refills/{id}/settings`, `GET /analytics/adherence`, `GET /analytics/report`, `GET /caregivers/patients/{id}/overview`, `GET /admin/analytics`, `GET/PUT /admin/settings`.

## New tables (created automatically, existing tables are not changed)
`medicine_stock`, `stock_events`, `prescriptions`, `prescription_medicines`, `app_settings`.

## Install the extras
```
cd backend && pip install -r requirements.txt
cd ../frontend && npm install
```
**Windows:** install Tesseract from https://github.com/UB-Mannheim/tesseract/wiki (keep the default folder; PillSync finds it). Without it, scanning still works through the browser.

## Honest limits (say these in the interview)
- OCR is rules-based (a drug dictionary + fuzzy matching + patterns), not spaCy/NER. It works well on printed prescriptions and is weak on handwriting, so the patient always reviews the result before saving.
- OpenAI refinement is optional (`OPENAI_API_KEY`) and untested here. Without it the rules parser is used.
- OAuth2 login and one account managing several family patient profiles are not built.
- Docker, Render and GitHub Actions files were written but not run in the build environment.
- There are no browser (Jest/React Testing Library) tests; the UI was checked by hand with screenshots.
