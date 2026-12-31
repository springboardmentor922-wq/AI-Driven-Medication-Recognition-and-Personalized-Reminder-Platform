# PillSync

PillSync is an AI-assisted medication management web application. It helps patients organize medicines, review prescription information extracted with OCR, manage dose schedules, track adherence, and estimate when medicine stock may run out. Patients can authorize caregivers to monitor permitted information, and administrators have a separate platform-management experience.

<a href="https://pillsync-sigma.vercel.app" target="_blank" rel="noopener noreferrer">Live Link</a><br />
<a href="https://youtu.be/7-FGBMzJhgA" target="_blank" rel="noopener noreferrer">Live Demo</a>

## Project workflow

1. A patient registers, signs in, and adds a medicine manually or uploads a prescription image.
2. The AI service extracts candidate prescription details. The patient reviews and corrects those details before confirming a medication record; OCR output is never a confirmed schedule by itself.
3. The patient creates a schedule, views upcoming doses and in-app reminders, and records doses as taken or missed.
4. PillSync keeps medication history, provides basic adherence summaries, tracks stock, and estimates refill timing using the configured schedule and current stock.
5. A patient may explicitly authorize a caregiver for read-only monitoring and can revoke that access.
6. Administrators use a separate dashboard for account management and basic platform activity.

## Roles

- **Patient:** Manages their profile, medicines, schedules, dose history, stock, and caregiver permissions.
- **Caregiver:** Monitors only patients who have authorized access. Medication information is read-only.
- **Admin:** Manages accounts and reviews basic platform activity. Admin accounts must be provisioned securely; public registration must not create admins.

## Scope and safety

PillSync is for medication organization and tracking. It is not a diagnostic or prescribing system and does not replace advice from a qualified healthcare professional. It does not recommend medicines or dosage changes, determine what to do after a missed dose, or infer missing prescription instructions. OCR results require patient review, and adherence and refill figures are informational estimates.

The initial scope focuses on image-based prescription OCR, in-app reminders, basic adherence reporting, rule-based refill estimates, patient-approved caregiver access, and basic administration.

## Architecture and technology

| Component | Technology | Responsibility |
| --- | --- | --- |
| Web application | Next.js, React, Tailwind CSS | Patient, caregiver, and admin experiences |
| Main API | Node.js, Express.js | Authentication, authorization, medication workflows, scheduling, and business logic |
| AI service | Python, FastAPI | Prescription image OCR and structured candidate extraction |
| Data store | MongoDB | Application data persistence |

The frontend communicates with the Express API. The backend owns authorization and application data and calls the AI service for prescription processing. Extracted fields must be reviewed and confirmed by the patient before being saved as medication information.

## Repository layout

```text
frontend/    Next.js web application
backend/     Express REST API and background jobs
ai-module/   FastAPI prescription OCR and extraction service
```

## Local development

Run each service in its own terminal. Install Node.js/npm and Python first. MongoDB can be run locally or hosted; in development, the backend can fall back to its embedded file store when MongoDB is unavailable.

### 1. Configure environment variables

Create local environment files; do not commit real credentials.

`frontend/.env.local`:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api
```

`backend/.env`:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/pillsync
JWT_SECRET=replace-with-a-long-random-secret
AI_SERVICE_URL=http://localhost:8000
FRONTEND_URL=http://localhost:3000
```

`ai-module/.env`:

```env
HOST=0.0.0.0
PORT=8000
DEBUG=True
MISTRAL_API_KEY=your_mistral_api_key
MISTRAL_MODEL=your_supported_model
```

The AI service uses the Mistral API for structured extraction. Keep the API key private. Use a unique, securely generated `JWT_SECRET` outside local development; never rely on development defaults in production.

### 2. Start the AI service

```powershell
cd ai-module
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The health endpoint is `http://localhost:8000/health`; interactive API documentation is at `http://localhost:8000/docs`.

### 3. Start the backend

```powershell
cd backend
npm install
npm run dev
```

The API health endpoint is `http://localhost:5000/health`. Configure `MONGODB_URI` in `backend/.env` to use MongoDB. Development storage fallback data is kept in `backend/data/db.json`.

### 4. Start the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## Configuration and privacy

- Keep `.env`, `.env.local`, and API credentials out of version control. Use placeholder-only environment examples when sharing configuration.
- Keep uploaded prescription images private and restrict uploads to supported image types and sizes.
- Enforce authentication, role permissions, patient ownership, and active caregiver authorization on the backend; frontend route checks alone are not authorization.
- Avoid logging passwords, tokens, prescription contents, or unnecessary personal information.
- Use HTTPS and secure production configuration when deploying.

## Further documentation

- [Backend API details](backend/README.md)
- [AI service details](ai-module/README.md)
