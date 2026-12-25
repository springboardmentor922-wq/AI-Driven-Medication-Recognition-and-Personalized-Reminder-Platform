# PillSync UI Wireframes & User Flows

## 1. Navigation & Role-Based Shell
```
+-----------------------------------------------------------------------------------+
| [PillSync Logo]   Profile: [Aarav Sharma v]    [OCR Scan]  [Alerts (3)]  [Avatar] |
+-------------------+---------------------------------------------------------------+
| Sidebar           | Main Content Area                                             |
| - Dashboard       |                                                               |
| - Medications     |  KPI Cards: Adherence % | Due Today | Low Stock | Streak     |
| - Smart Reminders |  -----------------------------------------------------------  |
| - OCR Scanner     |  Today's Schedule (Morning / Afternoon / Night)               |
| - Refill Engine   |  [Medicine Card] [Taken] [Snooze] [Missed]                    |
| - Analytics       |  -----------------------------------------------------------  |
| - Caregiver Hub   |  Disease-Organized Medicines & Low-Stock Warnings             |
| - Admin Console   |                                                               |
| - Settings        |                                                               |
+-------------------+---------------------------------------------------------------+
```

## 2. Core User Flows
```mermaid
flowchart LR
    A[Login / OAuth2] --> B{Role}
    B -->|Patient| C[Dashboard + Family Profiles]
    B -->|Caregiver| D[Assigned Patients Monitor]
    B -->|Admin| E[System Analytics & Audit Logs]
    C --> F[OCR Prescription Scan]
    F --> G[Save Medicine & Dosage Schedule]
    G --> H[Morning / Afternoon / Night Reminders]
    H -->|Taken| I[Update Adherence + Deduct Stock]
    I --> J[AI Refill Prediction Check]
    J -->|Low Stock| K[Patient & Caregiver Refill Alert]
    H -->|Missed| L[Missed-Dose Caregiver Notification]
```

## 3. Screen Wireframe Highlights
- **OCR Scanner Screen**: Upload prescription/medicine photo (or generate sample test prescription), inspect raw OCR text + extracted structured fields (`Name`, `Dosage`, `Quantity`, `Frequency`, `Disease Category`), edit if needed, and save directly into active schedule.
- **Refill Prediction Screen**: Visual stock-days gauge per medicine, scheduled vs effective daily consumption rate, estimated depletion date, recommended refill date, and one-click `Log Refill` top-up.
- **Analytics Dashboard**: Weekly & monthly adherence charts, missed-dose breakdown by time slot & disease category, consistency score, and CSV/JSON export.
