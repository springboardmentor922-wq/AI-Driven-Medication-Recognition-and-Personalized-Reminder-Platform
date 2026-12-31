# PillSync architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React app] --> SW[Service worker]
    UI --> TJS[tesseract.js fallback OCR]
  end
  UI -- JWT / REST --> API[FastAPI]
  API --> DB[(PostgreSQL)]
  API --> FILES[(uploads: prescription images)]
  API --> TESS[Tesseract OCR]
  LOOP[Background loop every few seconds] --> API
  LOOP --> REM[Reminder engine]
  LOOP --> PER[Refill + expiry checks every 10 min]
  REM --> NOTI[Notifier]
  PER --> NOTI
  NOTI --> INAPP[In-app]
  NOTI --> PUSH[Firebase push]
  NOTI --> MAIL[Email SMTP/SendGrid]
  NOTI --> SMS[SMS Twilio]
  NOTI -. caregivers .-> INAPP
```

## Backend modules
| Module | Job |
|---|---|
| `services/reminders.py` | creates due doses, sends reminders, auto-marks missed, alerts caregivers (missed + emergency) |
| `services/notifier.py` | one `deliver()` for every channel, `notify_caregivers()`, once-a-day de-duplication |
| `services/channels.py`, `push.py` | email/SMS and Firebase senders with readable error details |
| `services/ocr.py` | Tesseract (+ PDF via PyMuPDF), optional OpenAI refinement |
| `services/prescription_parser.py` | text to medicines (dictionary, fuzzy match, frequency/duration/strength patterns) |
| `services/refill.py` | stock, daily consumption, depletion/refill date, alerts, prescription expiry |
| `services/analytics.py` | adherence report, streaks, trend, insights |
| `services/runtime.py` | admin-changeable rules stored in `app_settings` |

## Refill formula
remaining = counted stock - units of doses marked taken since the count.
daily use = min(units really taken per day over up to 14 days, units planned per day); the plan is used until 3 days of history exist.
days left = floor(remaining / daily use); refill date = depletion date - lead days (default 5).

## Data rules worth knowing
- One dose row per (schedule, time): the engine can run twice without duplicate reminders.
- Milestone 3/4 only add tables, so a database made for Milestone 2 upgrades by restarting the backend.
