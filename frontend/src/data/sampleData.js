export const patientMedications = [
  { name: 'Vitamin D3', detail: '1 softgel · With breakfast', time: '8:00 AM', status: 'Taken', tone: 'green', initials: 'D' },
  { name: 'Lisinopril', detail: '10 mg · With water', time: '9:00 AM', status: 'Taken', tone: 'green', initials: 'L' },
  { name: 'Omega-3', detail: '1 capsule · With lunch', time: '1:00 PM', status: 'Upcoming', tone: 'blue', initials: 'O' },
  { name: 'Calcium', detail: '1 tablet · With dinner', time: '7:00 PM', status: 'Upcoming', tone: 'blue', initials: 'C' },
]

export const caregiverPatients = [
  { name: 'Jamie Parker', initials: 'JP', detail: '3 medications today', status: 'On track', tone: 'green', next: '1:00 PM' },
  { name: 'Evelyn Brooks', initials: 'EB', detail: '4 medications today', status: '1 reminder due', tone: 'orange', next: '12:30 PM' },
  { name: 'Noah Williams', initials: 'NW', detail: '2 medications today', status: 'On track', tone: 'green', next: '3:00 PM' },
]

export const adminUsers = [
  { name: 'Jamie Parker', initials: 'JP', email: 'jamie.parker@example.com', role: 'Patient', joined: 'Nov 24, 2026', status: 'Active', tone: 'blue' },
  { name: 'Morgan Lee', initials: 'ML', email: 'morgan.lee@example.com', role: 'Caregiver', joined: 'Nov 22, 2026', status: 'Active', tone: 'purple' },
  { name: 'Evelyn Brooks', initials: 'EB', email: 'evelyn.brooks@example.com', role: 'Patient', joined: 'Nov 20, 2026', status: 'Active', tone: 'peach' },
  { name: 'Noah Williams', initials: 'NW', email: 'noah.williams@example.com', role: 'Patient', joined: 'Nov 18, 2026', status: 'Pending', tone: 'green' },
]

export const weekAdherence = [
  { day: 'Mon', value: 88 },
  { day: 'Tue', value: 100 },
  { day: 'Wed', value: 82 },
  { day: 'Thu', value: 94 },
  { day: 'Fri', value: 76 },
  { day: 'Sat', value: 100 },
  { day: 'Sun', value: 90 },
]
