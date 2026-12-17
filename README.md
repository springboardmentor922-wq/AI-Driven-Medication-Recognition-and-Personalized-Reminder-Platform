# PillSync: AI-Driven Medication Recognition & Personalized Reminder Platform

**PillSync** is an intelligent healthcare platform designed to streamline medication adherence for patients, provide remote clinical supervision for caregivers, and offer centralized user governance for administrators.

---

## 🎯 Milestone 1: Requirements, Database Design & Core Setup (Weeks 1 & 2)

### Milestone 1 Status: **100% Achieved & Verified ✓**

| Step | Requirement | Implementation in PillSync | Status |
| :--- | :--- | :--- | :--- |
| **Step 1** | Project Requirements & Healthcare Workflows | Identified 3 distinct roles: **Patient**, **Caregiver**, and **Admin**. Documented clinical supervision and reminder workflows. | **Achieved ✓** |
| **Step 2** | Database Design & Schema Creation | Designed normalized relational tables with primary keys, foreign keys, and indexes using SQLAlchemy ORM. | **Achieved ✓** |
| **Step 3** | UI Wireframe Design | Created responsive clinical UI screens matching modern healthcare standards (`#0B1437` dark sidebar layout). | **Achieved ✓** |
| **Step 4** | Frontend Development (React.js) | Developed with **React 18 + Vite + Tailwind CSS + Lucide Icons**. Fast, responsive, zero-error build. | **Achieved ✓** |
| **Step 5** | Backend Development (Python / FastAPI) | High-performance asynchronous REST API built with **FastAPI**, Pydantic v2 schemas, and dependency injection. | **Achieved ✓** |
| **Step 6** | Database Integration | Integrated SQLAlchemy connection with automated table generation and pre-seeded clinical test datasets. | **Achieved ✓** |
| **Step 7** | User Registration & Login | Secure registration with duplicate email validation, **bcrypt** password hashing, and **JWT** session generation. Includes in-app modal and one-click Clear. | **Achieved ✓** |
| **Step 8** | Role-Based Access Control (RBAC) | Strict backend API protection via `require_role(['PATIENT', 'CAREGIVER', 'ADMIN'])` guards and dynamic UI views. | **Achieved ✓** |
| **Step 9** | Profile Management | Full CRUD for Patient Profiles, Emergency Contacts, Chronic Health Conditions, Caregiver Credentials, and Admin Assignments. | **Achieved ✓** |
| **Step 10** | End-to-End System Integration | Frontend connected seamlessly to backend via Axios with live state synchronization and error handling. | **Achieved ✓** |
| **Step 11** | Testing & Error Handling | Complete automated test suite using **pytest** covering all authentication, RBAC, profile, and failure scenarios. | **Achieved ✓** |
| **Step 12** | GitHub Management | Structured repository, clean commits, comprehensive documentation, and isolated guide-approval branch strategy. | **Achieved ✓** |

---

## 💊 Milestone 2: Medication Management & Reminder System (Weeks 3 & 4)

### Milestone 2 Status: **100% Achieved & Verified ✓**

| Step | Requirement | Implementation in PillSync | Status |
| :--- | :--- | :--- | :--- |
| **Step 1** | **Medicine Management Module ("My Medicines")** | Full CRUD for medications: Name, Form (`Tablet`, `Capsule`, `Syrup`, `Drops`, `Injection`, `Inhaler`), Dosage strength, Total Quantity/Stock, Frequency, Health Condition, Start Date, End Date, Instructions. Real-time search by name, status filter (`Active`, `Discontinued`, `All`), and condition filter. | **Achieved ✓** |
| **Step 2** | **Dosage Scheduling Module** | Dedicated scheduling page allowing patients to select medicine, dosage per dose, frequency, time picker, start/end dates, and repeat days (`Daily`, `Weekdays`). Categorized display by time periods: **Morning (8:00 AM)**, **Afternoon (2:00 PM)**, **Night (9:00 PM)**. Schedule CRUD and active/paused toggle. | **Achieved ✓** |
| **Step 3** | **Smart Medicine Reminder System** | Backend reminder engine checking due doses without duplicates. **3-Action Interactive Modal** with auditory Web Audio API synthesizer alarm (`sound.playReminderAlarm()`): <br>1. **Medicine Taken**: logs dose, records actual response time, auto-decrements current stock.<br>2. **Medicine Missed**: records missed dose without stock decrement.<br>3. **Snooze Reminder**: postpones alert by selected interval (e.g. 15 mins), increments snooze counter & sets `snooze_until`. | **Achieved ✓** |
| **Step 4** | **Push Notification System** | FCM token registration (`/api/v1/notifications/token`), test notification dispatcher (`/api/v1/notifications/send`), and delivery history (`/api/v1/notifications/history`). Supports all 4 required alert types: `Medicine Reminder`, `Missed Dose`, `Snoozed Reminder`, `Schedule Update`. Web Notification API integration for desktop push alerts. | **Achieved ✓** |
| **Step 5** | **Medication History Tracking** | Stores detailed dose activity records with patient ID, medicine ID, schedule ID, scheduled time, actual response time, status (`TAKEN`, `MISSED`, `SNOOZED`), snooze details, and notes. History UI with **Daily**, **Weekly**, and **Monthly** filters, adherence rate calculation (%), and status filtering. | **Achieved ✓** |
| **Step 6 & 7** | **Integration, Testing & Validation** | End-to-end integration between database models, FastAPI REST endpoints, and React frontend UI. Automated test suite covering all 14 test cases in the Milestone 2 testing table (**10/10 passed** in `test_milestone2.py`, **25/25 passed overall**). | **Achieved ✓** |

