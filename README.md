# PillSync – Intelligent Medication Reminder and Medication Tracking Platform

## 🎥 Project Demo

[▶ Watch PillSync Demo](PillSync-Demo.mp4)

## 1. Project Overview

PillSync is a full-stack medication management platform designed to help patients organize their prescriptions, manage medication schedules, track dosage adherence, and monitor medicine inventory.

The platform provides dedicated experiences for patients, caregivers, and administrators. It integrates medication management, smart reminders, prescription OCR, refill prediction, adherence tracking, analytics, and notification services into a single web application.

PillSync aims to simplify medication management through an organized, user-friendly, and accessible digital platform.

## 2. Key Features

### 2.1 Role-Based Authentication
- Separate patient, caregiver, and administrator roles.
- Secure user registration and login.
- JWT-based authentication.
- Role-based access restrictions.
- Protected application pages.

### 2.2 Medication Management
- Add, view, update, and delete medicine records.
- Store medicine names and dosage information.
- Maintain medicine inventory information.
- Monitor medicine expiry details.

### 2.3 Medication Scheduling
- Create and manage medication schedules.
- Configure daily, weekly, and monthly schedules.
- Manage scheduled medication times.
- Organize medication routines.

### 2.4 Dose Tracking
- Track scheduled medication doses.
- Record doses as Taken, Missed, or Snoozed.
- View medication history.
- Display dose summaries and adherence information.

### 2.5 Smart Notifications and Reminders
- Manage in-app notifications.
- Support browser push notifications through Firebase Cloud Messaging.
- Generate medication reminders using background scheduling.
- Track notification delivery information.

### 2.6 Caregiver Monitoring
- Support caregiver and patient associations.
- Allow caregivers to monitor associated patients.
- View medication activity and monitoring information.
- Support caregiver-related management functionality.

### 2.7 Prescription OCR
- Upload prescription or medicine images.
- Extract text using Optical Character Recognition.
- Assist with prescription information recognition.

### 2.8 Refill Prediction
- Monitor available medicine stock.
- Estimate remaining medicine availability.
- Identify potential medicine refill requirements.
- Support inventory monitoring.

### 2.9 Analytics Dashboard
- Display medication activity.
- Track dose adherence and medication history.
- Display missed and completed dose summaries.
- Present medication statistics through graphical visualizations.

### 2.10 Calendar Management
- Display medication schedules in a calendar.
- Manage calendar reminders.
- View medication activities by date.
- Organize scheduled medication activities.

### 2.11 Administration Dashboard
- View platform user statistics.
- Manage patient, caregiver, and administrator accounts.
- Search and view user information.
- Activate or deactivate user accounts.
- Review administrative audit logs.

## 3. Technology Stack

### 3.1 Frontend

| Technology | Purpose |
|---|---|
| React.js | Frontend application development |
| JavaScript | Application functionality |
| JSX | React component structure |
| Vite | Development server and build tooling |
| HTML5 | Web page structure |
| CSS3 | Application styling |
| Axios | Backend API communication |
| React Router DOM | Application navigation |
| React Context API | Authentication state management |
| Recharts | Dashboard charts and analytics |
| Lucide React | User interface icons |

### 3.2 Backend

| Technology | Purpose |
|---|---|
| Python | Backend programming |
| FastAPI | REST API development |
| Uvicorn | ASGI application server |
| SQLAlchemy | Database ORM |
| Pydantic | Request validation and schemas |
| JWT | Authentication tokens |
| APScheduler | Background reminder scheduling |
| Firebase Admin SDK | Push notification integration |

### 3.3 Database

- PostgreSQL
- SQLAlchemy ORM
- Relational database models
- Environment-based database configuration

### 3.4 OCR and Notification Technologies

- Tesseract OCR for prescription text extraction.
- Firebase Cloud Messaging for browser push notifications.
- APScheduler for background reminder processing.

### 3.5 Development Tools

- Visual Studio Code
- Git
- GitHub
- Python virtual environment
- Node.js and npm
- PostgreSQL

## 4. Project Architecture and Structure

PillSync follows a full-stack architecture consisting of a React frontend and a Python FastAPI backend.

### Complete Project Structure

