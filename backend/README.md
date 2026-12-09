# PillSync Backend Service (Node.js & Express)

Official REST API backend for the PillSync Medication Management Platform.
Compliant with **PillSync MVP Requirements & Technical Specification v1.0**.

---

## Features
- **Authentication & RBAC:** JWT authentication with Bcrypt password hashing. Role-based access control for `patient`, `caregiver`, and `admin`. Public registration is strictly restricted from administrative role creation.
- **Medicine CRUD & Inventory:** Complete manual medicine management with active, completed, and archived status lifecycle.
- **Prescription OCR & Confirmation:** Handles multipart file uploads, forwards to the Python FastAPI OCR service, preserves unverified status, and requires mandatory user confirmation before schedule activation.
- **Dose Scheduling & Adherence:** Timezone-aware dosage scheduling (daily, multi-times-per-day). Check-offs for Taken (with automatic stock decrement), Missed, and Snoozed. Calculates transparent adherence: `(taken / totalEligible) * 100`.
- **Refill Forecasting:** Rule-based remaining days calculation: `Remaining Days = Current Stock / Daily Consumption`.
- **Caregiver Oversight:** Read-only access management under explicit patient consent.
- **Admin Console:** User lifecycle controls (active/inactive), caregiver assignment matrix, system audit logging, and platform metrics.
- **Scheduled Background Jobs:** 5-minute cron checking overdue doses and low stock.
- **Database Flexibility:** Automatically connects to MongoDB; seamlessly falls back to embedded persistent storage (`data/db.json`) if MongoDB is unavailable in development.

---

## API Endpoints (Section 8.3)

### Authentication
- `POST /api/auth/register` - Register Patient or Caregiver
- `POST /api/auth/login` - Authenticate with email and password
- `POST /api/auth/logout` - Invalidate session
- `GET  /api/auth/me` - Get current authenticated user profile
- `PATCH /api/patients/me` - Update profile information

### Medicines
- `GET    /api/medicines` - Get all medicines for current patient
- `GET    /api/medicines/:id` - Get medicine details
- `POST   /api/medicines` - Create medicine and generate schedule
- `PATCH  /api/medicines/:id` - Update medicine parameters
- `DELETE /api/medicines/:id` - Archive medicine record
- `PATCH  /api/medicines/:id/stock` - Adjust current stock quantity
- `GET    /api/medicines/:id/refill-estimate` - Refill estimate for specific medicine

### Prescriptions & OCR
- `POST /api/prescriptions/upload` - Upload prescription image for OCR extraction
- `GET  /api/prescriptions` - List patient prescription records
- `GET  /api/prescriptions/:id` - Retrieve individual prescription record
- `POST /api/prescriptions/:id/process` - Trigger OCR re-extraction on prescription
- `POST /api/prescriptions/:id/confirm` - User confirmation of extracted fields to activate medicine

### Schedules & Doses
- `GET   /api/schedules` - Get patient medication schedules
- `POST  /api/schedules` - Create custom medication schedule
- `PATCH /api/schedules/:id` - Update medication schedule
- `GET   /api/schedules/today` - Today's dose occurrences enriched with medicine details
- `POST  /api/doses/:id/taken` - Mark dose as taken (auto-decrements stock)
- `POST  /api/doses/:id/missed` - Mark dose as missed with optional clinical note
- `POST  /api/doses/:id/snooze` - Defer dose reminder for N minutes
- `GET   /api/doses/history` - Historical dose log

### Refills
- `GET /api/refills` - Remaining days and run-out projections

### Caregiver Access
- `GET  /api/caregiver/invitations` - List active & pending delegations
- `POST /api/caregiver/invitations` - Patient invites caregiver
- `POST /api/caregiver/invitations/:id/accept` - Caregiver accepts authorization invitation
- `POST /api/caregiver/invitations/:id/revoke` - Patient revokes caregiver access
- `GET  /api/caregiver/patients` - Caregiver views authorized patients
- `GET  /api/caregiver/patients/:patientId/medications` - Read-only view of patient medicines
- `GET  /api/caregiver/patients/:patientId/adherence` - Read-only view of patient adherence statistics

### Admin Console
- `GET   /api/admin/overview` - System metrics and account totals
- `GET   /api/admin/users` - Directory of all users
- `GET   /api/admin/users/:id` - Individual user profile inspection
- `PATCH /api/admin/users/:id/status` - Toggle user active/inactive status
- `GET   /api/admin/assignments` - Audit caregiver authorizations
- `GET   /api/admin/activity` - Security audit trail
- `GET   /api/admin/reports` - Platform analytics and reports
- `GET   /api/admin/settings` - Platform operational policy parameters
- `PATCH /api/admin/settings` - Update operational thresholds

---

## Seed Demonstration Accounts

| Role | Email | Password | Details |
|------|-------|----------|---------|
| **Patient** | `patient@pillsync.gov.in` | `Password123!` | Rajesh Kumar (Hypertension & Diabetes management) |
| **Caregiver** | `caregiver@pillsync.gov.in` | `Password123!` | Sunita Sharma (Authorized read-only caregiver) |
| **Admin** | `admin@pillsync.gov.in` | `Password123!` | Dr. V. Swaminathan (National Health Authority Official) |

---

## Running the Backend

```bash
# 1. Install dependencies
npm install

# 2. Seed initial demonstration accounts
npm run seed

# 3. Start development server
npm run dev
# or
npm start
```
Default URL: `http://localhost:5000`
Health check: `http://localhost:5000/health`
