# PillSync — Intelligent Medication Management & Adherence Platform

PillSync is a full-stack medication management platform designed to help patients organize prescriptions, manage medication schedules, track dosage adherence, and monitor medicine inventory. It provides dedicated experiences for patients, caregivers, and administrators, with prescription OCR, refill prediction, medication reminders, and analytics.

The platform uses a **React.js frontend** and a **Python FastAPI backend**, with SQLAlchemy for database operations and support for SQLite and PostgreSQL.

## Key Features

- **Role-Based Access Control:** Separate patient, caregiver, and administrator experiences with role-based access restrictions.
- **Medication Management:** Add, update, organize, and manage medicines with dosage information and schedules.
- **Smart Reminders:** Manage upcoming doses and record medication actions such as Taken, Missed, and Snooze.
- **Prescription OCR:** Upload prescription or medicine images and extract relevant medication information using OCR processing.
- **Refill Prediction:** Estimate remaining medicine stock, monitor consumption, and identify upcoming refill requirements.
- **Adherence Tracking:** Track medication history, adherence percentages, missed doses, and consistency.
- **Caregiver Monitoring:** Enable caregivers to monitor associated patients, medication activity, and low-stock alerts.
- **Analytics Dashboards:** Provide role-specific dashboards for medication activity, adherence, and platform operations.
- **Notifications:** Manage in-app notifications and configurable notification integrations.
- **API Performance Monitoring:** Include request-processing time metrics and API rate limiting.

## Technology Stack

### Frontend

- React.js with JavaScript (`.jsx` and `.js`)
- Vite development and build tooling
- HTML5 and CSS3
- Tailwind CSS
- React Context API for authentication and notification state
- Axios for backend API communication
- Recharts for dashboard analytics and visualizations
- React-based role-specific application pages

### Backend

- Python 3.10+
- FastAPI for REST API development
- Uvicorn ASGI server
- SQLAlchemy ORM
- Pydantic for request validation and data schemas
- JWT-based authentication
- Password hashing and authentication utilities
- Role-Based Access Control for patient, caregiver, and administrator roles
- Modular routers and service-layer architecture

### Database

- SQLite for local development
- PostgreSQL for production and containerized deployment
- SQLAlchemy database models and relationships
- Configurable database connection through environment variables

### OCR, Refill Prediction & Processing

- Tesseract OCR for prescription and medicine-image text extraction
- Prescription recognition and processing services
- Medication inventory and stock tracking
- Refill prediction based on medicine availability and consumption
- Adherence-aware medication consumption calculations
- Background reminder and notification processing

### Deployment & Testing

- Docker and Docker Compose
- Nginx for frontend container deployment
- GitHub Actions CI/CD workflow
- Pytest for backend testing
- Vitest and React Testing Library for frontend testing
- Postman collection for API testing

## Architecture & Project Structure

```text
PillSync/
│
├── .github/
│   └── workflows/
│       └── ci-cd.yml
│
├── backend/
│   ├── app/
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   ├── database.py
│   │   │   ├── middleware.py
│   │   │   └── security.py
│   │   │
│   │   ├── models/
│   │   │   └── models.py
│   │   │
│   │   ├── routers/
│   │   │   ├── adherence.py
│   │   │   ├── admin.py
│   │   │   ├── analytics.py
│   │   │   ├── auth.py
│   │   │   ├── calendar.py
│   │   │   ├── medicines.py
│   │   │   ├── notifications.py
│   │   │   ├── ocr.py
│   │   │   ├── refill.py
│   │   │   ├── reminders.py
│   │   │   └── users.py
│   │   │
│   │   ├── schemas/
│   │   ├── services/
│   │   │   ├── access_service.py
│   │   │   ├── adherence_service.py
│   │   │   ├── analytics_service.py
│   │   │   ├── calendar_service.py
│   │   │   ├── google_auth_service.py
│   │   │   ├── notification_service.py
│   │   │   ├── ocr_service.py
│   │   │   ├── refill_engine_service.py
│   │   │   └── reminder_service.py
│   │   │
│   │   ├── seed.py
│   │   └── main.py
│   │
│   ├── tests/
│   │   └── test_pillsync_e2e.py
│   ├── .env.example
│   ├── Dockerfile
│   └── requirements.txt
│
├── frontend/
│   ├── public/
│   │   └── images/
│   ├── src/
│   │   ├── api/
│   │   │   └── client.js
│   │   ├── components/
│   │   │   └── Layout.jsx
│   │   ├── context/
│   │   │   ├── AuthContext.jsx
│   │   │   └── NotificationContext.jsx
│   │   ├── pages/
│   │   │   ├── AdminPage.jsx
│   │   │   ├── AnalyticsPage.jsx
│   │   │   ├── CalendarPage.jsx
│   │   │   ├── CaregiverPage.jsx
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── LoginPage.jsx
│   │   │   ├── MedicationsPage.jsx
│   │   │   ├── OCRScannerPage.jsx
│   │   │   ├── RefillEnginePage.jsx
│   │   │   ├── RemindersPage.jsx
│   │   │   └── SettingsPage.jsx
│   │   ├── test/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   │
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.js
│
├── docs/
│   ├── DATABASE_SCHEMA.md
│   ├── DEPLOYMENT_GUIDE.md
│   ├── MILESTONE_PLAN_AND_SCOPE.md
│   ├── PillSync.postman_collection.json
│   ├── UI_WIREFRAMES.md
│   └── schema.sql
│
├── docker-compose.yml
├── .gitignore
├── LICENSE
└── README.md
```