```text
Pillsync-project/
│
├── backend/
│   │
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── database.py
│   │   ├── auth.py
│   │   ├── profiles.py
│   │   ├── medicines.py
│   │   ├── schedules.py
│   │   ├── doses.py
│   │   ├── notifications.py
│   │   ├── caregiver.py
│   │   ├── admin.py
│   │   ├── analytics.py
│   │   ├── calendar.py
│   │   ├── calendar_reminders.py
│   │   ├── ocr.py
│   │   ├── refill_prediction.py
│   │   ├── scheduler.py
│   │   ├── firebase_service.py
│   │   └── check_databases.py
│   │
│   ├── cleanup_outdated_doses.py
│   ├── test_firebase.py
│   ├── requirements.txt
│   └── .gitignore
│
├── frontend/
│   │
│   ├── public/
│   │   ├── favicon.svg
│   │   ├── icons.svg
│   │   └── firebase-messaging-sw.js
│   │
│   ├── src/
│   │   │
│   │   ├── assets/
│   │   │   ├── hero.png
│   │   │   ├── react.svg
│   │   │   └── vite.svg
│   │   │
│   │   ├── components/
│   │   │   ├── DashboardLayout.jsx
│   │   │   └── DashboardLayout.css
│   │   │
│   │   ├── context/
│   │   │   └── AuthContext.jsx
│   │   │
│   │   ├── pages/
│   │   │   ├── AdminDashboard.jsx
│   │   │   ├── AdminDashboard.css
│   │   │   ├── Analytics.jsx
│   │   │   ├── Analytics.css
│   │   │   ├── Calendar.jsx
│   │   │   ├── Calendar.css
│   │   │   ├── CaregiverDashboard.jsx
│   │   │   ├── CaregiverDashboard.css
│   │   │   ├── Caregivers.jsx
│   │   │   ├── Caregivers.css
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Dashboard.css
│   │   │   ├── DoseTracking.jsx
│   │   │   ├── DoseTracking.css
│   │   │   ├── Login.jsx
│   │   │   ├── Login.css
│   │   │   ├── Register.jsx
│   │   │   ├── Register.css
│   │   │   ├── Medicines.jsx
│   │   │   ├── Medicines.css
│   │   │   ├── Schedules.jsx
│   │   │   ├── Schedules.css
│   │   │   ├── Notifications.jsx
│   │   │   ├── Notifications.css
│   │   │   ├── PrescriptionOCR.jsx
│   │   │   ├── PrescriptionOCR.css
│   │   │   ├── RefillPrediction.jsx
│   │   │   ├── RefillPrediction.css
│   │   │   ├── Profile.jsx
│   │   │   ├── Profile.css
│   │   │   ├── Settings.jsx
│   │   │   └── Settings.css
│   │   │
│   │   ├── services/
│   │   │   └── api.js
│   │   │
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── firebase.js
│   │   ├── index.css
│   │   └── main.jsx
│   │
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── vite.config.js
│   ├── eslint.config.js
│   └── .gitignore
│
├── .gitignore
└── README.md
```

### 4.1 Backend Responsibilities

The backend handles:

- User authentication and authorization.
- Database models and application data.
- Medicine and schedule management.
- Dose tracking and medication reminders.
- Caregiver and administrator functionality.
- Notifications and Firebase integration.
- Prescription OCR processing.
- Refill prediction and analytics.
- Calendar and reminder management.

### 4.2 Frontend Responsibilities

The frontend provides:

- Login and registration interfaces.
- Patient dashboard.
- Caregiver dashboard.
- Administrator dashboard.
- Medicine and schedule management.
- Dose tracking and notifications.
- Prescription OCR interface.
- Refill prediction interface.
- Calendar and analytics pages.
- Profile and settings pages.
- Communication with backend APIs.

## 5. Local Development Setup

### 5.1 Prerequisites

Install the following tools:

- Python 3.10 or later.
- Node.js and npm.
- PostgreSQL.
- Git.
- Visual Studio Code.
- Tesseract OCR, if OCR processing is required.

### 5.2 Clone the Repository

```bash
git clone https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform.git

cd AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform
```

### 5.3 Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create a Python virtual environment:

```bash
python -m venv .venv
```

Activate the environment on Windows:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install backend dependencies:

```bash
pip install -r requirements.txt
```

Configure the required environment variables in a local `.env` file.

