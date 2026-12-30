import test from "node:test";
import assert from "node:assert/strict";
import { buildMedicineCalendar } from "./calendarExport.js";

const medicine = (overrides = {}) => ({
  medicine_id: "medicine-1",
  name: "Metformin",
  strength: "500 mg",
  dosage_amount: "1",
  dosage_unit: "tablet",
  status: "active",
  reminders_enabled: true,
  start_date: "2026-11-20",
  end_date: "2026-12-03",
  timing_slots: [{ period: "morning", time: "08:30" }, { period: "night", time: "20:00" }],
  ...overrides,
});

test("exports enabled active dose times as daily events through the course end date", () => {
  const calendar = buildMedicineCalendar([medicine()], "2026-12-01");

  assert.equal((calendar.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(calendar, /DTSTART:20261201T083000/);
  assert.match(calendar, /DTSTART:20261201T200000/);
  assert.match(calendar, /RRULE:FREQ=DAILY;UNTIL=20261203T235959/);
  assert.match(calendar, /TRIGGER:-PT0M/);
  assert.match(calendar, /SUMMARY:PillSync: Metformin - 500 mg - 1 tablet/);
});

test("omits disabled, completed, and expired medicine reminders", () => {
  const calendar = buildMedicineCalendar([
    medicine({ medicine_id: "disabled", reminders_enabled: false }),
    medicine({ medicine_id: "completed", status: "completed" }),
    medicine({ medicine_id: "expired", end_date: "2026-11-30" }),
  ], "2026-12-01");

  assert.equal(calendar, "");
});

test("escapes event text and clamps old course start dates to today", () => {
  const calendar = buildMedicineCalendar([
    medicine({ name: "Dose, morning; dose\\night\nsecond line", timing_slots: [{ time: "08:30" }] }),
  ], "2026-12-01");

  assert.match(calendar, /DTSTART:20261201T083000/);
  assert.match(calendar, /SUMMARY:PillSync: Dose\\, morning\\; dose\\\\night\\nsecond line/);
  assert.match(calendar, /\r\n /);
});
