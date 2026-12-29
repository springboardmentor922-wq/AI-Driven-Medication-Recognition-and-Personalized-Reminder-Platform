 
# PillSync – Intelligent Medicine Reminder and Medication Tracking Platform

## Project Overview

PillSync is an intelligent medication reminder and tracking platform designed to help patients manage their medicines and medication schedules efficiently.

The application provides medicine management, dose tracking, reminders, caregiver monitoring and administrative management through a user-friendly web interface.

## Features

- **User Authentication:** Login and registration with role-based access.
- **Patient Dashboard:** View medicines, schedules, notifications and medication summaries.
- **Medicine Management:** Add, update, view and delete medicine records.
- **Medication Scheduling:** Create and manage medication schedules.
- **Dose Tracking:** Track taken, missed and pending doses.
- **Medication Reminders:** Receive medication reminders and notifications.
- **Caregiver Module:** Allow caregivers to monitor assigned patients.
- **Admin Dashboard:** Manage users, roles and account activity.
- **Calendar:** View medication schedules and calendar reminders.
- **Prescription OCR:** Extract information from prescription images.
- **Analytics:** View medication statistics and adherence reports.
- **Refill Prediction:** Monitor medicine stock and receive low-stock notifications.
- **Push Notifications:** Firebase Cloud Messaging integration.

## Technology Stack

### Frontend
- React.js
- Vite
- JavaScript
- HTML and CSS
- Axios
- React Router
- Recharts
- Lucide React

### Backend
- Python
- FastAPI
- SQLAlchemy
- REST API

### Database
- PostgreSQL

### Other Technologies
- Firebase Cloud Messaging
- APScheduler
- Tesseract OCR
- Git and GitHub

## Project Structure

```text
Pillsync-project/
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── models.py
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
│   │   └── scheduler.py
│   └── requirements.txt
│
├── frontend/
│   ├── public/
│   ├── src/
│   ├── package.json
│   └── index.html
│
└── README.md
```
 

## Installation and Setup

### 1. Clone the Repository

 
git clone https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform.git
 

Navigate to the project folder:

 
cd AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform
 

### 2. Backend Setup

Navigate to the backend folder:
 
cd backend
 

Create a virtual environment:
 
python -m venv .venv
 

Activate it on Windows:
 
.venv\Scripts\activate
 
Install dependencies:
 
pip install -r requirements.txt
 

Create a `.env` file inside the backend folder and configure:
 
DATABASE_URL=your_postgresql_database_url
SECRET_KEY=your_secret_key
LOCAL_TIMEZONE=Asia/Kolkata
 

Configure Firebase credentials separately if push notifications are required.

Start the backend:
 
python -m uvicorn app.main:app --reload
 

Backend address:

 http://127.0.0.1:8000 

### 3. Frontend Setup

Open another terminal and navigate to the frontend folder:
 
cd frontend
 

Install dependencies:
 
npm install
 

Create a `.env` file and configure:
 
VITE_API_BASE_URL=http://127.0.0.1:8000
 
Add the required Firebase frontend configuration variables if using push notifications.

Start the frontend:
 
npm run dev
 

Frontend address:

 http://localhost:5173 

## User Roles

### Patient
- Manage medicines.
- Create medication schedules.
- Track doses.
- View reminders and analytics.

### Caregiver
- Monitor assigned patients.
- View medication activity.
- Support patient medication management.

### Administrator
- Manage user accounts.
- Manage user roles.
- View audit logs.
- Monitor application users.

## Project Objective

The main objective of PillSync is to improve medication management by providing an organized platform for medication scheduling, reminders, tracking and caregiver support.

## Security

- Keep database credentials and secret keys private.
- Do not upload `.env` files or Firebase service account credentials.
- Use environment variables for sensitive configuration.

## Repository

GitHub: [PillSync Project Repository](https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform)
 

**Project:** PillSync – Intelligent Medicine Reminder and Medication Tracking Platform