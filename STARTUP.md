# PillSync — Startup Guide

## Project Structure
```
pillsync/
├── backend/          ← Django REST API (Python 3.14, Django 5.2)
│   ├── .env          ← Database & JWT config (copy from .env.example)
│   ├── manage.py
│   ├── config/       ← settings, urls, wsgi
│   └── apps/
│       ├── accounts/        auth, roles, JWT
│       ├── patients/        profiles, health conditions
│       ├── caregivers/      profiles, assignments
│       ├── medicines/       medicine CRUD
│       ├── schedules/       dose scheduling, mark-taken
│       ├── stock/           quantity tracking, refill alerts
│       ├── prescriptions/   upload, extract, confirm flow
│       ├── adherence/       reports & dashboards
│       └── notifications/   real-time alerts
└── frontend/         ← React 18 + Vite (Node 24)
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx           ← All routes + role guards
        ├── main.jsx          ← Entry point
        ├── pages/
        │   ├── auth/         Login, Register, AdminLogin
        │   ├── patient/      9 pages
        │   ├── caregiver/    7 pages
        │   └── admin/        2 pages
        ├── layouts/          PatientLayout, CaregiverLayout, AdminLayout
        ├── components/       AppShell, AdherenceDoughnut, StatusBadge, ProtectedRoute
        ├── context/          AuthContext (JWT auto-refresh)
        └── services/         api.js, authService.js, patientService.js, caregiverService.js
```

---

## First-Time Setup (run these once)

### 1. Install Frontend Packages
```powershell
cd "C:\Users\Kanishka M\.gemini\antigravity\scratch\pillsync\frontend"
npm install
```

### 2. Create PostgreSQL Database
```powershell
& "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -U postgres pillsync_db
```
*(If asked for password, enter your postgres password — default is `postgres`)*

### 3. Apply Database Migrations
```powershell
cd "C:\Users\Kanishka M\.gemini\antigravity\scratch\pillsync\backend"
.\.venv\Scripts\python.exe manage.py migrate
```

### 4. Seed Demo Data (optional but recommended)
```powershell
.\.venv\Scripts\python.exe manage.py seed_pillsync
```

This creates 3 demo accounts:
| Role | Email | Password |
|---|---|---|
| Admin | `admin@pillsync.local` | `AdminPass123!` |
| Patient | `patient@pillsync.local` | `PatientPass123!` |
| Caregiver | `caregiver@pillsync.local` | `CaregiverPass123!` |

---

## Running the Application

### Terminal 1 — Backend
```powershell
cd "C:\Users\Kanishka M\.gemini\antigravity\scratch\pillsync\backend"
.\.venv\Scripts\python.exe manage.py runserver 8000
```

### Terminal 2 — Frontend
```powershell
cd "C:\Users\Kanishka M\.gemini\antigravity\scratch\pillsync\frontend"
npm run dev
```

Then open **http://localhost:5173** in your browser.

---

## Key API Endpoints

| Endpoint | Description |
|---|---|
| `POST /api/auth/register/` | Register Patient or Caregiver |
| `POST /api/auth/login/` | Login (returns JWT) |
| `GET /api/patient/dashboard/` | Patient dashboard data |
| `GET /api/caregiver/dashboard/` | Caregiver dashboard data |
| `GET /api/doses/?date=YYYY-MM-DD` | Today's dose schedule |
| `POST /api/doses/{id}/taken/` | Mark dose as taken (deducts stock) |
| `GET /api/stock/` | Stock levels with refill alerts |
| `POST /api/prescriptions/upload/` | Upload prescription file |
| `POST /api/prescriptions/{id}/confirm/` | Confirm reviewed items |
| `GET /api/adherence/` | Adherence report |
| `GET /api/admin/users/` | Admin: list all users |
| `POST /api/admin/assignments/` | Admin: assign caregiver to patient |

---

## Running Tests
```powershell
cd "C:\Users\Kanishka M\.gemini\antigravity\scratch\pillsync\backend"
.\.venv\Scripts\python.exe manage.py test apps.accounts --verbosity=2
```
> Note: Tests require PostgreSQL to be running and `pillsync_db` to exist.

---

## Environment Variables (backend/.env)
```
DJANGO_SECRET_KEY=change-this-in-production
DJANGO_DEBUG=True
DB_NAME=pillsync_db
DB_USER=postgres
DB_PASSWORD=postgres
DB_HOST=localhost
DB_PORT=5432
CORS_ALLOWED_ORIGINS=http://localhost:5173
JWT_ACCESS_TOKEN_MINUTES=60
JWT_REFRESH_TOKEN_DAYS=7
```
