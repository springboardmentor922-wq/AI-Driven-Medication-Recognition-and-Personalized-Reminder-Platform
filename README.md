# PillSync — Medication Management, Scheduling & Reminder Platform

PillSync is built with:
- **Frontend**: Pure **HTML, CSS, Vanilla JavaScript** (`index.html`, `src/index.css`, `src/main.js`, `src/js/*`)
- **Backend**: **Python** (Flask + SQLAlchemy + PyMySQL) in `backend/`
- **Database**: **MySQL** (`database/mysql_schema.sql`) with SQLite fallback for quick local testing
- **Java Service**: Standalone **Java** background reminder scheduler (`java/ReminderScheduler.java`)
- **OCR**: Tesseract OCR (server CLI + `tesseract.js` browser worker)

---

## Quick Start in VS Code

1. **MySQL Schema Setup**:
   ```sql
   mysql -u root -p < database/mysql_schema.sql
   ```
   Configure `.env`:
   ```env
   DATABASE_URL=mysql+pymysql://root:YOUR_PASSWORD@localhost:3306/pill
   PILLSYNC_JWT_SECRET=pillsync-local-secret
   ```

2. **Install & Run**:
   ```powershell
   npm install
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r backend/requirements.txt
   npm run dev
   ```
   Open `http://localhost:3000`.

3. **Run Java Background Reminder Scheduler (Optional)**:
   ```powershell
   javac java/ReminderScheduler.java
   java -cp java ReminderScheduler
   ```

---

## Starter Accounts (1 per Role)

- **Patient (Anu)**: `anu@pillsync.health` / `Anu123!`
- **Caregiver / Doctor (Dr. Lily)**: `lily@pillsync.health` / `Lily123!`
- **Admin (Priya)**: `priya@pillsync.health` / `Priya123!`
