PILLSYNC



PROJECT

\-------

AI-Driven Medication Recognition and Personalized Reminder Platform

Short name: PillSync



Production frontend:

https://pillsync-roan.vercel.app



Backend API:

https://pillsync-backend-8h67.onrender.com



GitHub repository:

https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform



Active development branch:

madugonde-yashwanth-kumar-ai-driven-medication-recognition-and-personalized-reminder-platform



Author:

Madugonde Yashwanth Kumar

B.Tech — Computer Science and Engineering (Data Science)

CMR Institute of Technology



1\. PROJECT OVERVIEW

\-------------------

PillSync is an AI-driven medication recognition and personalized reminder platform.

It is designed to help patients manage medication schedules and help caregivers

support medication adherence. The platform includes separate Patient, Caregiver,

and Admin experiences.



Core goals:

\- Make medication information easier to capture using OCR.

\- Organize medication schedules and reminders.

\- Help patients track medication status.

\- Support caregiver visibility and administration workflows.

\- Provide a web-based application accessible through a production URL.



2\. APPLICATION PORTALS

\----------------------

PATIENT PORTAL

\- Patient authentication and dashboard.

\- Medication management and schedule viewing.

\- Medication image/OCR workflow.

\- Reminder viewing and medication status actions.

\- Notification opt-in and device registration.

\- Google Calendar integration where configured.



CAREGIVER PORTAL

\- Caregiver authentication and dashboard.

\- Caregiver verification workflow.

\- Patient-support and caregiver-facing features available in the app.



ADMIN PORTAL

\- Admin authentication and dashboard.

\- Administrative verification and management features.

\- Role-based access to admin functionality.



Note: The exact actions shown in each portal depend on the deployed application

and the signed-in account's role and permissions.



3\. MAIN FEATURES

\----------------

\- Role-based Patient, Caregiver, and Admin portals.

\- Authentication using email/password.

\- Google Sign-In integration.

\- Medication image recognition using OCR.

\- Medication schedules and reminder management.

\- Reminder status handling, including pending/taken/missed/snoozed states

&#x20; where supported by the backend.

\- Browser notification permission and Firebase Cloud Messaging integration.

\- Google Calendar OAuth integration and calendar event support.

\- PostgreSQL database hosted with Neon for the production deployment.

\- React frontend hosted on Vercel.

\- FastAPI backend deployment configuration.



4\. TECHNOLOGY STACK

\-------------------

Frontend:

\- React

\- Vite

\- JavaScript

\- HTML and CSS

\- Axios

\- React Router

\- Lucide React



Backend:

\- Python

\- FastAPI

\- Pydantic / application configuration

\- SQLAlchemy / database integration as used by the project

\- OCR processing with Tesseract and Python imaging libraries



Database and hosting:

\- PostgreSQL

\- Neon

\- Vercel (frontend and configured application routing)

\- Render (backend fallback/deployment service)



Integrations:

\- Google Sign-In

\- Google Calendar

\- Firebase Cloud Messaging



Development tools:

\- Visual Studio Code

\- Windows PowerShell

\- Git and GitHub

\- Python virtual environment

\- Node.js and npm



5\. HIGH-LEVEL ARCHITECTURE

\--------------------------

&#x20;                        +----------------------+

&#x20;                        |      End User        |

&#x20;                        | Patient/Caregiver/   |

&#x20;                        |        Admin         |

&#x20;                        +----------+-----------+

&#x20;                                   |

&#x20;                                   v

&#x20;                        +----------------------+

&#x20;                        | React + Vite         |

&#x20;                        | Web Application      |

&#x20;                        | Vercel Production    |

&#x20;                        +----------+-----------+

&#x20;                                   |

&#x20;                                   v

&#x20;                        +----------------------+

&#x20;                        | FastAPI Backend      |

&#x20;                        | REST API             |

&#x20;                        +----+------------+----+

&#x20;                             |            |

&#x20;                 +-----------+            +----------------+

&#x20;                 |                                         |

&#x20;                 v                                         v

&#x20;       +--------------------+                    +--------------------+

&#x20;       | Neon PostgreSQL    |                    | Integrations       |

