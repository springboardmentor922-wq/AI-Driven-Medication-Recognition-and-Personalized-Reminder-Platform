# PillSync Deployment & Operations Guide

## 1. Local Development (SQLite + Vite Dev Server)
### Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Open API Docs at: `http://127.0.0.1:8000/docs`

### Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open UI at: `http://localhost:5173`

---

## 2. Production Docker Compose (PostgreSQL + Redis + Nginx)
```bash
docker compose up --build -d
```
- Frontend (Nginx): `http://localhost:3000`
- Backend API Gateway: `http://localhost:8000`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

---

## 3. Cloud Deployment (AWS / Azure / Render / Vercel)
- **Backend (Render / AWS ECS / Azure App Service)**:
  - Root directory: `backend/`
  - Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
  - Environment variables: `DATABASE_URL` (PostgreSQL), `SECRET_KEY`, `CORS_ORIGINS`, optional `OPENAI_API_KEY`, `SENDGRID_API_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `FCM_SERVER_KEY`.
- **Frontend (Vercel / Netlify / Azure Static Web Apps)**:
  - Root directory: `frontend/`
  - Build command: `npm run build`
  - Output directory: `dist`
  - Environment variable: `VITE_API_URL=https://your-backend-domain/api/v1`
