# PillSync — AI-Driven Medication Recognition & Personalized Reminder Platform

<p align="center">
  <strong>Intelligent medication management, personalized reminders, and connected care.</strong>
</p>

<p align="center">
  <a href="https://pill-sync-hazel.vercel.app/">Live Application</a> •
  <a href="https://github.com/Shivamstar394/PillSync">Source Code</a> •
  <a href="[#demo-video](https://youtu.be/mEjiP3DoAlo)">Demo Video</a>
</p>

---

## 1. Project Overview

**PillSync** is an AI-driven medication management and personalized reminder platform designed to help individuals manage their medication schedules, monitor adherence, track medicine inventory, and stay connected with caregivers.

The platform combines AI-assisted medicine recognition, medication scheduling, automated notification workflows, stock monitoring, and Google Calendar integration in a centralized application.

PillSync provides dedicated experiences for patients, caregivers, and administrators through role-based access control and a responsive user interface.

### Live Application

**Deployed URL:** https://pill-sync-hazel.vercel.app/

The application is deployed using Vercel for the frontend and Render for the backend, with PostgreSQL for persistent data storage.

> The application is deployed using free-tier hosting services. Availability and background-processing behavior may therefore be subject to the limitations of those services.

---

## 2. Key Features

### Patient Module
- Secure registration and login using email and password.
- Google Sign-In integration.
- Medication management and medicine information.
- AI-assisted medicine recognition and OCR-based extraction.
- Personalized medication schedules.
- Daily medication reminders and adherence tracking.
- Dose status management, including taken, skipped, and snoozed doses.
- Medicine inventory and stock monitoring.
- Refill reminders and stock transaction tracking.
- Google Calendar integration for medication schedules.
- Notification center for medication-related updates.

### Caregiver Module
- Dedicated caregiver dashboard.
- Patient-caregiver assignment management.
- Monitoring of assigned patients and their medication adherence.
- Visibility into relevant medication schedules and dose activity.
- Caregiver alerts for important medication events.
- Notifications related to assigned patients.

### Administrator Module
- Dedicated administrative dashboard.
- User and role management.
- Patient and caregiver oversight.
- Platform-level monitoring and statistics.
- Notification configuration.
- Administrative activity tracking.
- Platform settings and management controls.

### AI and Intelligent Capabilities
- AI-assisted medicine recognition.
- OCR-based extraction of medicine-related information.
- AI-powered medicine information assistance.
- Personalized medication management workflows.

### Notifications and Integrations
- Firebase Cloud Messaging (FCM) for browser push notifications.
- Email notification integration.
- Google Sign-In using OAuth 2.0.
- Google Calendar authorization and event integration.
- Celery and Redis-based background task infrastructure.

---

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, Vite, JavaScript |
| UI and Styling | CSS, Lucide React |
| Backend | Python, Django, Django REST Framework |
| Database | PostgreSQL |
| Authentication | JWT, Google OAuth 2.0 |
| AI Integration | Google Gemini |
| OCR and Image Processing | Tesseract OCR, OpenCV, Google Cloud Vision integration |
| Push Notifications | Firebase Cloud Messaging, Firebase Admin SDK |
| Background Processing | Celery, Redis |
| Calendar Integration | Google Calendar API |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |
| Version Control | Git and GitHub |

---

## 4. System Architecture

PillSync follows a frontend-backend architecture.

```text
                 PATIENT / CAREGIVER / ADMIN
                            |
                            v
                  React + Vite Frontend
                       (Vercel)
                            |
                            v
                    Django REST API
                       (Render)
                            |
             +--------------+--------------+
             |              |              |
             v              v              v
        PostgreSQL      AI / OCR       Authentication
        Database        Services       and JWT
             |              |              |
             +--------------+--------------+
                            |
             +--------------+--------------+
             |              |              |
             v              v              v
        Firebase       Google Calendar   Celery
        Messaging      Integration       + Redis
```

The frontend communicates with the Django REST API, while the backend manages authentication, business logic, database operations, integrations, and application services.

---

## 5. Application Modules

| Module | Description |
|---|---|
| Authentication | User registration, login, JWT authentication, and Google Sign-In |
| Medicine Management | Medicine records and medicine information |
| Medicine Recognition | OCR-assisted medicine data extraction |
| Medication Scheduling | Personalized schedules and scheduled doses |
| Adherence Tracking | Dose status and medication activity |
| Refill Engine | Inventory monitoring and refill management |
| Notifications | Email, push notifications, and in-app notification management |
| Caregiver Management | Patient-caregiver assignments and monitoring |
| Google Calendar | Calendar authorization and medication event integration |
| Admin Dashboard | Platform oversight and configuration |

---

## 6. User Roles and Access

PillSync supports three primary user roles:

- **Patient:** Manages medicines, medication schedules, adherence, and inventory.
- **Caregiver:** Monitors assigned patients and receives relevant medication alerts.
- **Administrator:** Manages platform users, settings, and administrative activities.

Role-based access control is enforced through the backend authentication and authorization layer.