&#x20;       | Application data   |                    | Google / Firebase  |

&#x20;       +--------------------+                    +--------------------+

&#x20;                 |

&#x20;                 v

&#x20;       +--------------------+

&#x20;       | Medication and    |

&#x20;       | Reminder Services |

&#x20;       +--------------------+



6\. USER WORKFLOWS

\-----------------

MEDICATION OCR WORKFLOW

1\. Patient opens the medication recognition feature.

2\. Patient selects or uploads a medication image.

3\. Backend validates and processes the image.

4\. OCR extracts readable text from the image.

5\. The application prepares the recognized information for review.

6\. Patient reviews and confirms the medication details before using them.



REMINDER WORKFLOW

1\. A medication schedule is stored for the patient.

2\. Reminder-generation logic evaluates upcoming schedule entries.

3\. Reminder records are made available to the application.

4\. Patient views reminders in the dashboard.

5\. Patient can use the available status actions, such as marking a reminder

&#x20;  taken or snoozing it, when those actions are enabled.



NOTIFICATION WORKFLOW

1\. User opts in to browser notifications.

2\. Browser permission is requested by the frontend.

3\. The frontend registers the device/token with the application.

4\. Firebase Cloud Messaging is used for push delivery when correctly configured.

5\. Delivery depends on browser permission, valid Firebase configuration,

&#x20;  device registration, and the notification execution process.



GOOGLE CALENDAR WORKFLOW

1\. User connects Google Calendar through the OAuth flow.

2\. User grants the requested Google permissions.

3\. The application uses the configured integration to create or manage

&#x20;  supported calendar events.

4\. User can verify the resulting events in Google Calendar.



7\. REPRESENTATIVE REPOSITORY STRUCTURE

\---------------------------------------

AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform/

|

+-- backend/

|   +-- app/

|   |   +-- api/

|   |   +-- core/

|   |   +-- models/

|   |   +-- schemas/

|   |   +-- services/

|   |   +-- main.py

|   +-- requirements.txt

|   +-- Dockerfile

|

+-- frontend/

|   +-- public/

|   +-- src/

|   |   +-- components/

|   |   +-- pages/

|   |   +-- services/

|   |   +-- assets/

|   |   +-- App.jsx

|   |   +-- main.jsx

|   +-- package.json

|   +-- vite.config.js

|

+-- .gitignore

+-- .vercelignore

+-- vercel.json

+-- README.md



This is a representative structure, not a guaranteed exhaustive file listing.

Use the actual repository tree as the source of truth for exact filenames.



8\. LOCAL DEVELOPMENT — WINDOWS

\-------------------------------

Prerequisites:

\- Git

\- Node.js and npm

\- Python 3.12 (the project has been developed/tested with Python 3.12)

\- PostgreSQL database or an appropriate development DATABASE\_URL

\- Tesseract OCR installed if local OCR processing is required



Clone the repository:

&#x20;   git clone https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform.git



Move into the project:

&#x20;   cd AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform



BACKEND SETUP

\-------------

Open PowerShell:

&#x20;   cd backend

&#x20;   py -3.12 -m venv .venv

&#x20;   .\\.venv\\Scripts\\Activate.ps1

&#x20;   python -m pip install --upgrade pip

&#x20;   pip install -r requirements.txt



Configure the backend environment using the variable names required by the

current backend configuration. Do not commit real credentials.



Start the backend using the project's documented entry point. A common

FastAPI development command is:

&#x20;   uvicorn app.main:app --reload



If the project uses a different working directory or startup command, follow

the backend deployment configuration and current source code.



FRONTEND SETUP

\--------------

Open a second PowerShell terminal:

&#x20;   cd frontend

&#x20;   npm install

&#x20;   npm run dev



Vite commonly serves the development frontend at:

&#x20;   http://localhost:5173



The actual port may change if it is already in use.



9\. ENVIRONMENT CONFIGURATION AND SECURITY

\-----------------------------------------

Environment variable names used by deployment/configuration may include:

\- DATABASE\_URL

\- JWT\_SECRET\_KEY

\- CORS\_ORIGINS