## Local Development Setup

### Prerequisites

Install the following tools:

- Python 3.10 or later
- Node.js and npm
- Git
- Tesseract OCR, if OCR processing is required locally
- Docker Desktop, if using containerized deployment

### 1. Clone the Repository

```bash
git clone https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform.git

cd AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create a Python virtual environment:

```bash
python -m venv venv
```

Activate it on Windows:

```powershell
.\venv\Scripts\Activate.ps1
```

On Linux or macOS:

```bash
source venv/bin/activate
```

Install the backend dependencies:

```bash
pip install -r requirements.txt
```

Create your local environment configuration:

```powershell
Copy-Item .env.example .env
```

On Linux or macOS:

```bash
cp .env.example .env
```

Configure the required environment variables before running the application.

Start the FastAPI development server:

```bash
uvicorn app.main:app --reload --port 8000
```

Backend API:

```text
http://localhost:8000
```

Interactive API documentation:

```text
http://localhost:8000/docs
```

Alternative API documentation:

```text
http://localhost:8000/redoc
```

### 3. Frontend Setup

Open a second terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install frontend dependencies:

```bash
npm install
```

Start the React development server:

```bash
npm run dev
```

Frontend application:

```text
http://localhost:5173
```

The frontend communicates with the FastAPI backend through its configured API base URL.

### 4. Running Tests

Backend tests:

```bash
cd backend
python -m pytest tests/test_pillsync_e2e.py -v
```

Frontend tests:

```bash
cd frontend
npm test
```

Build the frontend for production:

```bash
npm run build
```

## Database Configuration

PillSync supports SQLite for local development and PostgreSQL for production deployments.

Configure the database connection using the `DATABASE_URL` environment variable.

Example SQLite configuration:

```env
DATABASE_URL=sqlite:///./pillsync.db
```

Example PostgreSQL configuration:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE_NAME
```

The database models support the application's core operations, including user profiles, medications, schedules, adherence records, prescriptions, inventory, refill predictions, notifications, and administrative data.

## Environment Configuration

The backend uses environment variables for application configuration.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Database connection string |
| `SECRET_KEY` | Authentication signing secret |
| `JWT_ALGORITHM` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access-token expiration |
| `FRONTEND_URL` | Frontend application URL |
| `CORS_ORIGINS` | Allowed frontend origins |
| `UPLOAD_DIR` | Uploaded prescription and medicine files |
| `OPENAI_API_KEY` | API key for configured AI functionality |
| `TESSERACT_CMD` | Optional Tesseract executable path |
| `REMINDER_POLL_SECONDS` | Reminder-processing interval |

The frontend uses its API configuration to connect to the backend.

```env
VITE_API_BASE_URL=http://localhost:8000/api
```

Refer to `backend/.env.example` and the application configuration for the exact variables supported by your checkout. Never commit real credentials or API keys.

## API Overview

The backend exposes REST endpoints organized by application functionality.

| Module | Functionality |
|---|---|
| Authentication | Registration, login, token handling, and user authentication |
| Users | User profile and account operations |
| Medicines | Medication management |
| Reminders | Medication reminder processing and upcoming reminders |
| Adherence | Dose history and adherence tracking |
| OCR | Prescription and medicine-image recognition |
| Refills | Stock monitoring and refill predictions |
| Notifications | Notification management |
| Calendar | Medication schedule and calendar operations |
| Analytics | Patient and platform analytics |
| Administration | Administrative dashboards and user management |

The complete interactive API specification is available through FastAPI Swagger UI at `/docs`.

## Docker Deployment

PillSync includes Dockerfiles for the frontend and backend, together with a Docker Compose configuration.

Build and start the application:

```bash
docker compose up --build -d
```

View running containers:

```bash
docker compose ps
```

View application logs:

```bash
docker compose logs -f
```

Stop the application:

```bash
docker compose down
```

For deployment configuration, database persistence, and environment setup, refer to:

`docs/DEPLOYMENT_GUIDE.md`

## Security

- JWT-based authentication.
- Password hashing.
- Role-based authorization.
- Protected backend API routes.
- Environment-based secret configuration.
- Configurable CORS settings.
- API rate limiting.

## Documentation

Additional project documentation is available in the `docs/` directory:

- `DATABASE_SCHEMA.md` — Database design and relationships.
- `schema.sql` — Database schema definition.
- `UI_WIREFRAMES.md` — Application interface planning.
- `DEPLOYMENT_GUIDE.md` — Deployment instructions.
- `PillSync.postman_collection.json` — API testing collection.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.


https://github.com/user-attachments/assets/cc7c13b2-7cb2-4faa-8f67-5e404e7ba532


