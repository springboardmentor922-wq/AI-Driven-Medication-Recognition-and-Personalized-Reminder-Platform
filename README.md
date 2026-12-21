# PillSync — Intelligent Medication Reminder & Tracking Platform

PillSync is a full-stack healthcare application designed to simplify medication management, improve medication adherence, and support communication between patients and caregivers.

The platform helps patients manage their medications, organize dosage schedules, track medication history, and monitor adherence. It also provides caregivers with tools to monitor assigned patients and stay informed about medication-related activities.

PillSync combines a **React.js frontend** with a **Python FastAPI backend**, providing role-based access for patients, caregivers, and administrators.

---

## Technology Stack

### Frontend (`frontend/`)

- **React.js** – Component-based user interface.
- **JavaScript (JSX)** – Frontend application development.
- **Vite** – Development server and production build tool.
- **React Router** – Application routing and navigation.
- **Context API** – Authentication and notification state management.
- **CSS** – Responsive layouts and user interface styling.
- **Axios** – Communication with backend REST APIs.

### Backend (`backend/`)

- **Python** – Backend application development.
- **FastAPI** – REST API development.
- **SQLAlchemy** – Database ORM and data management.
- **Alembic** – Database schema migrations.
- **Pydantic** – Request validation and data schemas.
- **JWT Authentication** – Secure token-based authentication.
- **Role-Based Access Control (RBAC)** – Access management for different user roles.
- **OCR Service** – Prescription and medicine information recognition.
- **Pytest** – Backend testing.

### Database

- **PostgreSQL** – Relational database support.
- **SQLite** – Local development database support.

### Deployment & Development Tools

- **Docker** – Containerization.
- **Docker Compose** – Multi-service application management.
- **Git & GitHub** – Source code management and version control.

---

## Key Features

### 1. Role-Based Authentication
- Separate access for patients, caregivers, and administrators.
- User registration and login.
- Authentication using JWT tokens.
- Protected application routes and role-based permissions.

### 2. Medication Management
- Add and manage medication information.
- Maintain medication details and dosage schedules.
- View current and previously recorded medications.
- Organize medication information in one place.

### 3. Prescription Recognition (OCR)
- Upload prescription images for recognition.
- Extract relevant medicine information using OCR.
- Review recognized information before adding it to medication records.

### 4. Medication Reminders
- Manage medication schedules.
- Receive reminders for scheduled doses.
- Track taken and missed doses.
- View upcoming medication activities.

### 5. Medication Adherence Tracking
- Monitor medication-taking history.
- Track adherence information.
- View medication-related reports and analytics.

### 6. Refill Prediction & Inventory Monitoring
- Monitor available medication stock.
- Track medication consumption.
- Generate low-stock notifications and refill predictions.

### 7. Caregiver Monitoring
- Allow caregivers to monitor assigned patients.
- View medication schedules and adherence information.
- Receive medication-related alerts.
- Access patient reports and monitoring information.

### 8. Administrator Dashboard
- Manage users and application information.
- Monitor patient and caregiver activities.
- View platform analytics and reports.
- Manage administrative assignments and settings.

---

## Architecture & Project Structure

```text
PillSync/
│
├── frontend/                       # React frontend
│   ├── public/
│   │   └── images/
│   │
│   ├── src/
│   │   ├── api/                    # API communication
│   │   ├── auth/                   # Authentication context
│   │   ├── components/             # Reusable UI components
│   │   ├── context/                # Application contexts
│   │   ├── pages/                  # Application pages
│   │   ├── test/                   # Frontend tests
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   │
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── .env.example
│   └── package.json
│
├── backend/                        # FastAPI backend
│   ├── app/
│   │   ├── core/                   # Configuration and security
│   │   ├── database/               # Database connection
│   │   ├── models/                 # Database models
│   │   ├── routers/                # API route modules
│   │   ├── routes/                 # Additional route modules
│   │   ├── schemas/                # Data validation schemas
│   │   ├── services/               # Business logic and services
│   │   ├── main.py
│   │   └── seed.py
│   │
│   ├── migrations/                 # Database migrations
│   ├── tests/                      # Backend tests
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── .env.example
│   └── requirements.txt
│
├── docs/                           # Project documentation
│   ├── DATABASE_SCHEMA.md
│   ├── DEPLOYMENT_GUIDE.md
│   ├── MILESTONE_PLAN_AND_SCOPE.md
│   ├── PillSync.postman_collection.json
│   ├── UI_WIREFRAMES.md
│   └── schema.sql
│
├── .github/                        # GitHub workflows
│   └── workflows/
│
├── docker-compose.yml
├── .env.docker.example
├── .gitignore
└── README.md
```