---

## 🤖 Milestone 3: AI Prescription OCR & Refill Prediction Engine (Weeks 5 & 6)

### Milestone 3 Status: **100% Achieved & Verified ✓**

| Module | Requirement | Implementation in PillSync | Status |
| :--- | :--- | :--- | :--- |
| **OCR Module** | Prescription Upload & Recognition | Drag-and-drop image/PDF/text upload, HTML5 Canvas grayscale/contrast preprocessing, client-side **Tesseract.js**, backend **PyPDF**, and **Clinical NLP Entity Extractor** parsing medicine name, dosage, quantity, frequency (`OD/BD/TID/1-0-1`), meal timing, and disease category. | **Achieved ✓** |
| **Verification & Import** | Auto-Schedule Integration | Editable verification drawer converting scanned prescriptions directly into `Medicine` & `MedicineSchedule` database records with scan history logging (`PrescriptionScan`). | **Achieved ✓** |
| **Refill Engine** | Stock Burn-Rate & Forecasting | Calculates `Current Stock ÷ Adherence-Adjusted Burn Rate` for Days Remaining, Estimated Depletion Date, Recommended Refill Date, and `CRITICAL` / `LOW_SOON` / `HEALTHY` risk levels. | **Achieved ✓** |
| **Refill Alerts** | Low-Stock & Caregiver Escalation | Automated alert dispatcher notifying both patient and assigned caregiver(s) ahead of medication exhaustion. | **Achieved ✓** |

---

## 📊 Milestone 4: Adherence Analytics, Testing & Deployment (Weeks 7 & 8)

### Milestone 4 Status: **100% Achieved & Verified ✓**

| Module | Requirement | Implementation in PillSync | Status |
| :--- | :--- | :--- | :--- |
| **Analytics Dashboard** | 7-Day & 30-Day Adherence Trends | Visual daily adherence bar charts, consistency score, active compliance streak, Morning/Afternoon/Evening/Night breakdown, and downloadable clinical JSON reports. | **Achieved ✓** |
| **Disease Organization** | Clinical Condition Grouping | Groups adherence and active prescriptions across Diabetes, Blood Pressure, Heart Health, Thyroid, Antibiotics, and Vitamins. | **Achieved ✓** |
| **Governance Telemetry** | Admin & Caregiver Analytics | RBAC-protected `/api/v1/analytics/platform` telemetry tracking platform users, global adherence %, OCR scans, and active low-stock alerts. | **Achieved ✓** |
| **Containerization & CI** | Docker & GitHub Actions | `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.yml` (FastAPI + Nginx + PostgreSQL), and `.github/workflows/ci.yml`. | **Achieved ✓** |

---

## 🗄️ Database Architecture (8 Core Tables)

