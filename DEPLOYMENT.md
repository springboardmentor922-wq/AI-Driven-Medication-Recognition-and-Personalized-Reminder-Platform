# Production deployment

## Architecture and hosting choice

PillSync is a React 19 + Vite single-page app, a FastAPI/SQLAlchemy 2 API using Psycopg 3, and a PostgreSQL database managed by Alembic migrations. OCR uses Tesseract.js in the user's browser. Google Calendar uses backend OAuth and stores encrypted tokens in PostgreSQL. Firebase Cloud Messaging is optional: browser Firebase settings are public build-time configuration, while Firebase Admin service-account values are backend-only secrets. The backend also has optional SMTP configuration.

The included `render.yaml` prepares a Render deployment: a Render Static Site for the frontend, a Docker Web Service for FastAPI, and a Render PostgreSQL database, all in Oregon and wired over Render service references/private database connection. The database external IP allowlist is empty. Render's Postgres internal URL uses the private network; the app appends `sslmode=require` so internal DB traffic also uses TLS. Render supports TLS on internal connections with `sslmode=require` and advises same-region internal URLs ([Postgres connection docs](https://render.com/docs/postgresql-creating-connecting)). Render Blueprints support pre-deploy migrations, service references and static-site rewrite rules ([Blueprint reference](https://render.com/docs/blueprint-spec)).

This is a production starting point, not a high availability design. Keep the API at one instance because its current medication/refill scheduler starts inside each API process. Scaling the API horizontally requires moving that scheduler to a single worker or adding distributed scheduler locking first. Select a paid persistent Postgres plan and configure backups/retention to match the service's recovery needs.

## First deployment

1. Push this project, including `render.yaml`, to a private GitHub repository. Do not add local `.env` files, Firebase service-account JSON, or files under `certs/`.
2. In Render, choose **New → Blueprint Instance**, connect the repository and branch, and review the `pillsync-api`, `pillsync-web`, and `pillsync-postgres` resources before applying. The blueprint generates the JWT secret and connects the database without copying its credentials into Git.
3. Wait for the API pre-deploy migration and both service deploys to finish. Set any optional Google Calendar, Firebase Admin and Firebase Web settings from the sections below in the Render service environment pages. A frontend environment change requires a new static-site build because Vite embeds `VITE_*` values at build time.
4. Configure the Google OAuth client's authorized redirect URI after confirming the API's public URL. Update the corresponding Render environment values and redeploy the API.
5. Use the generated `https://...onrender.com` frontend and API domains for first verification. Add custom domains later, then update CORS, Google callback/front-end URLs and any Firebase authorized domains to those exact domains.

The Render CLI can validate the file before creating a Blueprint:

```powershell
render login
render blueprints validate .\render.yaml
render blueprints create
```

`render blueprints create` creates/plans the Blueprint and prints a Blueprint ID. Review the complete resource plan, then approve only the intended plan with `render blueprints approve <blueprint-id>`. Do not approve a plan that would replace an existing production database. The Render Dashboard flow above is the clearest path for a first deploy because it shows the resources and environment values before creation.

## Environment variables

The committed templates `backend/.env.production.example` and `frontend/.env.production.example` document the values. Do not use these templates as files containing real credentials. Configure production values in Render's encrypted environment store.

| Variable | Service | Required | Notes |
| --- | --- | --- | --- |
| `PILLSYNC_ENVIRONMENT` | API | Yes | `production`; enables strict production validation and disables startup schema creation. |
| `DATABASE_URL` | API | Yes | Render Blueprint references the managed database's private connection string automatically. |
| `PILLSYNC_DB_SSLMODE` | API | Yes | `require` for TLS. Production validation rejects non-TLS modes. |
| `PILLSYNC_JWT_SECRET_KEY` | API | Yes | Blueprint generates a unique 256-bit random value. Keep stable across API deploys or active sessions will be invalidated. |
| `PILLSYNC_CORS_ORIGINS` | API | Yes | Exact HTTPS origin of the frontend, with no trailing slash. Blueprint resolves the frontend URL. Custom domains require an update. |
| `PILLSYNC_ACCESS_TOKEN_EXPIRE_MINUTES` | API | No | Defaults to 30. |
| `PILLSYNC_GOOGLE_OAUTH_CLIENT_ID` | API | Optional integration | Google OAuth web-client ID. |
| `PILLSYNC_GOOGLE_OAUTH_CLIENT_SECRET` | API | Optional secret | Google OAuth client secret; backend only. |
| `PILLSYNC_GOOGLE_OAUTH_REDIRECT_URI` | API | Optional integration | Exact callback: `https://<api-domain>/api/v1/google-calendar/oauth/callback`. Add this same URI under Google OAuth client's authorized redirect URIs. |
| `PILLSYNC_GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY` | API | Optional integration | Generate a Fernet key with the command below; store it as a secret and retain it across deploys. Losing it makes saved Calendar tokens unreadable. |
| `PILLSYNC_GOOGLE_CALENDAR_FRONTEND_URL` | API | Optional integration | `https://<frontend-domain>/patient`; must be the real production frontend URL. |
| `PILLSYNC_GOOGLE_CALENDAR_TIMEZONE` | API | Optional | An IANA timezone, for example `Asia/Kolkata`. |
| `PILLSYNC_FIREBASE_PROJECT_ID` and the other `PILLSYNC_FIREBASE_*` service-account fields | API | Optional integration | Supply the service account's project ID, private key ID/key, client email/client ID and client certificate URL. Use the environment fields; do not upload or commit a service-account JSON file. Enter private-key newlines as `\n` if needed. |
| `VITE_API_BASE_URL` | Frontend build | Yes | Public API origin, such as `https://<api-domain>`. Blueprint resolves it automatically. No trailing slash is needed. |
| `VITE_FIREBASE_*` | Frontend build | Optional integration | Firebase Web app configuration and Web Push VAPID key. These values are public in the compiled bundle; never put a private service-account key here. |
| `PILLSYNC_SMTP_*` | API | Optional | SMTP settings if email delivery is enabled for the environment. Password is backend-only. |

