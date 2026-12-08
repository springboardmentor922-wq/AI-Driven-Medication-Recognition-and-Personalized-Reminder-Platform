# PillSync Frontend

The PillSync frontend is a Next.js web application for the patient, caregiver, and administrator. For the overall architecture and product scope, see the [project README](../README.md).

## Project screens and workflows

### Patient

- Dashboard with medication and dose summaries.
- Add and manage medicines, view schedules, and record doses as taken or missed.
- Upload prescription images, review extracted candidate details, and confirm them before use.
- Review medication history, adherence reports, and stock/refill estimates.
- Invite caregivers and manage access.

### Caregiver

- View authorized patients and permitted medication, dose, adherence, and refill information.
- Caregiver medication access is read-only and requires patient authorization.

### Administrator

- View platform overview, user accounts, caregiver assignments, activity, and settings.
- Admin access must be provisioned securely; public registration must not grant an admin role.

## Routes

| Route | Purpose |
| --- | --- |
| `/login`, `/register` | Account access |
| `/dashboard` | Patient dashboard |
| `/medications` | Medicine management |
| `/prescriptions` | Prescription upload and review |
| `/schedule` | Dose schedule |
| `/history` | Medication history |
| `/refills` | Stock and refill estimates |
| `/reports` | Adherence reports |
| `/caregiver-access` | Patient-managed caregiver access |
| `/caregiver/dashboard`, `/caregiver/patients` | Caregiver monitoring |
| `/admin/dashboard`, `/admin/users`, `/admin/assignments`, `/admin/activity`, `/admin/settings` | Administration |

## Tech and project structure

- Next.js 14 App Router and React
- Tailwind CSS
- Axios API client

```text
app/          App Router pages and global styles
components/   Shared UI and role-specific components
services/     Backend API client
hooks/        Reusable React hooks
lib/          Shared frontend utilities
public/       Static assets
```

## Run locally

Install Node.js and npm, then configure the backend URL in `frontend/.env.local`:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api
```

This value is exposed to the browser and must contain no secrets. Start the frontend from this directory:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The Express backend must be running at the configured API URL. Prescription processing also requires the backend and AI service to be available.

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run Next.js lint checks |

## API integration and safety

The shared Axios client in `services/api.js` uses `NEXT_PUBLIC_API_BASE_URL` and sends the current authentication token with API requests. The backend—not frontend route visibility or button state—must enforce authentication, role permissions, patient ownership, and caregiver authorization.

Prescription OCR results are unverified candidates. The interface must distinguish extracted information from patient-confirmed information and require review before medication data is used. PillSync supports medication organization and tracking; it is not a diagnostic or prescribing tool and must not recommend dosage changes or missed-dose actions.

Keep credentials and private configuration out of frontend code and `NEXT_PUBLIC_` variables. Do not commit local environment files.