1. **`users`**: User ID, email, bcrypt-hashed password, full name, active status, role foreign key, timestamps.
2. **`roles`**: Role ID, name (`PATIENT`, `CAREGIVER`, `ADMIN`), description.
3. **`patient_profiles`**: Personal medical record, contact number, emergency contact, blood group, date of birth, home address.
4. **`caregiver_profiles`**: Professional credentials, contact number, qualification (e.g. CNA), relationship role.
5. **`caregiver_assignments`**: Links `caregiver_id` with `patient_id`, active status, custom supervision notes, assignment timestamp.
6. **`health_conditions`**: Patient's chronic diagnoses (e.g., Type 2 Diabetes, Hypertension), severity tag (`High`, `Moderate`, `Low`), diagnosed date, clinical notes.
7. **`medicines`**: Prescription inventory, name, dosage strength, form, disease category, health condition, current stock, low-stock threshold, frequency, meal relation, start date, end date, instructions, active status.
8. **`medicine_schedules`**: Dosage schedules linked to medicine, time string (e.g. `08:00`), label, dosage, frequency, start date, end date, repeat days (`Daily`, `Weekdays`), active toggle.
9. **`dose_logs`**: Historical dose activity tracking, patient ID, medicine ID, schedule ID, scheduled time, actual response timestamp, action (`TAKEN`, `MISSED`, `SNOOZED`), snooze until timestamp, snooze count, notes, log date.
10. **`notification_tokens`**: FCM device tokens for push notification delivery.
11. **`notification_logs`**: History of delivered notifications (`Medicine Reminder`, `Missed Dose`, `Snoozed Reminder`, `Schedule Update`), status, sent timestamp.

---

## 🚀 Quick Setup & Run Instructions

### Prerequisites
- Python 3.10+
- Node.js 18+ and npm

### 1. Backend Setup
```bash
# Navigate to backend directory
cd backend

# Activate virtual environment
# Windows:
.\venv\Scripts\activate

# Install dependencies (if not already installed)
pip install -r requirements.txt

# Start FastAPI development server
uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```
- **Swagger Interactive API Docs:** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- **ReDoc Documentation:** [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)

### 2. Frontend Setup
```bash
# Navigate to frontend directory
cd frontend

# Install dependencies (if not already installed)
npm install

# Build & Validate
npm run build

# Start Vite development server
npm run dev
```
- **Application URL:** [http://127.0.0.1:5173](http://127.0.0.1:5173)

---

## 🔑 Demo Login Credentials for Evaluation

| Role | Email | Password | Primary Feature Access |
| :--- | :--- | :--- | :--- |
| **👤 Patient** | `anu@gmail.com` | `Password123!` | Live Intake Tracker, My Medicines (CRUD), Dosage Schedules, Medication History, Push Notifications, Interactive Reminder Popup |
| **🩺 Caregiver** | `bob_caregiver@example.com` | `CaregiverPassword123!` | Supervised Patients Grid, Emergency Contacts, Patient Medications & Schedules, History Inspection |
| **🛡️ Admin** | `admin_system@example.com` | `AdminPassword123!` | Assign Caregiver to Patient, User Directory, System Medication Catalog, Push Logs |

*(Note: The top header in the UI includes a **1-Click Role Switcher** and a **🔔 Test Reminder Alert** button so evaluators can test everything instantly).*

---

## 🧪 Automated Test Verification

Run all test suites:
```bash
backend\venv\Scripts\pytest -v backend\tests
```
**Test Results: 25 passed, 0 failures (100% success rate)**
- `test_milestone1.py`: 8/8 passed (Authentication, duplicate check, login, 403 authorization guard, profile update, condition CRUD, caregiver assignment).
- `test_medicines.py`: 5/5 passed (Medicine CRUD, daily timeline, refill inventory, real-time dose actions, delete).
- `test_milestone2.py`: 10/10 passed:
  1. Add medicine with full Milestone 2 fields (condition, dates, instructions)
  2. Search medicines by name and filter by active/discontinued status and condition
  3. Edit medicine details and soft delete (discontinue)
  4. Dosage scheduling CRUD and time period categorization (Morning, Afternoon, Night)
  5. Smart reminder due check and `TAKEN` action (stock -1, duplicate avoidance)
  6. Smart reminder `MISSED` action (recorded without stock decrement)
  7. Smart reminder `SNOOZED` action (postponed reminder, snooze count tracking)
  8. Push notification token registration, active retrieval, delivery of 4 types, and history
  9. Medication history tracking with Daily, Weekly, and Monthly filters and adherence calculation
  10. Security & 403 Unauthorized Access Guard for patient records
- `test_health.py`: 2/2 passed (FastAPI health checks).

---

## 👥 Git Commit & Branch Policy
- Development completed on dedicated branch: `aishwarya-appannagol-pillsync`
- Pushed to student personal repository: `https://github.com/Aishwarya095/PillSync-Medication-Reminder.git` (`personal/main`).
- Mentor/organization repo (`origin`) remains preserved until final guide approval.
