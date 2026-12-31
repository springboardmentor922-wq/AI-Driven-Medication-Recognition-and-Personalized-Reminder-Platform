# PillSync test report (Milestones 1 to 4)

Automated result: **45 passed** (`cd backend && pytest -v`), 15 for Milestone 1 and 30 for Milestone 2. The tests use an in-memory SQLite database and call the reminder engine directly with a controlled clock, so they are fast and repeatable.

## Expected results from the guide (Step 7)

| Test | Expected result | How it is checked | Result |
|---|---|---|---|
| Add medicine | Saved successfully | `test_add_medicine_saved`, `test_medicine_validation` | Pass |
| Edit and delete medicine, search, filter | Updated, removed, found | `test_edit_search_filter_delete`, `test_delete_blocked_once_history_exists` | Pass |
| Create schedule | Timings saved correctly | `test_schedule_saved_with_multiple_times`, `test_schedule_validation`, `test_schedule_update_and_pause` | Pass |
| Multiple doses, same medicine | One dose record per time | `test_multiple_doses_same_medicine` | Pass |
| Weekly days, end date | Only on chosen days, stops after end date | `test_weekly_schedule_only_on_chosen_days`, `test_end_date_stops_reminders` | Pass |
| Reminder generation | Triggered at configured time | `test_reminder_generated_at_configured_time_only` | Pass |
| No duplicate reminders | Running the engine twice sends one | `test_no_duplicate_reminders` | Pass |
| Inactive schedule or discontinued medicine | No new reminders | `test_inactive_schedule_or_discontinued_medicine_gives_no_reminder` | Pass |
| Server was down | Old doses recorded as missed, no late reminder | `test_server_downtime_catch_up_records_missed_without_reminder`, `test_new_schedule_does_not_create_missed_doses_for_earlier_today` | Pass |
| Taken action | Status updated, time saved | `test_taken_action` | Pass |
| Missed action | Missed dose recorded | `test_missed_action` | Pass |
| Snooze action | Reminder postponed, sent again, limit of 3 | `test_snooze_postpones_then_reminds_again`, `test_snooze_limit` | Pass |
| Unanswered reminder | Becomes missed and the patient is notified | `test_unanswered_reminder_becomes_missed_and_notifies` | Pass |
| Notification records | All four types stored; device token saved; no-token status | `test_device_token_and_notification_flow`, `test_no_token_status` | Pass |
| Email and SMS channels (optional) | Skipped without keys, sent when set, failures never break a reminder | `test_email_and_sms_channels_are_skipped_without_keys`, `test_email_and_sms_are_sent_when_configured`, `test_channel_failure_never_breaks_a_reminder` | Pass |
| History tracking | Correct records; daily, weekly, monthly filters | `test_history_day_week_month_filters`, `test_dashboard_shows_upcoming_dose` | Pass |
| Unauthorized access | Other patients' data is blocked | `test_unauthorized_access_to_medication_records`, `test_cannot_act_on_someone_elses_dose`, `test_history_is_private` | Pass |

## Checks that need a person (cannot be automated)

Fill in the date and result as you test.

| Check | Steps | Expected | Result |
|---|---|---|---|
| Push notification on a device | Set up Firebase (README). Alerts page, **Turn on alerts**, allow. Add a schedule 2 minutes ahead. | Browser notification appears, also when the tab is in the background | |
| Push on a phone | Open the app on the phone's Chrome, turn on alerts, repeat | Notification appears on the phone | |
| Email (optional) | Set `SENDGRID_API_KEY` and `SENDGRID_FROM_EMAIL`, wait for a reminder | Email received | |
| SMS (optional) | Set the three `TWILIO_*` values, patient phone in `+91...` format | SMS received | |
| Full workflow | Add Metformin, schedule 08:00 and 20:00, wait for the reminder, press Taken, open Dashboard and History | Status shows on both | |


## Milestones 3 and 4 and notifications (78 tests in total, all passing)
Run: `cd backend && pytest -q`

| Feature | Test (file) |
|---|---|
| Prescription parsing: names, fuzzy typo fix, strength, BD/OD/1-0-1, duration, quantity, instructions, condition, doctor, dates | `test_milestone3.py::test_parser_extracts_medicines` and related |
| Medicine strip: pack expiry | `test_medicine_label_pack_expiry` |
| Real Tesseract on a generated prescription image (skipped if not installed) | `test_real_tesseract_reads_an_image` |
| Bad/oversized uploads rejected, patient-only, private prescriptions | `test_scan_rejects_bad_files`, `test_ocr_is_patient_only`, `test_prescription_is_private` |
| Confirm creates prescription + medicines + schedules | `test_parse_text_and_confirm_creates_everything` |
| Refill math (60 tablets, 2 a day = 30 days), low/critical/out, manual refill/count, taken doses reduce stock, unit override | `test_refill_*`, `test_low_stock_and_manual_refill`, `test_taken_doses_reduce_stock`, `test_stock_settings_override_units` |
| Refill alert to patient and caregiver once per day | `test_refill_alert_goes_to_patient_and_caregiver_once_a_day` |
| Prescription expiry alerts | `test_prescription_expiry_alerts` |
| Caregiver missed-dose + emergency alert | `test_caregiver_is_told_about_missed_dose_and_emergency` |
| Channel status and test endpoint, email via SMTP | `test_channel_status_and_test_endpoint`, `test_email_goes_out_via_smtp_when_configured` |
| Adherence numbers, streaks, trend, timing, insights | `test_milestone4.py::test_adherence_numbers_streaks_and_trend` |
| Weekly/monthly report, caregiver overview access control | `test_weekly_and_monthly_report`, `test_caregiver_overview_respects_assignment` |
| Admin analytics, settings change behaviour, validation, channel switch | `test_admin_*` |

## Performance (measured)
`python backend/scripts/perf_check.py http://localhost:8000 10 15` (10 users in parallel). Run on the build machine with SQLite and one worker: 151 requests/second, 0 errors, median 37 to 91 ms and p95 53 to 122 ms across the six main endpoints. Re-run it on your own laptop with PostgreSQL and put your numbers in the presentation.

## Not automated
Real Gmail/Firebase/Twilio delivery, camera capture on a phone, browser notification permission, Docker/Render deployment, and handwriting accuracy need a person to try them.
