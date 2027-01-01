# Architecture and requirement mapping
```mermaid
flowchart LR
 A[React patient, caregiver & admin UI] -->|JWT REST API| B[FastAPI]
 B --> C[(SQLite or PostgreSQL)]
 B --> D[Tesseract OCR]
 E[Background scheduler] --> C
 E --> F[In-app notification inbox]
 E --> G[Optional FCM, SMTP, Twilio]
```
```mermaid
erDiagram
 USERS ||--o{ MEDICINES : owns
 USERS ||--o{ ASSIGNMENTS : caregiver
 USERS ||--o{ ASSIGNMENTS : patient
 MEDICINES ||--o{ SCHEDULES : has
 SCHEDULES ||--o{ DOSES : generates
 USERS ||--o{ DOSES : records
 USERS ||--o{ NOTIFICATIONS : receives
 USERS ||--o{ PRESCRIPTIONS : stores
 USERS ||--o{ DEVICES : registers
 USERS ||--o| PREFERENCES : chooses
```

Roles are constrained in the users table; profiles and health conditions are stored on the user row instead of separate tables. Assignments constrain caregivers to their assigned active patients. Admin can see aggregate data and manage users/assignments but cannot query patient medication APIs. Patients own and update medicines, schedules and prescriptions. Archive instead of hard deletion preserves historical doses. The medicine frequency is represented by schedule times; days use Monday=0 through Sunday=6. Doses have a unique schedule/time pair. Stock is decremented only for a successful Taken transition. Refill calculations use active weekly frequency, normalized into mean units/day; no stock is automatically consumed for missed doses. Only scheduled and recorded doses count toward adherence.

| Milestone | Implementation |
|---|---|
| 1 | Register/login with JWT and password hashing; patient/caregiver/admin permissions; profile; assignment management; SQLite/PostgreSQL adapter; responsive frontend |
| 2 | Medicine CRUD/archival, scheduling, reminders, snooze/taken/missed, durable notifications, optional external providers, history CSV and filters |
| 3 | Tesseract OCR with human review, prescription text storage, stock planning and refill dates, low-stock and missed-dose caregiver alerts, adherence tracking |
| 4 | Dashboards and aggregate analytics, backend integration tests, Vite build, Docker Compose and GitHub Actions workflow, instructions |
| Pending external validation | Actual cloud deployment, live provider delivery, PostgreSQL running integration, clinical safety and compliance, Figma assets, third-party SSO |

No trained ML classifier or external generative AI is claimed. OCR uses a pre-trained OCR engine and refill forecasting is deterministic and explainable.
