/**
 * Utility functions for syncing PillSync medication schedules with Google Calendar
 * and exporting universal iCalendar (.ics) notification files.
 */

export function buildGoogleCalendarUrl({
  medicineName,
  dosage,
  timeStr = '08:00',
  frequency = 'Daily',
  instructions = '',
  mealRelation = '',
  repeatDays = 'Daily',
}) {
  const cleanTitle = `💊 PillSync Reminder: ${medicineName} (${dosage || '1 dose'})`
  
  const cleanDetails = [
    `🏥 PillSync Medication Reminder Platform`,
    `Medicine: ${medicineName}`,
    `Prescribed Dosage: ${dosage || 'Prescribed dose'}`,
    `Scheduled Time: ${timeStr}`,
    mealRelation ? `Meal Relation: ${mealRelation} food` : null,
    instructions ? `Instructions: ${instructions}` : 'Take with water as prescribed.',
    `Frequency: ${frequency}`,
    `\nLog your dose on PillSync: http://127.0.0.1:5173/patient`,
  ].filter(Boolean).join('\n')

  // Generate event date for today with scheduled time
  const [hours, minutes] = (timeStr || '08:00').split(':')
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), parseInt(hours || '8', 10), parseInt(minutes || '0', 10), 0)
  const end = new Date(start.getTime() + 15 * 60 * 1000) // 15-minute slot

  // Format in UTC for Google Calendar: YYYYMMDDTHHmmssZ
  const pad = (n) => String(n).padStart(2, '0')
  const toUtcString = (d) => {
    return (
      d.getUTCFullYear() +
      pad(d.getUTCMonth() + 1) +
      pad(d.getUTCDate()) +
      'T' +
      pad(d.getUTCHours()) +
      pad(d.getUTCMinutes()) +
      pad(d.getUTCSeconds()) +
      'Z'
    )
  }

  const datesParam = `${toUtcString(start)}/${toUtcString(end)}`

  // Recurrence rule: repeat daily or weekdays
  const recurParam =
    repeatDays === 'Weekdays'
      ? 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
      : 'RRULE:FREQ=DAILY'

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: cleanTitle,
    details: cleanDetails,
    dates: datesParam,
    recur: recurParam,
  })

  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

export function downloadICalendar(schedules = [], patientName = 'Patient') {
  const pad = (n) => String(n).padStart(2, '0')
  const toUtcString = (d) => {
    return (
      d.getUTCFullYear() +
      pad(d.getUTCMonth() + 1) +
      pad(d.getUTCDate()) +
      'T' +
      pad(d.getUTCHours()) +
      pad(d.getUTCMinutes()) +
      pad(d.getUTCSeconds()) +
      'Z'
    )
  }

  const now = new Date()
  const stamp = toUtcString(now)

  let icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PillSync Healthcare//Medication Reminder System//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:PillSync Medications (${patientName})`,
    'X-WR-TIMEZONE:UTC',
  ]

  const items = schedules.length > 0 ? schedules : [
    {
      medicine_name: 'Metformin',
      dosage: '500 mg',
      time_str: '08:00',
      repeat_days: 'Daily',
    },
    {
      medicine_name: 'Amlodipine',
      dosage: '5 mg',
      time_str: '14:00',
      repeat_days: 'Daily',
    },
    {
      medicine_name: 'Atorvastatin',
      dosage: '20 mg',
      time_str: '21:00',
      repeat_days: 'Daily',
    }
  ]

  items.forEach((s, idx) => {
    const medName = s.medicine_name || s.name || 'Medication'
    const dosage = s.dosage || 'Prescribed dose'
    const timeStr = s.time_str || '08:00'
    const [h, m] = timeStr.split(':')

    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), parseInt(h || '8', 10), parseInt(m || '0', 10), 0)
    const end = new Date(start.getTime() + 15 * 60 * 1000)

    const rrule = s.repeat_days === 'Weekdays'
      ? 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
      : 'RRULE:FREQ=DAILY'

    icsLines = icsLines.concat([
      'BEGIN:VEVENT',
      `UID:pillsync-${s.id || idx}-${Date.now()}@pillsync.health`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toUtcString(start)}`,
      `DTEND:${toUtcString(end)}`,
      rrule,
      `SUMMARY:💊 PillSync Reminder: ${medName} (${dosage})`,
      `DESCRIPTION:PillSync Medication Reminder\\nMedicine: ${medName}\\nDosage: ${dosage}\\nScheduled Time: ${timeStr}\\n\\nTake with water as prescribed. Log dose on PillSync: http://127.0.0.1:5173/patient`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'TRIGGER:-PT10M',
      'ACTION:DISPLAY',
      `DESCRIPTION:Time to take ${medName} (${dosage})`,
      'END:VALARM',
      'END:VEVENT',
    ])
  })

  icsLines.push('END:VCALENDAR')

  const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', `pillsync_medication_schedules.ics`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