Start the FastAPI development server:

```bash
python -m uvicorn app.main:app --reload
```

Backend application:

`http://127.0.0.1:8000`

### 5.4 Frontend Setup

Open a second terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install frontend dependencies:

```bash
npm install
```

Configure the frontend environment variables as required.

Start the Vite development server:

```bash
npm run dev
```

Frontend application:

`http://localhost:5173`

The React frontend communicates with the FastAPI backend using the configured API base URL.

## 6. Database Configuration

PillSync uses PostgreSQL for database storage.

The database connection is configured through the `DATABASE_URL` environment variable.

Example configuration:

```env
DATABASE_URL=postgresql+psycopg2://USERNAME:PASSWORD@HOST:5432/DATABASE_NAME
```

Replace the example values with the appropriate database connection details.

The database stores application information related to:

- User accounts and roles.
- User profiles.
- Medicines and inventory.
- Medication schedules.
- Dose tracking.
- Notifications.
- Caregiver associations.
- Calendar reminders.
- Administrative audit logs.

## 7. Environment Configuration

The application uses environment variables to manage configuration and sensitive settings.

| Variable | Purpose |
|---|---|
| DATABASE_URL | Database connection string |
| SECRET_KEY | Authentication signing secret |
| FRONTEND_URL | Frontend application URL |
| CORS_ORIGINS | Allowed frontend origins |
| VITE_API_BASE_URL | Frontend backend API URL |
| VITE_FIREBASE_VAPID_KEY | Firebase browser push notification configuration |

Additional Firebase configuration variables may be required depending on the application setup.

Never commit real database passwords, authentication secrets, Firebase service-account credentials, or private API keys to GitHub.

## 8. API Overview

The FastAPI backend organizes its functionality into separate application modules.

| Module | Functionality |
|---|---|
| Authentication | User registration and login |
| Profiles | User profile management |
| Medicines | Medicine management |
| Schedules | Medication scheduling |
| Doses | Dose tracking and status management |
| Notifications | In-app notifications |
| Caregiver | Caregiver and patient management |
| Analytics | Medication and adherence analytics |
| Calendar | Calendar management |
| Calendar Reminders | Calendar-based reminders |
| OCR | Prescription text recognition |
| Refill Prediction | Medicine stock and refill estimation |
| Administration | User administration and audit logs |

The backend uses REST API endpoints for communication with the frontend.

## 9. Application Workflow

1. Users register or log in to the PillSync application.
2. The system provides access according to the assigned user role.
3. Patients manage their medicines and medication schedules.
4. Scheduled doses are generated and tracked.
5. Reminder and notification services support medication awareness.
6. Patients can review their medication activity and adherence information.
7. Caregivers can monitor their associated patients.
8. Administrators manage platform users and review administrative information.
9. OCR and refill prediction provide additional medication management functionality.

## 10. Deployment

PillSync is designed to support cloud-based deployment.

The application can be deployed using separate frontend, backend, and database services.

Possible deployment architecture:

| Component | Deployment Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | Render PostgreSQL |

Deployment requires:

- Configuring production environment variables.
- Connecting the backend to the production database.
- Configuring the frontend API URL.
- Setting appropriate CORS origins.
- Configuring Firebase notification settings if push notifications are required.
- Keeping all private credentials secure.

The application must be configured and deployed before a public production URL can be provided.

## 11. Security

PillSync incorporates security-related application features, including:

- JWT-based authentication.
- Password hashing.
- Role-based access control.
- Protected application routes.
- Environment-based configuration.
- Configurable CORS settings.
- Separation of frontend and backend services.

Private credentials and database connection details should never be included in the public repository.

## 12. Future Enhancements

Potential future improvements include:

- Enhanced prescription recognition.
- Advanced medication analytics and reporting.
- Improved caregiver monitoring.
- Additional notification delivery options.
- Expanded medication inventory features.
- Enhanced deployment and production monitoring.

## 13. Project Objective

The main objective of PillSync is to provide an integrated digital platform for medication organization, reminder management, dose tracking, adherence monitoring, caregiver support, and medicine inventory management.

By bringing these functionalities together, PillSync aims to make medication management more organized and convenient.

## 14. License

This project is developed for academic and educational purposes.

Refer to the repository for licensing information.