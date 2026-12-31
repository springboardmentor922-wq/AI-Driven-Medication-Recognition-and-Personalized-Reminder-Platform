# 💊 PillSync – AI-Driven Medication Recognition and Personalized Reminder Platform

<p align="center">
  <strong>Smart Medication Management | Personalized Reminders | Better Patient Care</strong>
</p>

<p align="center">
  A full-stack healthcare application designed to simplify medication management, improve medication adherence, and support patients and caregivers.
</p>

---

## 📌 Project Overview

PillSync is an intelligent medication management and personalized reminder platform developed as an internship project.

Managing multiple medications, remembering schedules, tracking medicine availability, and maintaining medication history can be challenging, particularly for elderly individuals and patients with chronic conditions.

PillSync addresses these challenges through a centralized platform that allows patients to manage their medications, receive reminders, track adherence, scan printed prescriptions, and monitor medicine stock.

The platform also provides caregiver functionality to support patient medication monitoring.

## 🎯 Project Objectives

- Simplify medication management and tracking.
- Reduce missed medication doses through automated reminders.
- Improve medication adherence through analytics.
- Extract medication information from printed prescriptions using OCR.
- Monitor medicine stock and predict refill requirements.
- Support caregivers in monitoring assigned patients.
- Provide a centralized and user-friendly healthcare platform.

---

## ✨ Key Features

### 1. Authentication and Role-Based Access

- User registration and login.
- Role-based access for Patients, Caregivers, and Administrators.
- Secure authentication using JWT.
- Protected application routes and backend endpoints.
- Patient-caregiver assignment management.

### 2. Medication Management

- Add, view, update, and delete medications.
- Manage medicine names, dosage, frequency, and duration.
- Configure medication schedules.
- Support daily, weekly, monthly, and interval-based recurrence.
- Manage medicine stock information.

### 3. Smart Medication Reminder System

- Automated medication dose generation.
- Scheduled medication reminders.
- Mark medication doses as:
  - Taken
  - Missed
  - Snoozed
- Configurable snooze duration.
- Automatic missed-dose tracking.
- Medication dose history.
- Background scheduling using APScheduler.

### 4. Medication Adherence Analytics

- Daily, weekly, and monthly adherence reports.
- Taken, missed, and pending dose statistics.
- Medication adherence percentage.
- Visual analytics using charts.
- Historical medication tracking.

### 5. Prescription OCR

- Extract medication information from printed prescriptions and medicine packages.
- Support for image and PDF uploads.
- Extract available information such as:
  - Medicine name
  - Brand name
  - Strength
  - Dosage
  - Frequency
  - Duration
  - Route of administration
- Reduce manual medicine information entry.

**OCR technologies:** Tesseract OCR and PyMuPDF.

*The current OCR implementation focuses on printed text in images and PDF files, not handwritten prescriptions.*

### 6. Medicine Stock Management

- Track available medicine quantities.
- Configure low-stock alert thresholds.
- Record stock adjustments.
- Monitor medicine consumption.
- Detect low-stock conditions.
- Prevent medication intake when available stock is insufficient.

### 7. Refill Prediction

- Analyze recorded medication consumption.
- Estimate medicine consumption rates.
- Predict approximate stock depletion dates.
- Recommend refill timing based on estimated consumption.
- Support better medicine stock planning.

### 8. Notification System

- Firebase Cloud Messaging (FCM) push notifications.
- Gmail SMTP email notifications.
- Scheduled medication reminders.
- Missed-dose notifications.
- Low-stock notifications.

### 9. Caregiver Dashboard

- View assigned patients.
- Monitor assigned patient medication information.
- Access patient medication adherence information.
- Support medication monitoring and tracking.

### 10. Admin Module

- Administrative access through role-based authentication.
- Administrative application functionality.

---

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js |
| Build Tool | Vite |
| Programming Languages | JavaScript, Python |
| Backend Framework | FastAPI |
| Database | MySQL |
| Production Database | TiDB Cloud |
| ORM | SQLAlchemy |
| Authentication | JWT |
| OCR Engine | Tesseract OCR |
| PDF Processing | PyMuPDF |
| Background Scheduler | APScheduler |
| Push Notifications | Firebase Cloud Messaging |
| Email Notifications | Gmail SMTP |
| Data Visualization | Recharts |
| Icons | Lucide React |
| Version Control | Git and GitHub |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

