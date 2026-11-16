# PillSync — Running Locally in VS Code

PillSync is a full-stack medication tracking and prescription OCR platform built with:
- **Backend**: Python 3, Flask, SQLAlchemy (MySQL & SQLite)
- **Frontend**: React (JSX), Tailwind CSS, Recharts, Axios, Vite
- **OCR**: Tesseract OCR (server CLI + client `tesseract.js` fallback)

---

## Prerequisites

1. **Node.js** (v18+ or v20+)
2. **Python 3.10+**
3. *(Optional for server-side OCR)* **Tesseract OCR**:
   - **Windows**: Install via `winget install UB-Mannheim.TesseractOCR` (or add `tesseract.exe` to PATH). Note: Even without native Tesseract installed, the browser `tesseract.js` fallback in the OCR Scanner works automatically.
   - **macOS**: `brew install tesseract`
   - **Ubuntu / Debian**: `sudo apt-get install tesseract-ocr`

---

## Setup & Run in VS Code

1. Open the project folder in **VS Code**.
2. Open the integrated terminal (`Ctrl + \`` or `Terminal > New Terminal`).
3. Install frontend and Python backend dependencies:

```bash
npm install
python -m venv .venv
```

Activate the virtual environment and install Python packages:

- **Windows (PowerShell)**:
  ```powershell
  .\.venv\Scripts\Activate.ps1
  pip install -r backend/requirements.txt
  ```
- **macOS / Linux**:
  ```bash
  source .venv/bin/activate
  pip install -r backend/requirements.txt
  ```

4. Start the unified app (starts Flask on `:5001` and Vite on `:3000`):

```bash
npm run dev
```

Or press **`Ctrl+Shift+B`** in VS Code to run the default task (`PillSync: Start Full Stack (Vite + Flask)`), then open **`http://localhost:3000`** in your browser.

---

## Alternative: Two Separate Terminals in VS Code

If you prefer debugging Flask and Vite separately:

- **Terminal 1 (Flask API on port 5001)**:
  ```bash
  python backend/app.py
  ```
  *(Or press `F5` and choose **Debug Flask Backend (Python)**.)*

- **Terminal 2 (Vite Frontend on port 3000, proxied to `:5001`)**:
  ```bash
  npx vite --port=3000
  ```

---

## Switching Between SQLite and MySQL

By default, SQLAlchemy uses a local SQLite database (`backend/pillsync.db`) with pre-seeded demo accounts.

To connect to **MySQL**, set `DATABASE_URL` in your `.env` file or terminal before launching:

```bash
# Example MySQL connection string
export DATABASE_URL="mysql+pymysql://root:yourpassword@localhost:3306/pillsync"
```

---

## Demo Accounts

- **Patients**:
  - `elena@pillsync.health` / `Patient123!` (manages Elena Vance & Arthur Vance)
  - `carlos@pillsync.health` / `Patient123!` (Carlos Mendez)
- **Doctors / Caregivers (3)**:
  - `marcus@pillsync.health` / `Caregiver123!` (Dr. Marcus Chen)
  - `priya@pillsync.health` / `Caregiver123!` (Dr. Priya Nair)
  - `samuel@pillsync.health` / `Caregiver123!` (Dr. Samuel Brooks)
- **Admin**:
  - `admin@pillsync.health` / `Admin123!` (Sarah Jenkins)