---

## Local Development Setup

### Prerequisites

Install the following tools before running the application:

- Python 3.10 or later.
- Node.js and npm.
- Git.
- PostgreSQL (if using PostgreSQL locally).
- Docker Desktop (optional, for containerized execution).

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

Activate the virtual environment.

**Windows PowerShell:**

```powershell
.\venv\Scripts\Activate.ps1
```

**Linux / macOS:**

```bash
source venv/bin/activate
```

Install backend dependencies:

```bash
pip install -r requirements.txt
```

Create the local environment configuration file:

```powershell
Copy-Item .env.example .env
```

Configure the required environment variables in `backend/.env`.

Run database migrations:

```bash
python -m alembic upgrade head
```

Start the backend server:

```bash
uvicorn app.main:app --reload
```

Backend API documentation:

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

### 3. Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Create the frontend environment file:

```powershell
Copy-Item .env.example .env
```

Configure the backend API URL in the frontend environment file.

Start the development server:

```bash
npm run dev
```

To generate a production build:

```bash
npm run build
```

---

## Database Configuration

PillSync supports relational database storage through SQLAlchemy.

Database configuration is managed using the `DATABASE_URL` environment variable.

### SQLite

Suitable for local development.

```env
DATABASE_URL=sqlite:///./pillsync.db
```

### PostgreSQL

Suitable for production environments.

```env
DATABASE_URL=postgresql+psycopg2://username:password@localhost:5432/pillsync_db
```

### Database Migrations

Alembic is used to manage database schema changes.

Apply existing migrations:

```bash
cd backend
python -m alembic upgrade head
```

---

## Environment Configuration

PillSync uses environment files to manage application configuration.

| File | Purpose |
|---|---|
| `backend/.env` | Backend and database configuration |
| `backend/.env.example` | Backend configuration template |
| `frontend/.env` | Frontend configuration |
| `frontend/.env.example` | Frontend configuration template |
| `.env.docker.example` | Docker environment configuration template |

**Important:** Create local environment files from the provided examples and configure your own values. Never commit actual passwords, API keys, database credentials, or secret keys to GitHub.

---

## API Documentation

PillSync uses FastAPI to provide REST API endpoints for communication between the frontend and backend.

The backend contains API modules for:

- Authentication and user management.
- Patient profiles.
- Medication management.
- Prescription OCR.
- Medication schedules and reminders.
- Medication adherence.
- Refill management.
- Notifications.
- Analytics.
- Caregiver assignments and monitoring.
- Administrator operations.

Interactive API documentation is available through FastAPI Swagger UI:

```text
http://localhost:8000/docs
```

---

## Docker Setup

PillSync includes Dockerfiles for the frontend and backend, along with a Docker Compose configuration.

To build and start the application:

```bash
docker compose up --build
```

To stop the containers:

```bash
docker compose down
```

Review `docker-compose.yml` and `.env.docker.example` for the service configuration before running the application.

---

## Testing

### Backend Tests

Navigate to the backend directory:

```bash
cd backend
```

Run the test suite:

```bash
python -m pytest -v
```

### Frontend Build

Navigate to the frontend directory:

```bash
cd frontend
```

Run the production build:

```bash
npm run build
```

---

## Future Enhancements

- Enhanced medication recognition and prescription processing.
- Additional notification and communication integrations.
- Improved medication adherence analytics.
- Expanded healthcare application integrations.
- Production cloud deployment and scalability improvements.

---

## License

This project is distributed under the license included in the repository. Refer to the `LICENSE` file for details.