---

## 🏗️ System Architecture

```text
                       PILL SYNC
                           |
             +-------------+-------------+
             |             |             |
           ADMIN        PATIENT       CAREGIVER
             |             |             |
             +-------------+-------------+
                           |
                           v
                    REACT + VITE
                      FRONTEND
                           |
                       REST API
                           |
                           v
                    FASTAPI BACKEND
                           |
          +----------------+----------------+
          |                |                |
          v                v                v
    Authentication   Medication            OCR
                     Management
          |                |                |
          +----------------+----------------+
                           |
              +------------+------------+
              |            |            |
              v            v            v
           MySQL      APScheduler   Analytics
              |            |
              |            v
              |     Notification Services
              |         /         \
              |     Firebase      Gmail
              |         |
              +---------+
```

---

## 📂 Project Structure

```text
AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform/
│
├── backend/
│   ├── routers/
│   ├── models/
│   ├── schemas/
│   ├── services/
│   ├── main.py
│   └── requirements.txt
│
├── frontend/
│   ├── public/
│   │   └── screenshots/
│   │       ├── login.png
│   │       ├── patient-dashboard.png
│   │       ├── medication-management.png
│   │       ├── medication-schedule.png
│   │       ├── medication-history.png
│   │       ├── adherence-analytics.png
│   │       ├── caregiver-dashboard.png
│   │       └── admin-dashboard.png
│   │
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── assets/
│   │
│   ├── package.json
│   └── vite.config.js
│
├── .gitignore
└── README.md
```

*This is a simplified overview of the project structure.*

---

## 🚀 Development Journey

PillSync was developed incrementally, with each stage introducing and integrating new functionality.

| Stage | Development Work |
|---|---|
| 01 | Project planning, environment setup, and application architecture |
| 02 | Backend development, database integration, and authentication |
| 03 | Medication CRUD and medication schedule management |
| 04 | Automated reminders, dose actions, and medication history |
| 05 | Firebase push notification and Gmail integration |
| 06 | Prescription OCR and medicine information extraction |
| 07 | Stock management, low-stock detection, and refill prediction |
| 08 | Medication adherence analytics and caregiver functionality |
| 09 | Frontend improvements, integration, and bug fixing |
| 10 | Testing, GitHub version control, and cloud deployment |

Throughout development, features were implemented, tested, debugged, and improved through multiple iterations.

---

## 🧪 Testing and Verification

The application was tested locally through its main user workflows.

| Module | Testing Status |
|---|---|
| Patient Registration and Login | Tested |
| Medication CRUD | Tested |
| Medication Scheduling | Tested |
| Taken / Missed / Snooze | Tested |
| Medication History | Tested |
| Stock Management | Tested |
| Low-Stock Detection | Tested |
| Prescription OCR | Tested |
| Medication Analytics | Tested |
| Caregiver Functionality | Tested |
| Admin Functionality | Tested locally |
| Push and Email Notifications | Tested locally |

*Production notification delivery is still under investigation. Local notification functionality has been demonstrated successfully.*

---

## 🎥 Project Development Journey & Video Demonstration

This section documents the development journey of PillSync, from the initial project setup to the final application demonstration.

### Full Project Demonstration

<p align="center">
  <a href="https://www.youtube.com/watch?v=YOUR_VIDEO_ID">
    <img src="https://img.youtube.com/vi/YOUR_VIDEO_ID/maxresdefault.jpg" alt="PillSync Project Demonstration" width="800">
  </a>
</p>

<p align="center">
  <strong>▶ Watch the complete PillSync project demonstration</strong>
</p>

**Video demonstration includes:**

1. Project introduction and objectives.
2. Technology stack and application architecture.
3. Patient, Caregiver, and Admin login.
4. Patient dashboard and medication management.
5. Medication scheduling and reminders.
6. Taken, Missed, and Snooze functionality.
7. Medication history and adherence analytics.
8. Printed prescription OCR scanning.
9. Stock management and refill prediction.
10. Push and email notification demonstration.
11. Caregiver dashboard.
12. Final project walkthrough.

*Replace YOUR_VIDEO_ID with the actual YouTube video ID after publishing your demonstration.*

---

## 🖼️ Application Screenshots