\- FRONTEND\_URL

\- FIREBASE\_ENABLED

\- Google OAuth client/configuration values

\- Firebase service-account or web-app configuration values

\- Internal worker authentication secret



IMPORTANT SECURITY RULES:

\- Never publish database passwords, JWT secrets, OAuth client secrets,

&#x20; Firebase private keys, worker secrets, or access tokens.

\- Keep local environment files out of Git.

\- Configure production secrets in the hosting provider's environment settings.

\- Use separate credentials for development and production where possible.

\- Rotate any credential that has accidentally been exposed.

\- Do not paste secrets into README files, screenshots, issue trackers, or logs.

\- Redact OAuth authorization codes, tokens, and sensitive request headers

&#x20; before sharing logs.



The exact required environment variables and formats must be checked against

the current backend configuration and deployment settings.



10\. API AND DOCUMENTATION

\-------------------------

FastAPI commonly exposes interactive API documentation at:

&#x20;   /docs

and alternative ReDoc documentation at:

&#x20;   /redoc



For a local backend, these are commonly:

&#x20;   http://localhost:8000/docs

&#x20;   http://localhost:8000/redoc



For production, use the backend's currently configured public API base URL

and confirm that documentation routes are enabled.



API route names and request schemas can change. Treat the live OpenAPI

documentation and backend source code as authoritative rather than relying

on guessed endpoint lists in this document.



11\. PRODUCTION DEPLOYMENT

\-------------------------

FRONTEND — VERCEL

\- Production frontend: https://pillsync-roan.vercel.app

\- Frontend source directory: frontend

\- Build command used: npm run build

\- Build output directory: dist

\- Vercel project includes routing configuration for the application.



BACKEND — RENDER

\- Backend service: pillsync-backend

\- Backend URL: https://pillsync-backend-8h67.onrender.com

\- Docker-based deployment.

\- Confirm current environment variables and deployment health in the Render

&#x20; dashboard before changing production configuration.



DATABASE — NEON

\- Production PostgreSQL database is connected through DATABASE\_URL.

\- Keep the connection string private.

\- Use Neon dashboard tools to inspect database health and connection settings.



DEPLOYMENT CHECKLIST

\[ ] Frontend production URL loads.

\[ ] Backend health endpoint responds.

\[ ] Frontend can communicate with backend.

\[ ] Database connectivity is healthy.

\[ ] Authentication works for intended roles.

\[ ] Patient portal works.

\[ ] Caregiver portal works.

\[ ] Admin portal works.

\[ ] OCR works with representative images.

\[ ] Google Sign-In works.

\[ ] Google Calendar connection and event flow work.

\[ ] Browser notification permission and device registration are configured.

\[ ] Actual push delivery is separately tested.

\[ ] Scheduled reminder execution is separately tested.

\[ ] No secrets are committed to Git.



12\. TESTING

\------------

Recommended checks:

\- Backend unit and integration tests.

\- Frontend production build.

\- Authentication tests for each role.

\- Role/permission boundary tests.

\- OCR tests with clear, rotated, low-light, and noisy images.

\- Reminder creation and status-transition tests.

\- Notification permission and token-registration checks.

\- Calendar OAuth and event-creation checks.

\- Production smoke tests after deployment.



Do not treat a successful build as proof that every external integration

or scheduled background process has delivered successfully. Test those

behaviors independently and record the result.



13\. TROUBLESHOOTING

\-------------------

FRONTEND DOES NOT LOAD

\- Check Vercel deployment status and build logs.

\- Confirm the production URL.

\- Confirm the latest deployment is serving the expected branch/commit.

\- Check browser console errors.



API REQUEST FAILURES

\- Check backend health and runtime logs.

\- Verify frontend API base URL and Vercel routing.

\- Verify CORS\_ORIGINS and FRONTEND\_URL.

\- Confirm the backend and frontend use compatible environment settings.



DATABASE CONNECTION FAILURE

\- Verify DATABASE\_URL in the hosting dashboard.

\- Confirm the Neon database is active.

\- Check connection limits and network/runtime logs.

\- Never share the connection string publicly.



