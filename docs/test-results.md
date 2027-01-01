# Validation report

Executed in the development environment on 2026-12-22.

| Test | Result |
|---|---|
| Backend integration: registration, duplicate email, strong role restriction, login, profile, assignment, cross-patient access prevention, medicine CRUD and archive, schedule creation and overlap rejection, scheduler deduplication, snooze and taken transition, repeated action rejection, stock decrement, analytics, CSV, notifications, prescription isolation, caregiver revocation, user deactivation | PASS |
| Automatic missed-dose and refill notifications with unique event keys | PASS |
| Real Tesseract OCR on a generated printed sample label | PASS |
| Vite React production build | PASS |
| Uvicorn startup and HTTP health endpoint | PASS |
| Vite development server startup on loopback | PASS |
| Visual/browser end-to-end test | NOT RUN — Chromium executable was missing in this environment |
| Live Firebase, SMTP, Twilio delivery | NOT RUN — external credentials required |
| PostgreSQL live connection and Docker deployment | NOT RUN — database/container runtime unavailable |
| Cloud deployment and clinical validation | NOT RUN |

Backend: 3 pytest test cases passed (multiple assertions per test). Framework emitted two dependency deprecation warnings. Frontend: production bundle compiled successfully. These are development checks, not medical reliability certification. Use a local browser to complete the demo workflow and verify your provider integrations.