---

## 7. Local Installation and Setup

### Prerequisites

Install the following before running the project locally:

- Python 3.11
- Node.js and npm
- PostgreSQL
- Redis (for background task functionality)
- Git

### Step 1 — Clone the Repository

```bash
git clone https://github.com/Shivamstar394/PillSync.git
cd PillSync
```

### Step 2 — Backend Setup

```bash
cd backend

python -m venv .venv
```

Activate the virtual environment.

**Windows PowerShell:**

```powershell
.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the backend environment variables and PostgreSQL database connection.

Run database migrations:

```bash
python manage.py migrate
```

Start the Django development server:

```bash
python manage.py runserver
```

The local backend API is available at:

```text
http://127.0.0.1:8000/api
```

### Step 3 — Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
```

Create the frontend environment configuration and set the backend API URL:

```env
VITE_API_URL=http://127.0.0.1:8000/api
```

Configure the required Firebase and Google authentication variables.

Start the frontend:

```bash
npm run dev
```

The Vite development server will provide the local frontend URL in the terminal.

---

## 8. Environment Configuration

The application requires environment-specific configuration for its integrations.

### Backend Configuration

Depending on the enabled features, configure:

- Django secret key and debug settings.
- Allowed hosts and CORS/CSRF origins.
- PostgreSQL database connection.
- Firebase service account configuration.
- Google OAuth client ID and client secret.
- Google Calendar redirect URI and encryption key.
- Gemini API key.
- SMTP email credentials.
- Redis connection URL.
- Frontend application URL.

### Frontend Configuration

Configure the relevant Vite environment variables for:

- Backend API URL.
- Firebase project configuration.
- Firebase messaging.
- Google authentication.

**Security note:** Never commit `.env` files, service-account JSON files, API secrets, database credentials, private keys, or OAuth client secrets to a public repository.

Use the hosting provider's environment-variable and secret-file management features for production configuration.

---

## 9. Deployment

PillSync uses the following deployment architecture:

| Component | Hosting Platform |
|---|---|
| Frontend | Vercel |
| Backend API | Render |
| Database | Render PostgreSQL |
| Background Task Infrastructure | Redis and Celery |

### Production URLs

**Frontend:**

https://pill-sync-hazel.vercel.app/

**Backend API:**

https://pillsync-backend-zqga.onrender.com/api

The frontend communicates with the deployed backend through the configured production API URL.

### Free-Tier Deployment Considerations

This project is deployed using free-tier services in accordance with the project deployment requirements.

Free-tier infrastructure may introduce limitations such as:

- Backend service inactivity and cold-start delays.
- Limited database and Redis resources.
- Restricted continuous background-worker execution.
- Delays or interruptions in scheduled background tasks.
- External API quotas and authorization restrictions.

Consequently, notification delivery and background processing may not always be continuous or immediate in the free-tier deployment environment.

These limitations are related to the hosting and service plans and should be considered when evaluating production behavior.

---

## 10. Demo Video

A complete walkthrough of the PillSync application is available below.

**Application Demonstration (5–10 Minutes)**

[![PillSync Application Demonstration](https://img.shields.io/badge/Watch-PillSync%20Demo-blue?style=for-the-badge)](https://youtu.be/mEjiP3DoAlo)

The demonstration covers:

1. Application introduction and login.
2. Patient registration and dashboard.
3. Medicine management and AI-assisted recognition.
4. Medication scheduling and adherence tracking.
5. Refill Engine and inventory management.
6. Notifications and reminder functionality.
7. Google Calendar integration.
8. Caregiver dashboard and patient monitoring.
9. Administrator dashboard and platform management.

---

## 11. Security and Best Practices

- JWT-based authentication for protected API endpoints.
- Role-based authorization for application modules.
- Environment-based configuration for sensitive credentials.
- Secure handling of Google OAuth credentials and tokens.
- Backend validation for incoming API requests.
- Separation of frontend and backend responsibilities.
- Database-backed application data management.

---

## 12. Project Objectives and Outcomes

PillSync aims to simplify medication management through an integrated digital platform.

The project brings together:

- AI-assisted medicine recognition.
- Personalized medication scheduling.
- Medication adherence monitoring.
- Patient and caregiver collaboration.
- Inventory and refill management.
- Notification and calendar integrations.
- Administrative platform management.

The result is a centralized medication management solution designed to improve organization, accessibility, and visibility into medication-related activities.

---

## 13. Author

**Shivam Ramesh Mishra**

MCA Graduate | AI/ML | Python | Generative AI | Full-Stack Development

- **GitHub:** https://github.com/Shivamstar394
- **LinkedIn:** https://www.linkedin.com/in/shivam-mishra-5049ab192

---

## 14. Acknowledgement

This project was developed as part of the Infosys Springboard internship initiative, with the objective of applying software engineering, AI integration, and full-stack development concepts to a practical healthcare technology use case.

---

<p align="center">
  <strong>PillSync — Smarter Medication Management. Better Connected Care.</strong>
</p>