OCR FAILURE

\- Confirm Tesseract is installed in the runtime environment.

\- Confirm the configured Tesseract executable path is valid where required.

\- Check image type, size, and processing limits.

\- Test with a clear image and inspect redacted diagnostic logs.

\- Do not log or expose unnecessary personal medication information.



GOOGLE SIGN-IN OR CALENDAR FAILURE

\- Verify OAuth client configuration and authorized redirect URIs.

\- Confirm the correct frontend/backend origins.

\- Check OAuth consent and requested scopes.

\- Never share authorization codes, access tokens, or client secrets.



PUSH NOTIFICATION FAILURE

\- Confirm browser permission is granted.

\- Confirm Firebase web configuration is correct.

\- Confirm the device registration/token request succeeds.

\- Confirm server-side Firebase credentials and delivery logic are configured.

\- Test actual delivery separately from successful token registration.



14\. GIT WORKFLOW

\----------------

Check current branch:

&#x20;   git branch --show-current



Check working tree:

&#x20;   git status -sb



Review changes:

&#x20;   git diff --stat

&#x20;   git diff --check



Stage only intended files. Avoid:

&#x20;   git add .



Example for README-only changes:

&#x20;   git add README.md

&#x20;   git diff --cached --check

&#x20;   git diff --cached --stat

&#x20;   git commit -m "Add comprehensive PillSync project documentation"

&#x20;   git push origin madugonde-yashwanth-kumar-ai-driven-medication-recognition-and-personalized-reminder-platform



Always inspect staged filenames before committing. Do not commit backup files,

temporary diagnostics, local secrets, generated artifacts, or unrelated files.



15\. PROJECT STATUS SNAPSHOT

\---------------------------

The project has a deployed Vercel frontend and configured backend/database

integration. Patient, Caregiver, and Admin portal workflows, OCR, Google

Sign-In, and Google Calendar integration have been reported working by the

developer during project testing.



Firebase push delivery and scheduled reminder execution were marked as

accepted for the current milestone with a plan to revisit checks. Do not

interpret that milestone decision as independent proof of end-to-end push

delivery or scheduled worker execution unless those tests are subsequently

performed and recorded.



Production frontend:

https://pillsync-roan.vercel.app



Backend service:

https://pillsync-backend-8h67.onrender.com



GitHub repository:

https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform



16\. USEFUL LINKS

\----------------

Live application:

https://pillsync-roan.vercel.app



GitHub repository:

https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform



Vercel:

https://vercel.com/



Render:

https://render.com/



Neon:

https://neon.tech/



FastAPI documentation:

https://fastapi.tiangolo.com/



React documentation:

https://react.dev/



Vite documentation:

https://vite.dev/



Firebase documentation:

https://firebase.google.com/docs



Google Calendar API:

https://developers.google.com/workspace/calendar/api/guides/overview



Tesseract OCR:

https://github.com/tesseract-ocr/tesseract



17\. ARCHITECTURE DIAGRAM — REQUEST FLOW

\---------------------------------------

&#x20;   Browser

&#x20;      |

&#x20;      v

&#x20;   React UI

&#x20;      |

&#x20;      v

&#x20;   API client

&#x20;      |

&#x20;      v

&#x20;   FastAPI routes

&#x20;      |

&#x20;      +------> Authentication / authorization

&#x20;      |

&#x20;      +------> OCR service

&#x20;      |

&#x20;      +------> Medication and reminder services

&#x20;      |

&#x20;      +------> Google / Firebase integrations

&#x20;      |

&#x20;      v

&#x20;   PostgreSQL (Neon)



18\. IMPORTANT PROJECT NOTES

\---------------------------

\- This document is a project overview and setup guide, not a substitute for

&#x20; the source code or provider dashboards.

\- Verify exact route names, schemas, and environment-variable requirements

&#x20; against the current code before publishing.

\- Do not include private user data or real medication records in screenshots.

\- Do not expose production secrets.

\- Keep deployment and Git changes deliberate and reviewable.

\- Do not run production reminder jobs or send real notifications merely as

&#x20; a diagnostic without an explicit operational decision.
