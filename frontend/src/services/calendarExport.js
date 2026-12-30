import { formatMedicineDose } from "./medicines.js";

function escapeCalendarText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");
}

function foldCalendarLine(line) {
  let folded = "";
  let segment = "";
  let byteLength = 0;
  for (const character of line) {
    const characterLength = new TextEncoder().encode(character).length;
    if (byteLength + characterLength > 75) {
      folded += `${segment}\r\n `;
      segment = "";
      byteLength = 1;
    }
    segment += character;
    byteLength += characterLength;
  }
  return folded + segment;
}

function calendarDate(value, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
    throw new Error(`Invalid ${label} in a medicine schedule.`);
  }
  return value.replace(/-/g, "");
}

function calendarTime(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::00)?$/.exec(value || "");
  if (!match) throw new Error("A medicine has an invalid scheduled time.");
  return `${match[1]}${match[2]}00`;
}

function calendarLocalDate(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

export function buildMedicineCalendar(medicines, today = calendarLocalDate(new Date())) {
  const todayValue = calendarDate(today, "export date");
  const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PillSync//Medication reminders//EN",
    "CALSCALE:GREGORIAN",
  ];
  let eventCount = 0;

  for (const medicine of medicines) {
    if (medicine.status !== "active" || !medicine.reminders_enabled) continue;

    const endDate = calendarDate(medicine.end_date, "end date");
    if (endDate < todayValue) continue;
    const startDate = calendarDate(medicine.start_date, "start date");
    const firstDate = startDate < todayValue ? todayValue : startDate;
    if (firstDate > endDate) continue;

    const dose = formatMedicineDose(medicine) || "Dose not recorded";
    const details = `Time to take ${medicine.name} (${dose}).`;
    const medicineId = String(medicine.medicine_id || medicine.name).replace(/[^A-Za-z0-9._-]/g, "-");

    for (const slot of medicine.timing_slots || []) {
      const time = calendarTime(slot.time);
      lines.push(
        "BEGIN:VEVENT",
        `UID:${medicineId}-${firstDate}-${time}@pillsync.local`,
        `DTSTAMP:${timestamp}`,
        `DTSTART:${firstDate.replace(/-/g, "")}T${time}`,
        "DURATION:PT5M",
        `RRULE:FREQ=DAILY;UNTIL=${endDate}T235959`,
        `SUMMARY:${escapeCalendarText(`PillSync: ${medicine.name} - ${dose}`)}`,
        `DESCRIPTION:${escapeCalendarText(details)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT0M",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeCalendarText(details)}`,
        "END:VALARM",
        "END:VEVENT",
      );
      eventCount += 1;
    }
  }

  if (!eventCount) return "";
  lines.push("END:VCALENDAR");
  return `${lines.map(foldCalendarLine).join("\r\n")}\r\n`;
}
