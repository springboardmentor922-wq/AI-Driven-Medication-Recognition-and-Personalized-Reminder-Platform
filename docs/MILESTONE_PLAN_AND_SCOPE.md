# PillSync: Intelligent Medicine Reminder & Medication Tracking Platform

## 1. Project Scope & Objective
**PillSync** is a full-stack, AI-assisted healthcare medication management platform designed to help patients, families, and caregivers manage medicine schedules, monitor dosage adherence, predict refill requirements, extract prescriptions via OCR, and receive multi-channel smart reminders.

### Target Use Cases
- Personal chronic disease medication management (Blood Pressure, Diabetes, Thyroid, Heart Medications, Antibiotics, Vitamins).
- Family medication tracking via multiple patient profiles under one account.
- Caregiver remote monitoring with missed-dose, refill, and emergency alerts.
- Elderly care support with clear Morning/Afternoon/Night scheduling and snooze/taken actions.

---

## 2. Role-Based Access Control (RBAC)
| Role | Core Capabilities |
| :--- | :--- |
| **Patient** | Manage personal & family patient profiles, add medicines & dosage schedules, upload prescriptions/labels for OCR extraction, respond to reminders (Taken / Missed / Snooze), track adherence & history, view AI refill predictions, manage personal sessions & notification preferences. |
| **Caregiver** | Monitor assigned patient profiles, receive missed-dose & low-stock refill notifications, receive emergency alerts, view patient adherence & consistency reports, log/manage doses on behalf of assigned patients. |
| **Admin** | Manage platform users & caregiver-patient assignments, configure system notification settings, inspect audit logs, view platform-wide adherence/refill/API performance analytics. |

---

## 3. Healthcare Workflows
1. **Onboarding & Authentication**: Register/login with JWT + OAuth2, manage active sessions, configure notification channels (Push, Email, SMS, WhatsApp, In-App).
2. **Medication & Prescription Setup**: Add medicines manually or upload a prescription/bottle image for OCR extraction (`Medicine Name`, `Dosage`, `Quantity`, `Frequency`, `Disease Category`, `Doctor/Expiry`).
3. **Smart Reminder Loop**: Schedules evaluate Morning/Afternoon/Night/Custom slots; reminders support **Taken** (logs adherence + deducts stock + runs refill prediction), **Snooze** (defers reminder with repeat cap), and **Missed** (logs missed dose + triggers caregiver alert).
4. **AI Refill Prediction Loop**: Continuously evaluates `Remaining Stock`, `Scheduled Daily Consumption`, and `Effective Daily Consumption` (incorporating missed-dose history) to compute `Estimated Depletion Date` and `Recommended Refill Date`, triggering low-stock alerts before depletion.
5. **Adherence & Caregiver Analytics**: Aggregates daily, weekly (7-day), and monthly (30-day) adherence rates, consistency streaks, missed-dose time-of-day patterns, and caregiver monitoring reports.

---

## 4. Week-Wise Milestone Plan & Deliverables
| Milestone | Weeks | Focus | Deliverables |
| :--- | :--- | :--- | :--- |
| **Milestone 1** | Week 1 & 2 | Requirements, Database Design & Core Setup | Scope & workflows, relational DB schema (`PostgreSQL`/`SQLite`), UI wireframes, FastAPI backend + React.js frontend setup, JWT/OAuth2 auth, RBAC, session & profile management. |
| **Milestone 2** | Week 3 & 4 | Medication Management & Reminder System | Disease-based medicine CRUD, dosage scheduling (Morning/Afternoon/Night), prescription tracking, smart reminder engine (Taken/Missed/Snooze/Repeat), multi-channel notification workflows, medication history. |
| **Milestone 3** | Week 5 & 6 | OCR Recognition & Refill Prediction | Tesseract OCR + NLP prescription/label extractor, AI Refill Prediction Engine, low-stock & caregiver refill alerts, adherence percentage & consistency analytics. |
| **Milestone 4** | Week 7 & 8 | Analytics, Testing & Deployment | Patient/Caregiver/Admin analytics dashboards & visualizations, Pytest & React Testing Library test suites, API performance & rate limiting, Docker + Docker Compose + GitHub Actions CI/CD + Cloud deployment guides. |
