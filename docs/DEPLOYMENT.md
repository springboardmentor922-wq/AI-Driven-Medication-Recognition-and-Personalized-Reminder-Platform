# Deployment

## Option 1: Docker on any server (VPS, AWS EC2, Azure VM)
1. Install Docker. Copy the project to the server.
2. `cp .env.prod.example .env.prod`, set `POSTGRES_PASSWORD`, `SECRET_KEY`, `CORS_ORIGINS` (your site URL) and `PUBLIC_API_URL` (your API URL).
3. `docker compose -f docker-compose.prod.yml --env-file .env.prod up --build -d`
4. Open `http://SERVER:8080`. API docs: `http://SERVER:8000/docs`.
Put Nginx or Caddy with HTTPS in front for a real domain (browsers only allow notifications and camera on HTTPS or localhost).

## Option 2: Render.com (free tier)
Push the repo to GitHub, then Render > New > Blueprint > pick the repo (`render.yaml`). After the first deploy set `CORS_ORIGINS` on the API to the web URL and `VITE_API_URL` on the web service to the API URL, then redeploy the web service. Add the `SMTP_*` variables for email. The free tier sleeps when idle, so reminders only run while it is awake; use a paid instance for reliable reminders.

## Option 3: AWS / Azure
Use the same two Dockerfiles: AWS App Runner or ECS for `backend`, S3 + CloudFront (or Azure Static Web Apps) for the built `frontend/dist`, RDS / Azure Database for PostgreSQL for the database. Mount persistent storage for `UPLOAD_DIR`.

## Important
- Run exactly one backend instance, because the reminder loop lives inside it (or set `ENABLE_SCHEDULER=false` on extra instances).
- Never commit `.env`, `.env.prod` or `firebase-key.json`.
- CI (`.github/workflows/ci.yml`) runs the tests, builds the frontend and both Docker images on every push.