The following screenshots showcase the actual PillSync application interface and its major modules.

### 1. Login and Registration

![PillSync Login](frontend/public/screenshots/login.png)

### 2. Patient Dashboard

![Patient Dashboard](frontend/public/screenshots/patient-dashboard.png)

### 3. Medication Management

![Medication Management](frontend/public/screenshots/medication-management.png)

### 4. Medication Schedule

![Medication Schedule](frontend/public/screenshots/medication-schedule.png)

### 5. Medication History

![Medication History](frontend/public/screenshots/medication-history.png)

### 6. Adherence Analytics

![Adherence Analytics](frontend/public/screenshots/adherence-analytics.png)

### 7. Caregiver Dashboard

![Caregiver Dashboard](frontend/public/screenshots/caregiver-dashboard.png)

### 8. Admin Dashboard

![Admin Dashboard](frontend/public/screenshots/admin-dashboard.png)

---

## 💻 Local Installation and Setup

### Prerequisites

Make sure the following tools are installed:

- Python
- Node.js and npm
- MySQL Server
- Git
- Tesseract OCR

### Step 1: Clone the Repository

```powershell
git clone -b mayur-bende-AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform.git

cd AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform
```

### Step 2: Set Up the Backend

Create a Python virtual environment:

```powershell
python -m venv .venv
```

Activate the environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install backend dependencies:

```powershell
pip install -r backend/requirements.txt
```

Configure the required backend environment variables in:

```text
backend/.env
```

Example database configuration:

```env
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_HOST=localhost
DB_PORT=3306
DB_NAME=pillsync_db

SECRET_KEY=your_secret_key
DB_ECHO=false
```

Configure the required Firebase and Gmail settings separately according to the project configuration.

Start the backend:

```powershell
uvicorn backend.main:app --reload
```

Backend URL:

```text
http://127.0.0.1:8000
```

Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

### Step 3: Set Up the Frontend

Open another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Frontend URL:

```text
http://localhost:5173
```

### Step 4: Database Setup

1. Start the MySQL Server.
2. Create a database named `pillsync_db`.
3. Configure the database credentials in `backend/.env`.
4. Initialize the database schema using the project's database setup.

---

## ☁️ Cloud Deployment

PillSync has also been deployed using cloud services.

| Component | Platform |
|---|---|
| Frontend Hosting | Vercel |
| Backend Hosting | Render |
| Production Database | TiDB Cloud |
| Push Notification Service | Firebase |

### Live Application

**Frontend:** [https://pillsync-web.vercel.app/](https://pillsync-web.vercel.app/)

**Backend Health Check:** [https://pillsync-backend-dg6i.onrender.com/health](https://pillsync-backend-dg6i.onrender.com/health)

*Note: The backend uses a free hosting tier and may take time to wake after inactivity. Production notification delivery is still being investigated.*

---

## 🔐 Security Considerations

- Sensitive environment variables are stored outside source control.
- JWT authentication protects application access.
- Role-based access control restricts protected functionality.
- Backend endpoints enforce access permissions.
- Firebase service-account credentials are kept private.
- Database credentials and email app passwords are not committed to GitHub.

**Never upload `.env` files, passwords, private API keys, or Firebase service-account JSON files to the repository.**

---

## 🔮 Future Enhancements

- Dedicated Android and iOS application.
- Improved AI-based medicine recognition.
- Advanced personalized medication recommendations.
- Enhanced caregiver monitoring and reporting.
- More reliable cloud notification delivery.
- Advanced adherence prediction and insights.

---

## 👨‍💻 Developer

**Mayur Bende**

B.Tech – Computer Science and Engineering  
Artificial Intelligence and Machine Learning  
LNCT University

**Project:** AI-Driven Medication Recognition and Personalized Reminder Platform

**GitHub Repository:**

[View PillSync Source Code](https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform/tree/mayur-bende-AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform)

---

## 📜 Project Information

Developed as an internship project to gain practical experience in:

- Full-stack web application development.
- REST API development and integration.
- Relational database management.
- OCR-based information extraction.
- Automated scheduling and notification systems.
- Data analytics and visualization.
- Git, GitHub, and cloud deployment.

---

<p align="center">
  <strong>💊 PillSync – Making Medication Management Smarter and Simpler.</strong>
</p>
