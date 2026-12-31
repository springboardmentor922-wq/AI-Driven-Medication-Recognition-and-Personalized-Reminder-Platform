# 7-minute demo script

1. **Login** as a patient. Show the role-based dashboard (30 s).
2. **Scan a prescription** (Scan): upload a photo, show the text read, edit one field, save. Medicines, stock and schedules appear (2 min).
3. **Reminder**: open Schedule, set a time 2 minutes ahead. The pop-up and browser alert appear; press Snooze, then Taken (1 min).
4. **Alerts page**: show the channel panel and press Send test on Email (1 min).
5. **Refills**: show days left, explain the formula, press "I bought more" (1 min).
6. **Insights**: adherence, streak, tips (1 min).
7. **Caregiver**: log in, open the patient, show the missed dose and refill alerts (1 min).
8. **Admin**: Analytics and Settings. Change "missed after" and explain it applies without a restart (30 s).

Questions to expect: why FastAPI, how reminders run without the browser (background loop), how duplicates are avoided (unique key on schedule+time), what happens if OCR misreads (patient reviews first), how refill date is computed, how roles are enforced (JWT + `require_roles`).
