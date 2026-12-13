# PillSync Frontend

PillSync is a medication management and reminder platform with patient and caregiver experiences.

## Technology

- React
- Vite
- JavaScript
- React Router
- Axios

## Requirements

- Node.js (compatible with the installed Vite version)
- npm

## Local development

From this directory:

```powershell
npm ci
```

Create a local `.env.local` file using `.env.example` as a reference.

Set the API URL:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Start the development server:

```powershell
npm run dev
```

The frontend development server normally runs at `http://localhost:5173`.

## Production build

```powershell
npm run build
```

The production output is generated in `dist/`.

To preview the production build locally:

```powershell
npm run preview
```

## Environment configuration

Configure `VITE_API_BASE_URL` to point to the deployed backend API when building for production.

Firebase browser configuration is optional while push notifications are disabled. Do not put private service-account credentials or server-side secrets in frontend environment variables. Vite variables prefixed with `VITE_` are exposed to browser code.

See `.env.example` for the supported frontend configuration keys.

## Vercel deployment

1. Import the GitHub repository into Vercel.
2. Set the project Root Directory to `frontend`.
3. Use the Vite build command: `npm run build`.
4. Use `dist` as the output directory.
5. Configure `VITE_API_BASE_URL` with the deployed backend API URL.
6. Deploy the frontend.
7. Add the resulting frontend origin to the backend CORS configuration.

The included `vercel.json` provides a rewrite for client-side application routes.
