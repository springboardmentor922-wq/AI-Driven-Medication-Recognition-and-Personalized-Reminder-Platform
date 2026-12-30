# PillSync Milestone 1 audit

This audit compares the project with the task areas in `PillSync MILESTONE-1.pdf`. It records the repository state and available verification; it does not claim external deliverables that need owner access.

| Milestone task area | Status | Evidence / remaining work |
| --- | --- | --- |
| Requirements, workflows, and project structure | Complete | Requirements and identity, patient, caregiver, and admin workflows are documented in `docs/requirements.md` and `docs/workflows.md`. |
| Database schema and ER diagram | Complete | SQLAlchemy models, relational design, and the ER diagram are present in `backend/models/`, `docs/database-design.md`, and `docs/ER-diagram.md`. |
| Figma wireframes | Partially complete | `docs/wireframes.md` specifies screens and states. A shareable Figma file is not present and requires the owner to supply or create the project/link. |
| React frontend | Complete | Existing Vite/React application includes role-aware routes and patient, caregiver, and admin workflows; `npm run build` passed. |
| Python backend and REST API | Complete | FastAPI routes and SQLAlchemy persistence cover authentication, profiles, medication schedules/history/reports, dose actions, assignments, and caregiver monitoring. |
| PostgreSQL and schema migrations | Partially complete | PostgreSQL configuration and a reviewed initial Alembic migration are now present; SQLite upgrade/downgrade and PostgreSQL offline SQL generation passed. PostgreSQL runtime migration remains unverified because PostgreSQL/Docker tooling is unavailable in this environment. |
| Authentication | Complete | Registration, login, JWT authentication, logout revocation, and uniform invalid-login responses are implemented. |
| Role-based access control | Complete | Patient, caregiver, and admin endpoints enforce roles; caregiver patient endpoints also enforce active assignments. |
| Profiles and admin management | Complete | Patient/caregiver profile management, account role/status management, caregiver assignment/removal, and admin audit events are implemented. |
| Frontend/backend integration | Complete | The existing UI uses the API for authentication and medication, assignment, schedule, history, and reporting data. |
| Testing and API testing artifact | Complete | Backend integration suite passed (13 tests). Postman collection JSON validated; import `postman/PillSync.postman_collection.json`, set local admin credentials and unique test emails, then run its requests. Postman itself was not executed in this environment. |
| GitHub collaboration and submission | Blocked | This workspace is not a Git repository and has no configured remote. Owner must provide repository/collaborator access before GitHub submission work can be done. |

## Verification notes

- Alembic initial migration upgrade and downgrade passed against a disposable SQLite database; the migration seeded all three built-in roles.
- PostgreSQL-dialect offline migration SQL generation passed; no PostgreSQL server was available for a live migration test.
- `python -m pytest backend/tests -q`: 13 passed.
- `npm run build` in `frontend/`: passed.
- Postman collection JSON validation passed; live Postman execution was not performed.
- No actual Figma artifact or GitHub submission is claimed.
- In-app/browser reminders require the patient app to remain open; background/browser-closed push is not implemented.
