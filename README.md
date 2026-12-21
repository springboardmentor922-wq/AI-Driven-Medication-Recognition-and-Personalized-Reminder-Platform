# PillSync: Intelligent Medicine Reminder & Medication Tracking Platform

PillSync is a full-stack medication management, adherence tracking, OCR prescription extraction, and AI refill prediction platform built with **FastAPI**, **React.js**, **Tailwind CSS**, **SQLAlchemy** (**PostgreSQL** / **SQLite**), **Tesseract OCR + Clinical NLP**, and **Docker**.

---

## Implemented Milestones

- **Milestone 1 (Week 1 & 2) — Requirements, Database Design & Core Setup**:
  - Project scope, healthcare workflows, relational DB schema (`docs/DATABASE_SCHEMA.md`, `docs/schema.sql`), and UI wireframes (`docs/UI_WIREFRAMES.md`).
  - JWT + Refresh Token authentication, OAuth2 password & social sign-in, active session management & revocation, secure bcrypt password management, RBAC (`patient`, `caregiver`, `admin`), and multi-profile family support.
- **Milestone 2 (Week 3 & 4) — Medication Management & Reminder System**:
  - Disease-based medicine organization (`Blood Pressure`, `Diabetes`, `Thyroid`, `Antibiotics`, `Vitamins`, `Heart Medications`, `Other`).
  - Dosage scheduling (`morning`, `afternoon`, `night`, `custom`) with repeated reminder intervals.
  - Smart reminder actions (**Taken**, **Missed**, **Snooze**), automatic stock deduction, prescription expiry alerts, and multi-channel notifications (`in_app`, `push`/FCM, `email`/SendGrid, `sms`/Twilio, `whatsapp`).
- **Milestone 3 (Week 5 & 6) — OCR Recognition & Refill Prediction**:
  - Prescription/label image & text OCR pipeline (`OpenAI Vision` -> `OpenCV + Tesseract OCR` -> `Clinical NLP` parser) plus sample prescription PNG generator.
  - AI Refill Prediction Engine computing remaining stock, scheduled & adherence-adjusted effective daily consumption, depletion dates, recommended refill dates, and patient/caregiver low-stock alerts.
  - Medication adherence %, consistency streaks, disease/slot missed-dose analysis, and CSV history export.
- **Milestone 4 (Week 7 & 8) — Analytics, Testing & Deployment**:
  - Role-specific Patient, Caregiver Monitoring, and Admin Operations dashboards with Recharts visualizations and API latency metrics (`X-Process-Time-Ms` + rate limiting).
  - End-to-end backend `pytest` suite (`backend/tests/test_pillsync_e2e.py`) and frontend `vitest` + `@testing-library/react` suite (`frontend/src/test/App.test.jsx`).
  - `Dockerfile`s, `docker-compose.yml` (PostgreSQL + Redis + FastAPI + Nginx), GitHub Actions CI/CD (`.github/workflows/ci-cd.yml`), Postman collection, and deployment guide (`docs/DEPLOYMENT_GUIDE.md`).

---

## Demo Accounts (Auto-Seeded on First Launch)
| Role | Email | Password |
| :--- | :--- | :--- |
| **Patient** | `patient@pillsync.health` | `Patient@123` |
| **Caregiver** | `caregiver@pillsync.health` | `Caregiver@123` |
| **Admin** | `admin@pillsync.health` | `Admin@123` |

---

## Quick Start

### 1. Start Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2. Start Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Run Automated Tests
```bash
python -m pytest backend/tests/test_pillsync_e2e.py -v
npm test --prefix frontend
```
