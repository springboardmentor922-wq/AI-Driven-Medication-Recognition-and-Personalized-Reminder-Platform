// Google Calendar & iCalendar (.ics) Dosage Reminder Utilities

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatDateCompact(dateStr) {
  if (!dateStr) {
    const now = new Date();
    return `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  }
  return String(dateStr).replace(/-/g, "").slice(0, 8);
}

function parseTimeHHMM(timeStr = "08:30") {
  const [hRaw, mRaw] = String(timeStr || "08:30").split(":");
  const h = Math.min(23, Math.max(0, parseInt(hRaw, 10) || 8));
  const m = Math.min(59, Math.max(0, parseInt(mRaw, 10) || 0));
  return { h, m };
}

function addMinutes(h, m, deltaMinutes = 15) {
  const total = h * 60 + m + deltaMinutes;
  const endH = Math.floor(total / 60) % 24;
  const endM = total % 60;
  return { h: endH, m: endM };
}

function buildDailyRRule(endDate = "") {
  if (endDate) {
    return `RRULE:FREQ=DAILY;UNTIL=${formatDateCompact(endDate)}T235959Z`;
  }
  return "RRULE:FREQ=DAILY;COUNT=30";
}

export function getUserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
  } catch {
    return "Asia/Kolkata";
  }
}

/**
 * Build a direct "Add to Google Calendar" URL for a recurring daily dosage reminder.
 */
export function buildGoogleCalendarDoseUrl({
  medicineName,
  strength = "",
  dosagePerIntake = 1,
  dosageUnit = "tablet",
  scheduledTime = "08:30",
  instructions = "",
  usage = "",
  startDate = "",
  endDate = "",
}) {
  const dateCompact = formatDateCompact(startDate);
  const { h, m } = parseTimeHHMM(scheduledTime);
  const end = addMinutes(h, m, 15);

  const startStamp = `${dateCompact}T${pad2(h)}${pad2(m)}00`;
  const endStamp = `${dateCompact}T${pad2(end.h)}${pad2(end.m)}00`;

  const title = `💊 Take ${medicineName}${strength ? ` (${strength})` : ""}`;
  const detailLines = [
    `Medication: ${medicineName}${strength ? ` (${strength})` : ""}`,
    `Dosage: ${dosagePerIntake} ${dosageUnit}(s)`,
    `Scheduled Time: ${pad2(h)}:${pad2(m)}`,
  ];
  if (instructions) detailLines.push(`Instructions: ${instructions}`);
  if (usage) detailLines.push(`Medical Usage: ${usage}`);
  detailLines.push("", "Scheduled via PillSync Medication Management Portal.");

  const rrule = buildDailyRRule(endDate);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${startStamp}/${endStamp}`,
    details: detailLines.join("\n"),
    recur: rrule,
    ctz: getUserTimeZone(),
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeICS(text = "") {
  return String(text)
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/**
 * Generate an RFC 5545 .ics calendar file with VALARM notifications
 * for importing all daily dosage reminders into Google Calendar at once.
 */
export function generateMedicationICS(items = []) {
  const tz = getUserTimeZone();
  const dtStamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PillSync//Medication Dosage Reminders//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:PillSync Dosage Reminders",
    `X-WR-TIMEZONE:${tz}`,
  ];

  items.forEach((item, index) => {
    const dateCompact = formatDateCompact(item.startDate);
    const { h, m } = parseTimeHHMM(item.scheduledTime);
    const end = addMinutes(h, m, 15);
    const startStamp = `${dateCompact}T${pad2(h)}${pad2(m)}00`;
    const endStamp = `${dateCompact}T${pad2(end.h)}${pad2(end.m)}00`;

    const summary = `Take ${item.medicineName}${item.strength ? ` (${item.strength})` : ""}`;
    const descParts = [
      `Dosage: ${item.dosagePerIntake || 1} ${item.dosageUnit || "tablet"}(s)`,
      item.instructions ? `Instructions: ${item.instructions}` : "",
      item.usage ? `Medical Usage: ${item.usage}` : "",
      "Reminder from PillSync Portal",
    ].filter(Boolean);

    const rrule = buildDailyRRule(item.endDate);

    const uid = `pillsync-${item.id || index}-${pad2(h)}${pad2(m)}@pillsync.local`;

    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=${tz}:${startStamp}`,
      `DTEND;TZID=${tz}:${endStamp}`,
      rrule,
      `SUMMARY:${escapeICS(summary)}`,
      `DESCRIPTION:${escapeICS(descParts.join("\n"))}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeICS(summary)}`,
      "TRIGGER:PT0M",
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:Upcoming dose in 5 min: ${escapeICS(summary)}`,
      "TRIGGER:-PT5M",
      "END:VALARM",
      "END:VEVENT"
    );
  });

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadMedicationICS(items = [], filename = "pillsync-dosage-reminders.ics") {
  if (typeof window === "undefined" || items.length === 0) return false;
  const icsContent = generateMedicationICS(items);
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
