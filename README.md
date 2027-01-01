# PillSync: AI-Driven Medication Recognition and Personalized Reminder Platform

## Project Overview

PillSync is a full-stack healthcare management application developed to assist patients and caregivers in managing medications and maintaining consistent medication schedules. The platform provides medication reminders, prescription recognition, dose adherence tracking, medication stock monitoring, and refill predictions.

The primary objective of PillSync is to simplify medication management, help reduce missed doses, and support better coordination between patients and caregivers through an integrated digital platform.

## Project Demonstration

A screen recording demonstrating the application's functionality is available at the following link:

**Project Demonstration Video:** [Watch PillSync Demonstration](PASTE_GOOGLE_DRIVE_LINK_HERE)

## Live Deployment

- **Frontend Application:** https://pillsync-frontend.vercel.app/
- **Backend API:** https://pillsync-backend-6e97.onrender.com/
- **API Documentation:** https://pillsync-backend-6e97.onrender.com/docs

## Key Features

### 1. User Authentication and Profile Management
- User registration and login.
- JWT-based authentication.
- Role-based access for patients and caregivers.
- Patient and caregiver profile management.

### 2. Medication Management
- Add, update, view, and manage medications.
- Configure medication schedules.
- Support for morning, afternoon, and night schedules.
- Record medication dosage and duration.

### 3. Prescription Recognition
- Upload prescription images.
- Extract medicine-related information using OCR technology.
- Identify medicine names and available dosage information.
- Allow users to review extracted information before saving.

### 4. Medication Reminders
- Manage scheduled medication reminders.
- Track due and missed doses.
- Support reminder snoozing.
- Provide email notifications where configured.

### 5. Medication Adherence Tracking
- Record taken and missed doses.
- Maintain medication history.
- Calculate medication adherence statistics.
- Display adherence information through the dashboard.

### 6. Medication Stock and Refill Prediction
- Monitor available medication stock.
- Identify low-stock and critical-stock conditions.
- Estimate refill requirements based on medication usage.

### 7. Caregiver Support
- Link caregivers with patient accounts.
- Support caregiver monitoring of linked patients.
- Provide relevant medication and notification information.

### 8. Dashboard and Analytics
- Display medication summaries.
- Present adherence statistics.
- Monitor medication schedules and stock status.
- Provide visual information about medication activity.

## Technology Stack

### Frontend
- React
- Vite
- JavaScript
- Axios
- CSS

### Backend
- Python
- FastAPI
- Uvicorn
- SQLAlchemy
- JWT Authentication

### Database
- PostgreSQL
- Neon Database
- SQLite for local development where configured

### OCR and Supporting Libraries
- OCR.space API
- Pillow
- spaCy
- HTTPX

### Deployment and Version Control
- Render
- Vercel
- Git
- GitHub

## System Architecture

PillSync follows a client-server architecture.

The React frontend provides the user interface and communicates with the FastAPI backend through REST API endpoints. The backend handles authentication, medication management, reminder processing, prescription analysis, adherence tracking, and database operations.

PostgreSQL is used for persistent production data storage through Neon. OCR.space is integrated for prescription text recognition. The frontend is deployed using Vercel, while the backend is hosted on Render.

## Project Structure

```text
AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform/
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── auth.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── database.py
│   │   ├── reminders.py
│   │   └── ...
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
│
├── docs/
│
└── README.md
```

## Installation and Setup

### Prerequisites

- Python
- Node.js and npm
- Git
- A supported web browser
- Required database configuration
- OCR.space API key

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

Create and activate a virtual environment:

```bash
python -m venv venv
venv\Scripts\activate
```

Install the required dependencies:

```bash
pip install -r requirements.txt
```

Create a `.env` file in the backend directory and configure the required environment variables:

```env
DATABASE_URL=your_database_url
JWT_SECRET_KEY=your_secure_secret_key
OCR_SPACE_API_KEY=your_ocr_space_api_key
```

Start the backend server:

```bash
python -m uvicorn app.main:app --reload
```

The backend will be available at:

`http://127.0.0.1:8000`

API documentation:

`http://127.0.0.1:8000/docs`

### 3. Frontend Setup

Open a separate terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install the frontend dependencies:

```bash
npm install
```

Create a `.env.local` file in the frontend directory:

```env
VITE_API_URL=http://127.0.0.1:8000
```

Start the frontend development server:

```bash
npm run dev
```

The frontend will be available at:

`http://localhost:5173`

## Security Considerations

- Passwords are stored using password hashing.
- JWT authentication is used for protected API access.
- Role-based access control restricts application functionality.
- Sensitive configuration values are maintained through environment variables.
- Authentication is required for protected medication-related operations.

## Future Enhancements

Potential improvements include:

- Improved prescription recognition accuracy for different prescription formats.
- Enhanced support for liquid medication stock tracking.
- Additional notification channels.
- More detailed medication analytics.
- Improved accessibility and mobile responsiveness.
- Further automation of refill management.

## Conclusion

PillSync provides an integrated approach to digital medication management by combining prescription recognition, personalized reminders, adherence monitoring, and refill prediction. The application aims to make medication tracking more organized and accessible while supporting communication between patients and caregivers.

## Repository Information

**Project Title:** PillSync: AI-Driven Medication Recognition and Personalized Reminder Platform

**GitHub Repository:** [AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform](https://github.com/springboardmentor922-wq/AI-Driven-Medication-Recognition-and-Personalized-Reminder-Platform)

**Branch** :ayana-grace-ai-driven-medication-recognition-and-personalized-reminder-platform
**Live Application:** https://pillsync-frontend.vercel.app/

**SCREEN RECORDING** :https://drive.google.com/file/d/1y-bS31wgNz04GnqwXtFx3d-seNJqv__S/view?usp=drive_link