Generate long secrets locally without putting them into a shell history command or source file. For example, in PowerShell:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

The Render Blueprint generates the JWT key itself. Generate the Fernet key only if enabling Google Calendar.

## Database and schema

The production API reads `DATABASE_URL` (or the existing `DB_*` fields for local development). It normalizes provider `postgresql://` URLs to `postgresql+psycopg://` and adds the configured TLS mode. The SQLAlchemy pool uses pre-ping, bounded connections and recycling. The Blueprint obtains the database URL through Render's `fromDatabase` reference and blocks public database IP access.

Production migrations run in Render's `preDeployCommand` (`alembic upgrade head`). Production startup does not call `create_all`; local development retains its current startup behavior. Do not point a production service at a manually created incompatible schema. Review migrations before rollout and maintain a database backup before schema/data changes.

To run the equivalent commands manually from `backend` with production environment variables set:

```powershell
python -m alembic upgrade head
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --log-level info
```

## Integration setup and verification

- **Authentication:** Production refuses a default or short JWT secret and non-HTTPS/wildcard CORS origins. After deployment, register a non-admin test patient and caregiver through the UI, log in, reload a protected route, and confirm logout/revoked-token behavior. Keep an administrator account's bootstrap credentials private.
- **OCR:** OCR is browser-side. Open the production scanner on a supported browser, upload a test label image, verify the recognition preview and correction/confirmation flow, and check the browser console/network for Tesseract worker/language asset failures. Tesseract.js may fetch worker/core/language data from its configured CDN on first use; allow the browser to reach those assets. Do not submit real patient label images during smoke tests.
- **Reminders/refills:** Create a dedicated test patient with a near-term dose and medicine quantity, verify schedule generation and taken/snooze/missed actions, then check refill prediction and acknowledgement. Firebase delivery is optional; in-app records should remain available without Firebase. The API scheduler polls every 30 seconds and runs only on the single API instance in this deployment.
- **Google Calendar:** Configure the four backend Google values above, set the exact callback URL in Google Cloud Console, then connect a test patient account. Confirm OAuth callback returns to the production patient page, calendar connection status is active, and a test schedule creates/updates an event. This needs a Google OAuth client and consent configuration; no credentials are included in this repository.
- **Firebase:** For web push, configure the Firebase Web values at frontend build time and backend Admin service-account environment fields at runtime. Add the deployed frontend domain to Firebase's authorized domains where required. On HTTPS, grant browser notification permission, register the device, trigger a test reminder and verify foreground/background delivery. Browser notification permission, VAPID key, Firebase project and service account are required for this test; no credentials are included here.

## Health checks, logs and deployment verification

- `GET /health` and `GET /health/live` are liveness checks and do not require PostgreSQL.
- `GET /health/ready` and the existing `GET /health/db` execute `SELECT 1`; they return HTTP 503 on database failure. Render uses `/health/ready`.
- Uvicorn logs to stdout/stderr at `info`; SQLAlchemy pool pre-ping and database exceptions are logged without returning driver details to callers. Avoid logging OAuth tokens, Firebase private keys, passwords, or OCR text.
- After deploy, run:

```powershell
Invoke-RestMethod https://<api-domain>/health
Invoke-RestMethod https://<api-domain>/health/ready
Invoke-WebRequest https://<frontend-domain>/login
Invoke-WebRequest https://<frontend-domain>/patient/schedule
```

The final command should return the SPA document so React Router can render the route. Then complete the authenticated/integration checks above in a browser. A successful local build or health endpoint does not prove external OAuth, Firebase delivery, OCR CDN availability, or a cloud deployment; those checks require the real domains and provider credentials.

## Secrets in Git

The root `.gitignore` ignores `.env` files and private `certs/*.pem` files; only `.env.example` and `.env.production.example` templates are re-included. Before pushing:

```powershell
git status --short
git check-ignore backend/.env frontend/.env certs/key.pem
```

If a credential was ever committed, removing the file is not enough: rotate it at its provider and purge it from repository history.
