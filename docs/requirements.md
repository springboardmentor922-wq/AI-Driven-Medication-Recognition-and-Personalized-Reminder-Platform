# PillSync — Application Requirements

## Goal and scope
Provide role-based identity and profiles, patient-entered medication management, dose tracking, caregiver monitoring, admin assignments, and adherence reporting through a responsive React/FastAPI integration.

### In scope
- Public registration for **patient** and **caregiver** roles only; login and logout; authenticated-user details.
- Secure password hashing, signed JWT access tokens, server-side authorization, and logout token revocation.
- Patient profile creation/read/update; patient health-condition list and maintenance as basic profile data.
- Caregiver profile creation/read/update and assigned-patient list. A caregiver can read only patients currently assigned to them.
- Patient-entered medication instructions, generated daily schedules, dose confirmation and snooze, medication history, adherence reports, and stock/refill tracking.
- Scan & add accepts prescription PDFs, Word DOC/DOCX files, and PNG/JPEG/WebP images. It extracts details in the browser and asks the patient only for required details missing from the file before confirming the read-only summary. It does not guess medication instructions.
- In-app/browser reminders while the patient application is open, plus optional permission-gated Firebase Cloud Messaging (FCM) delivery through a registered patient device.
- Admin user/role management, account activation, caregiver assignment creation/removal, and auditable management actions.
- PostgreSQL persistence, request validation, responsive pages, and integration tests for critical access and data flows.
- Documentation: architecture, healthcare workflows, relational design/ERD, Figma-ready wireframe specifications, and run/test guide.

### Not currently implemented
- AI refill prediction.

Browser reminders rely on polling in an open patient application. When Firebase is configured, a server-side scheduler sends background web-push messages to patient-owned devices and records per-dose/device delivery attempts to prevent duplicate reminders. Delivery remains subject to browser, operating-system, network, and Firebase availability. The scheduler requires the API process to be running.

## Roles and permissions
| Capability | Patient | Caregiver | Admin |
|---|---:|---:|---:|
| Register publicly | Yes | Yes | No |
| Read/update own profile | Patient profile | Caregiver profile | Own account only |
| Read assigned patient profiles | Own profile only | Yes, current assignments only | Yes, management purpose |
| List/manage accounts | No | No | Yes |
| Create/update caregiver assignments | No | No | Yes |
| Remove caregiver assignments | No | No | Yes |
| Manage account roles | No | No | Yes |
| View management audit activity | No | No | Yes |

Role checks must be enforced by FastAPI on every protected operation; frontend route guards are only a navigation/UI convenience. Reject attempts to change role through public registration or profile APIs.

## Functional acceptance criteria
1. Patient and caregiver signup validate fields, normalize email, reject a duplicate email (HTTP 409), hash the password, and create the matching role profile in one transaction.
2. Admin privilege cannot be requested through public signup. Initial admin provisioning is a controlled operator-only command, never an exposed public endpoint.
3. Login verifies the stored password hash and returns a signed, expiring JWT. Invalid credentials do not reveal whether the email exists.
4. Protected endpoints reject missing, expired, malformed, or revoked tokens. Logout revokes the presented token; `/auth/me` returns the authenticated account and role.
5. Patients can only read/update their own patient profile and condition records. Caregivers can list and read patients only through active assignments.
6. Admin operations require the admin role, validate referenced records, prevent duplicate assignments, and record management activity.
7. Updates persist and are returned by subsequent reads. Account deactivation blocks future authentication and protected requests.
8. UI provides landing, registration, login, patient/caregiver/admin dashboards, patient/caregiver profiles, admin user management, and caregiver assignment screens; includes loading, empty, validation, and error states.
9. Patients can add, view, update, and archive medicines; create multiple daily dose times; record taken, missed, or snoozed doses; and filter history by day, week, or month. Dose responses are retained and taken times are recorded.
10. Patients can register and remove their own FCM device tokens; unauthorized roles cannot manage notification devices or patient medication data.
11. The scheduler delivers each due and snoozed FCM reminder at most once per device and dose trigger, and a patient can send a test notification from Settings.
12. API integration and tests demonstrate medication creation, scheduled dose confirmation, stock updates, caregiver-visible history/reports, assignment removal, authentication, and authorization boundaries.

## Data/privacy constraints
Collect only fields required for the assignment. Treat condition descriptions and contact details as sensitive personal data: do not log passwords, tokens, or health-condition text; restrict them to authorized profile endpoints; use HTTPS in deployment and environment-based secrets. The app is not a substitute for clinical advice or an emergency service.

## Delivery sequence
1. Requirements, architecture, project layout, schema, ERD, wireframe specification.
2. Frontend shell and design system.
3. FastAPI/PostgreSQL models and health check.
4. Authentication, role enforcement, and admin bootstrap.
5. Profiles, conditions, assignments, and admin workflows.
6. Frontend/API integration, tests, security review, and README run instructions.

