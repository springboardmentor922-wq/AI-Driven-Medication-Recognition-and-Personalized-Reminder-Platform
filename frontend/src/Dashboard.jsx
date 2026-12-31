import API_BASE_URL from './apiConfig'
import PushRegistration from "./PushRegistration";
import Milestone3 from "./Milestone3";
import { useEffect, useState } from 'react'

function Dashboard({ role, onLogout }) {
  const [medications, setMedications] = useState([])
  const [newMedicine, setNewMedicine] = useState({
    medication_name: '',
    dosage: '',
    frequency: 'Daily',
    medication_type: '',
    total_quantity: '',
    health_condition: '',
    instructions: '',
    start_date: '',
    end_date: ''
  })
  const [medicineMessage, setMedicineMessage] = useState('')
  const [savingMedicine, setSavingMedicine] = useState(false)
  const [editingMedicine, setEditingMedicine] = useState(null)
  const [busyMedicine, setBusyMedicine] = useState(false)
  const [medicineActionMessage, setMedicineActionMessage] = useState('')


  const [scheduleForm, setScheduleForm] = useState({ medication: '', time: '08:00', days: [0,1,2,3,4,5,6] })
  const [scheduleMessage, setScheduleMessage] = useState('')
  const [savingSchedule, setSavingSchedule] = useState(false)
  const [busyDose, setBusyDose] = useState(null)
  const [editingProfile, setEditingProfile] = useState(false)
  const [profileForm, setProfileForm] = useState({
    date_of_birth: '',
    contact_number: ''
  })
  const [patientProfile, setPatientProfile] = useState(null)
  const [caregiverProfile, setCaregiverProfile] = useState(null)
  const [editingCaregiverProfile, setEditingCaregiverProfile] = useState(false)
  const [caregiverProfileForm, setCaregiverProfileForm] = useState({
    contact_number: ''
  })
  const [activeSection, setActiveSection] = useState('patient-home')
  const [doses, setDoses] = useState([])

  // PILLSYNC_HISTORY_FILTER
  const [historyPeriod, setHistoryPeriod] = useState('daily')
  const [historyStatus, setHistoryStatus] = useState('all')

  const filteredHistory = doses.filter((dose) => {
    if (!dose.scheduled_date) return false

    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const doseDate = new Date(`${dose.scheduled_date}T00:00:00`)

    if (Number.isNaN(doseDate.getTime()) || doseDate > today) return false

    let start = new Date(today)

    if (historyPeriod === 'weekly') {
      start.setDate(today.getDate() - 6)
    } else if (historyPeriod === 'monthly') {
      start = new Date(today.getFullYear(), today.getMonth(), 1)
    }

    const matchesStatus =
      historyStatus === 'all' ||
      dose.status?.toLowerCase() === historyStatus

    return doseDate >= start && matchesStatus
  })

  const [healthConditions, setHealthConditions] = useState([])
  const [notifications, setNotifications] = useState([])
  const [reminders, setReminders] = useState([])
  const [assignedPatients, setAssignedPatients] = useState([])
  const [selectedPatient, setSelectedPatient] = useState(null)
  
  const [medicationMonitoring, setMedicationMonitoring] = useState(null)
  const [caregiverSummary, setCaregiverSummary] = useState(null)
  const [caregiverAlerts, setCaregiverAlerts] = useState([]);
  const [adminStats, setAdminStats] = useState(null)
  const [adminUsers, setAdminUsers] = useState([])
  const [adminAssignments, setAdminAssignments] = useState([])
  const [adminPatients, setAdminPatients] = useState([])
  const [adminCaregivers, setAdminCaregivers] = useState([])
  const [adminSelectedPatient, setAdminSelectedPatient] = useState('')
  const [adminSelectedCaregiver, setAdminSelectedCaregiver] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const getToken = () => localStorage.getItem('access_token')

  const authHeaders = () => ({
    Authorization: `Bearer ${getToken()}`,
  })

  const api = async (path, options = {}) => {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: { ...authHeaders(), ...(options.body ? { 'Content-Type': 'application/json' } : {}) }
    })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      throw new Error(typeof data.detail === 'string' ? data.detail : `Request failed (${response.status})`)
    }
    return response.status === 204 ? null : response.json()
  }



  const startMedicineEdit = (m) => {
    setMedicineActionMessage('')
    setEditingMedicine({
      ...m,
      medication_type: m.medication_type ?? '',
      total_quantity: m.total_quantity ?? '',
      health_condition: m.health_condition ?? '',
      instructions: m.instructions ?? '',
      end_date: m.end_date ?? ''
    })
  }

  const saveMedicineEdit = async (event) => {
    event.preventDefault()
    if (!editingMedicine || busyMedicine) return
    setBusyMedicine(true)
    setMedicineActionMessage('')
    try {
      const m = editingMedicine
      const updated = await api(`/patient/medications/${m.medication_id}`, {
        method: 'PUT',
        body: JSON.stringify({
          medication_name: m.medication_name,
          medication_type: m.medication_type || null,
          dosage: m.dosage,
          total_quantity: m.total_quantity === '' ? null : Number(m.total_quantity),
          frequency: m.frequency,
          health_condition: m.health_condition || null,
          instructions: m.instructions || null,
          start_date: m.start_date,
          end_date: m.end_date || null
        })
      })
      setMedications(prev => prev.map(item =>
        item.medication_id === updated.medication_id ? updated : item
      ))
      setEditingMedicine(null)
      setMedicineActionMessage('Medication updated successfully.')
    } catch (err) {
      setMedicineActionMessage(err.message)
    } finally {
      setBusyMedicine(false)
    }
  }

  const deactivateMedication = async (m) => {
    if (busyMedicine || !window.confirm(`Deactivate ${m.medication_name}?`)) return
    setBusyMedicine(true)
    setMedicineActionMessage('')
    try {
      await api(`/patient/medications/${m.medication_id}`, {method:'DELETE'})
      setMedications(prev => prev.map(item =>
        item.medication_id === m.medication_id
          ? {...item, is_active:false} : item
      ))
      setEditingMedicine(null)
      setMedicineActionMessage('Medication deactivated successfully.')
    } catch (err) {
      setMedicineActionMessage(err.message)
    } finally {
      setBusyMedicine(false)
    }
  }
    const createOCRMedication = async (medicine) => {
    const created = await api('/patient/medications/', {
      method: 'POST',
      body: JSON.stringify(medicine)
    })

    setMedications(previous => [...previous, created])

    return created
  }

  const createMedication = async (event) => {
    event.preventDefault()
    if (savingMedicine) return
    setMedicineMessage('')
    setSavingMedicine(true)

    try {
      const created = await api('/patient/medications/', {
        method: 'POST',
        body: JSON.stringify({
          medication_name: newMedicine.medication_name,
          dosage: newMedicine.dosage,
          frequency: newMedicine.frequency,
          medication_type: newMedicine.medication_type || null,
          total_quantity: newMedicine.total_quantity === '' ? null : Number(newMedicine.total_quantity),
          health_condition: newMedicine.health_condition || null,
          instructions: newMedicine.instructions || null,
          start_date: newMedicine.start_date,
          end_date: newMedicine.end_date || null
        })
      })

      setMedications(previous => [...previous, created])
      setNewMedicine({
        medication_name: '',
        dosage: '',
        frequency: 'Daily',
        medication_type: '',
        total_quantity: '',
        health_condition: '',
        instructions: '',
        start_date: '',
        end_date: ''
      })
      setMedicineMessage('Medication created successfully.')
    } catch (err) {
      setMedicineMessage(err.message)
    } finally {
      setSavingMedicine(false)
    }
  }

  const createSchedule = async (event) => {
    event.preventDefault()
    if (savingSchedule) return
    setSavingSchedule(true)
    setScheduleMessage('')
    try {
      await api(`/patient/medications/${scheduleForm.medication}/schedules`, {
        method: 'POST',
        body: JSON.stringify({ scheduled_times: [scheduleForm.time], days_of_week: scheduleForm.days })
      })
      setScheduleMessage('Schedule saved. Doses appear after scheduler generation.')
    } catch (err) { setScheduleMessage(err.message) }
    finally { setSavingSchedule(false) }
  }

  const updateDoseAction = async (id, status) => {
    setBusyDose(id)
    try {
      await api(`/patient/doses/${id}/action?status=${encodeURIComponent(status)}`, { method: 'PUT' })
      const fresh = await api('/patient/doses/')
      setDoses(fresh)
    } catch (err) { setError(err.message) }
    finally { setBusyDose(null) }
  }

  const fetchPatientDetails = async (patientId) => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/caregiver/patients/${patientId}`,
        { headers: authHeaders() }
      )

      if (!response.ok) throw new Error('Unable to load patient details.')

      setSelectedPatient(await response.json())
    } catch (err) {
      setError(err.message)
    }
  }

  const fetchMedicationMonitoring = async (patientId) => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/caregiver/patients/${patientId}/medication-monitoring`,
        { headers: authHeaders() }
      )

      if (!response.ok) throw new Error('Unable to load medication monitoring.')

      setMedicationMonitoring(await response.json())
    } catch (err) {
      setError(err.message)
    }
  }

  const fetchCaregiverSummary = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/caregiver/dashboard/summary`,
        { headers: authHeaders() }
      )

      if (!response.ok) throw new Error('Unable to load caregiver summary.')

      setCaregiverSummary(await response.json())
    } catch (err) {
      setError(err.message)
    }
  }

  const fetchCaregiverAlerts = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/caregiver/alerts`,
        { headers: authHeaders() }
      )

      if (!response.ok) {
        throw new Error('Unable to load caregiver alerts.')
      }

      const data = await response.json()
      setCaregiverAlerts(data.alerts || [])
    } catch (err) {
      setError(err.message)
    }
  }

  // PILLSYNC_DOSE_POLL
  useEffect(() => {
    if (role !== 'patient') return

    let cancelled = false
    let inFlight = false

    const refreshDoses = async () => {
      if (inFlight) return
      inFlight = true

      try {
        const response = await fetch(
          `${API_BASE_URL}/patient/doses/`,
          { headers: authHeaders() }
        )

        if (!response.ok) return

        const data = await response.json()

        if (!cancelled) {
          setDoses(data)
        }
      } catch (err) {
        console.error('Dose refresh failed:', err)
      } finally {
        inFlight = false
      }
    }

    const interval = setInterval(refreshDoses, 30000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [role])

  // PILLSYNC_NOTIFICATION_POLL
  useEffect(() => {
    if (role !== 'patient') return

    let cancelled = false
    let inFlight = false

    const refreshNotifications = async () => {
      if (inFlight) return
      inFlight = true

      try {
        const response = await fetch(
          `${API_BASE_URL}/patient/notifications/`,
          { headers: authHeaders() }
        )

        if (!response.ok) return

        const data = await response.json()

        if (!cancelled) {
          setNotifications(data)
        }
      } catch (err) {
        console.error('Notification refresh failed:', err)
      } finally {
        inFlight = false
      }
    }

    const interval = setInterval(refreshNotifications, 30000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [role])

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true)
      setError('')

      try {
        const headers = authHeaders()
        if (role === 'admin') {
  const response = await fetch(
    `${API_BASE_URL}/admin/dashboard`,
    { headers }
  )

  if (!response.ok) {
    throw new Error('Unable to load admin dashboard statistics.')
  }

  const data = await response.json()
  setAdminStats(data)
  const usersResponse = await fetch(
  `${API_BASE_URL}/admin/users`,
  { headers }
)

if (!usersResponse.ok) {
  throw new Error('Unable to load registered users.')
}

const usersData = await usersResponse.json()
setAdminUsers(usersData.users || [])
const patientsResponse = await fetch(
  `${API_BASE_URL}/admin/patients`,
  { headers }
)

if (!patientsResponse.ok) {
  throw new Error('Unable to load registered patients.')
}

const patientsData = await patientsResponse.json()
setAdminPatients(patientsData.patients || [])
const caregiversResponse = await fetch(
  `${API_BASE_URL}/admin/caregivers`,
  { headers }
)

if (!caregiversResponse.ok) {
  throw new Error('Unable to load registered caregivers.')
}

const caregiversData = await caregiversResponse.json()
setAdminCaregivers(caregiversData.caregivers || [])
const assignmentsResponse = await fetch(
  `${API_BASE_URL}/admin/assignments`,
  { headers }
)

if (!assignmentsResponse.ok) {
  throw new Error('Unable to load caregiver assignments.')
}

const assignmentsData = await assignmentsResponse.json()
setAdminAssignments(assignmentsData.assignments || [])
}

        if (role === 'patient') {
            const profileResponse = await fetch(
  `${API_BASE_URL}/patient/profile`,
  { headers }
)

if (!profileResponse.ok) {
  const errorData = await profileResponse.text()
  console.log('Patient profile error:', profileResponse.status, errorData)
  throw new Error('Unable to load patient profile: ' + errorData)
}

const profileData = await profileResponse.json()
setPatientProfile(profileData)
          const endpoints = [
            '/patient/medications/',
            '/patient/doses/',
            '/patient/health-conditions/',
            '/patient/notifications/',
            '/patient/reminders/',
          ]

          const responses = await Promise.all(
            endpoints.map((endpoint) =>
              fetch(`${API_BASE_URL}${endpoint}`, { headers })
            )
          )

          if (responses.some((response) => !response.ok)) {
            throw new Error('Unable to load all patient dashboard data.')
          }

          const [
            medicationData,
            doseData,
            conditionData,
            notificationData,
            reminderData,
          ] = await Promise.all(responses.map((response) => response.json()))

          setMedications(medicationData)
          setDoses(doseData)
          setHealthConditions(conditionData.health_conditions || [])
          setNotifications(notificationData)
          setReminders(reminderData)
        }

        if (role === 'caregiver') {
            const profileResponse = await fetch(
    `${API_BASE_URL}/caregiver/profile`,
    { headers }
  )

  if (!profileResponse.ok) {
    throw new Error('Unable to load caregiver profile.')
  }

  const caregiverData = await profileResponse.json()
  setCaregiverProfile(caregiverData)
  const response = await fetch(
    `${API_BASE_URL}/caregiver/assigned-patients`,
    { headers }
  )

  if (!response.ok) throw new Error('Unable to load assigned patients.')

  const data = await response.json()
  setAssignedPatients(data.assigned_patients)

  await fetchCaregiverSummary()
  await fetchCaregiverAlerts()
}
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    fetchDashboardData()
  }, [role])

  const today = new Date()
  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')

  const getMedicationStatus = (medication) => {
    if (medication.is_active === false) return 'Inactive'
    if (medication.end_date && medication.end_date < todayString) return 'Expired'
    if (medication.start_date && medication.start_date > todayString) return 'Upcoming'
    return 'Active'
  }

  const activeMedications = medications.filter(
    (medication) => getMedicationStatus(medication) === 'Active'
  )

  const takenDoses = doses.filter(
    (dose) => dose.status?.toLowerCase() === 'taken'
  )

  const missedDoses = doses.filter(
    (dose) => dose.status?.toLowerCase() === 'missed'
  )

  const skippedDoses = doses.filter(
    (dose) => dose.status?.toLowerCase() === 'skipped'
  )

  const totalRecordedDoses = takenDoses.length + missedDoses.length + skippedDoses.length

  const adherence = totalRecordedDoses > 0
    ? Math.round((takenDoses.length / totalRecordedDoses) * 100)
    : 0

  const todayDoses = doses.filter(
    (dose) => dose.scheduled_date === todayString
  )

  const todayReminders = reminders.filter(
    (reminder) => reminder.reminder_date === todayString
  )

  const scrollToSection = (sectionId) => {
  setActiveSection(sectionId)

  document.getElementById(sectionId)?.scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  })
}
useEffect(() => {
  const sectionIds = [
    'patient-home',
    'my-medicines',
    'milestone3',
    'my-profile',
    'medication-schedule',
    'dose-history',
    'health-conditions',
    'notifications',
  ]

  const handleScroll = () => {
    let currentSection = 'patient-home'

    sectionIds.forEach((sectionId) => {
      const section = document.getElementById(sectionId)

      if (section && section.getBoundingClientRect().top <= 150) {
        currentSection = sectionId
      }
    })

    setActiveSection(currentSection)
  }

  window.addEventListener('scroll', handleScroll)

  return () => {
    window.removeEventListener('scroll', handleScroll)
  }
}, [])
  const formatTime = (time) => {
    if (!time) return 'Time not set'

    const [hours, minutes] = time.split(':')
    const date = new Date()
    date.setHours(Number(hours), Number(minutes), 0, 0)

    return date.toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    })
  }

  const getDoseStatus = (medicationId) => {
    const dose = todayDoses.find(
      (item) => item.medication_id === medicationId
    )

    return dose?.status || 'Scheduled'
  }
const updatePatientProfile = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/patient/profile`, {
      method: 'PUT',
      headers: {
        ...authHeaders(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        date_of_birth: profileForm.date_of_birth || null,
        contact_number: profileForm.contact_number || null
      })
    })

    if (!response.ok) {
      const data = await response.json()
      throw new Error(data.detail || 'Unable to update patient profile.')
    }

    const updatedProfile = await response.json()
    setPatientProfile(updatedProfile)
    setEditingProfile(false)
  } catch (err) {
    setError(err.message)
  }
}
const updateCaregiverProfile = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/caregiver/profile`, {
      method: 'PUT',
      headers: {
        ...authHeaders(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contact_number: caregiverProfileForm.contact_number || null
      })
    })

    if (!response.ok) {
      const data = await response.json()
      throw new Error(data.detail || 'Unable to update caregiver profile.')
    }

    const updatedProfile = await response.json()
    setCaregiverProfile(updatedProfile)
    setEditingCaregiverProfile(false)
  } catch (err) {
    setError(err.message)
  }
}
const markNotificationAsRead = async (notificationId) => {
  try {
    const response = await fetch(
      `${API_BASE_URL}/patient/notifications/${notificationId}/read`,
      {
        method: 'PUT',
        headers: authHeaders(),
      }
    )

    if (!response.ok) {
      throw new Error('Unable to mark notification as read.')
    }

    setNotifications((previousNotifications) =>
      previousNotifications.map((notification) =>
        notification.notification_id === notificationId
          ? { ...notification, is_read: 'Read' }
          : notification
      )
    )
  } catch (err) {
    setError(err.message)
  }
}
const deleteNotification = async (notificationId) => {
  try {
    const response = await fetch(
      `${API_BASE_URL}/patient/notifications/${notificationId}`,
      {
        method: 'DELETE',
        headers: authHeaders(),
      }
    )

    if (!response.ok) {
      throw new Error('Unable to delete notification.')
    }

    setNotifications((previousNotifications) =>
      previousNotifications.filter(
        (notification) => notification.notification_id !== notificationId
      )
    )
  } catch (err) {
    setError(err.message)
  }
}
  if (role === 'patient') {
    return (
      <div className="patient-layout">

        <aside className="patient-sidebar">
          <div className="brand">
            <span className="brand-icon">💊</span>
            <span>PillSync</span>
          </div>

          <div className="sidebar-profile">
            <div className="profile-avatar">
  {patientProfile?.full_name
    ? patientProfile.full_name
        .split(' ')
        .map((name) => name[0])
        .join('')
        .toUpperCase()
    : 'P'}
</div>
            <div>
              <span className="patient-badge">Patient</span>
              <h3>{patientProfile?.full_name || 'Patient'}</h3>
              <p>{patientProfile?.email || 'Patient Account'}</p>
            </div>
          </div>

          <nav className="sidebar-nav">
            <button
  className={`nav-item ${activeSection === 'patient-home' ? 'active' : ''}`}
  onClick={() => scrollToSection('patient-home')}
>
              <span>⌂</span> Dashboard
            </button>
            <button
  className={`nav-item ${activeSection === 'my-medicines' ? 'active' : ''}`}
  onClick={() => scrollToSection('my-medicines')}
>
              <span>💊</span> My Medicines
            </button>
	    <button
  	       className={`nav-item ${activeSection === 'milestone3' ? 'active' : ''}`}
               onClick={() => scrollToSection('milestone3')}
            >
               <span>💊</span> Smart Medicine Tools
            </button>
              <button
  className={`nav-item ${activeSection === 'my-profile' ? 'active' : ''}`}
  onClick={() => scrollToSection('my-profile')}
>
  <span>👤</span> My Profile
</button>

            <button
  className={`nav-item ${activeSection === 'medication-schedule' ? 'active' : ''}`}
  onClick={() => scrollToSection('medication-schedule')}
>
              <span>▦</span> Medication Schedule
            </button>

            <button
  className={`nav-item ${activeSection === 'dose-history' ? 'active' : ''}`}
  onClick={() => scrollToSection('dose-history')}
>
              <span>◷</span> Medication History
            </button>

            <button
  className={`nav-item ${activeSection === 'health-conditions' ? 'active' : ''}`}
  onClick={() => scrollToSection('health-conditions')}
>
              <span>♡</span> Health Conditions
            </button>

            <button
  className={`nav-item ${activeSection === 'notifications' ? 'active' : ''}`}
  onClick={() => scrollToSection('notifications')}
>
  <span>♧</span>
  <span>Notifications</span>
  {notifications.filter(
    (item) => item.is_read === 'Unread'
  ).length > 0 && (
    <span className="notification-count">
      {notifications.filter(
        (item) => item.is_read === 'Unread'
      ).length}
    </span>
  )}
</button>
          </nav>

          <div className="sidebar-bottom">
            <button className="nav-item logout-link" onClick={onLogout}>
              <span>⇥</span> Logout
            </button>
          </div>
        </aside>

        <main className="patient-main" id="patient-home">

          <header className="patient-topbar">
            <div>
              <h1>Patient Dashboard</h1>
              <p>Manage your medicines, schedules, and track your health progress.</p>
            </div>

            <div className="topbar-profile">
              <span className="notification-icon">
                ♧
                {notifications.filter(
                  (item) => item.is_read === 'Unread'
                ).length > 0 && <span className="notification-dot" />}
              </span>
              <span className="topbar-avatar">
  {patientProfile?.full_name
    ? patientProfile.full_name
        .split(' ')
        .map((name) => name[0])
        .join('')
        .toUpperCase()
    : 'P'}
</span>
              <span>Patient</span>
            </div>
          </header>

          {loading && <p className="dashboard-message">Loading your dashboard...</p>}
          {error && <p className="dashboard-error">{error}</p>}

          <section className="summary-cards">

            <div className="summary-card blue">
              <div className="summary-icon">💊</div>
              <div>
                <p>Active Medicines</p>
                <h2>{activeMedications.length}</h2>
              </div>
            </div>

            <div className="summary-card green">
              <div className="summary-icon">▦</div>
              <div>
                <p>Today's Recorded Doses</p>
                <h2>{todayDoses.length}</h2>
              </div>
            </div>

            <div className="summary-card mint">
              <div className="summary-icon">✓</div>
              <div>
                <p>Doses Taken</p>
                <h2>{takenDoses.length}</h2>
              </div>
            </div>

            <div className="summary-card red">
              <div className="summary-icon">✕</div>
              <div>
                <p>Doses Missed</p>
                <h2>{missedDoses.length}</h2>
              </div>
            </div>

          </section>

          <section className="patient-panel-grid">

            <div className="patient-panel schedule-panel" id="medication-schedule">
              <div className="panel-heading">
                <h2>▦ Today's Medication Schedule</h2>
                <span>{today.toLocaleDateString()}</span>
              </div>


              <form onSubmit={createMedication}
                className="pill-medication-form">
                <strong style={{width:'100%'}}>Add Medication</strong>
                <input
                  aria-label="Medication name"
                  placeholder="Medicine name"
                  required
                  value={newMedicine.medication_name}
                  onChange={e => setNewMedicine({...newMedicine, medication_name:e.target.value})}
                />
                <input
                  aria-label="Dosage"
                  placeholder="Dosage"
                  required
                  value={newMedicine.dosage}
                  onChange={e => setNewMedicine({...newMedicine, dosage:e.target.value})}
                />
                <input
                  aria-label="Frequency"
                  placeholder="Frequency"
                  required
                  value={newMedicine.frequency}
                  onChange={e => setNewMedicine({...newMedicine, frequency:e.target.value})}
                />
                <input
                  aria-label="Medicine type"
                  placeholder="Medicine type (e.g. Tablet)"
                  value={newMedicine.medication_type}
                  onChange={e => setNewMedicine({...newMedicine, medication_type:e.target.value})}
                />
                <input
                  type="number"
                  min="1"
                  step="1"
                  aria-label="Total quantity"
                  placeholder="Total quantity"
                  value={newMedicine.total_quantity}
                  onChange={e => setNewMedicine({...newMedicine, total_quantity:e.target.value})}
                />
                <input
                  aria-label="Health condition"
                  placeholder="Health condition"
                  value={newMedicine.health_condition}
                  onChange={e => setNewMedicine({...newMedicine, health_condition:e.target.value})}
                />
                <textarea
                  aria-label="Instructions"
                  placeholder="Medication instructions"
                  rows={2}
                  value={newMedicine.instructions}
                  onChange={e => setNewMedicine({...newMedicine, instructions:e.target.value})}
                />
                <label>Start
                  <input type="date" required
                    value={newMedicine.start_date}
                    onChange={e => setNewMedicine({...newMedicine, start_date:e.target.value})}/>
                </label>
                <label>End
                  <input type="date"
                    min={newMedicine.start_date || undefined}
                    value={newMedicine.end_date}
                    onChange={e => setNewMedicine({...newMedicine, end_date:e.target.value})}/>
                </label>
                <button type="submit" disabled={savingMedicine}>
                  {savingMedicine ? 'Saving...' : 'Add Medication'}
                </button>
              </form>
              {medicineMessage && <p role="status" className={medicineMessage === "Medication created successfully." ? "pill-feedback pill-success" : "pill-feedback pill-error"}>{medicineMessage}</p>}

              <form onSubmit={createSchedule} className="pill-schedule-form">
                <select aria-label="Medication" required value={scheduleForm.medication} onChange={e=>setScheduleForm({...scheduleForm,medication:e.target.value})}>
                  <option value="">Select medicine</option>
                  {activeMedications.map(m=><option key={m.medication_id} value={m.medication_id}>{m.medication_name}</option>)}
                </select>
                <input aria-label="Schedule time" type="time" required value={scheduleForm.time} onChange={e=>setScheduleForm({...scheduleForm,time:e.target.value})}/>
                {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day,i)=><label key={day}><input type="checkbox" checked={scheduleForm.days.includes(i)} onChange={e=>setScheduleForm({...scheduleForm,days:e.target.checked?[...scheduleForm.days,i]:scheduleForm.days.filter(x=>x!==i)})}/>{day}</label>)}
                <button type="submit" disabled={savingSchedule || !scheduleForm.days.length || !scheduleForm.medication}>{savingSchedule ? "Saving..." : "Add schedule"}</button>
              </form>
              {scheduleMessage && <p role="status" className={scheduleMessage === "Schedule saved. Doses appear after scheduler generation." ? "pill-feedback pill-success" : "pill-feedback pill-error"}>{scheduleMessage}</p>}
              {todayDoses.length === 0 ? (
  <p className="empty-message">
    {activeMedications.length === 0
      ? 'No active medicines. Add a medication to get started.'
      : 'No recorded doses for today.'}
  </p>
) :
                todayDoses.map(dose=>{
                  const medicine=medications.find(m=>m.medication_id===dose.medication_id)
                  return <div className="schedule-item" key={dose.dose_id}>
                    <div className="medicine-icon">💊</div>
                    <div className="medicine-info"><h3>{medicine?.medication_name || 'Medication'}</h3><p>{medicine?.dosage}</p></div>
                    <span className="time-pill">{formatTime(dose.scheduled_time)}</span>
                    <span className={`status-pill ${(dose.status || '').toLowerCase()}`}>{dose.status}</span>
                    {dose.status === 'Pending' && <div className="notification-actions">
                      <button disabled={busyDose===dose.dose_id} onClick={()=>updateDoseAction(dose.dose_id,'Taken')}>Taken</button>
                      <button disabled={busyDose===dose.dose_id} onClick={()=>updateDoseAction(dose.dose_id,'Skipped')}>Skipped</button>
                    </div>}
                  </div>
                })}
            </div>

            <div className="patient-panel adherence-panel">
              <div className="panel-heading">
                <h2>▥ Medication Adherence</h2>
              </div>

              <div className="adherence-content">
                <div
                  className="adherence-circle"
                  style={{ '--adherence': `${adherence}%` }}
                >
                  <div>{totalRecordedDoses > 0 ? `${adherence}%` : "N/A"}</div>
                </div>

                <div className="adherence-stats">
                  <div>
                    <span>✓ Doses Taken</span>
                    <strong>{takenDoses.length}</strong>
                  </div>
                  <div>
                    <span>✕ Doses Missed</span>
                    <strong>{missedDoses.length}</strong>
                  </div>
                  <div>
                    <span>▦ Total Recorded</span>
                    <strong>{totalRecordedDoses}</strong>
                  </div>
                </div>
              </div>

              <p className="adherence-caption">{totalRecordedDoses > 0 ? "Adherence based on recorded doses" : "No recorded doses"}</p>
              <div style={{ marginTop: '20px' }}>
  <h3>Dose Status Overview</h3>

  {[
    { label: 'Taken', count: takenDoses.length, color: '#22c55e' },
    { label: 'Missed', count: missedDoses.length, color: '#ef4444' },
    { label: 'Skipped', count: skippedDoses.length, color: '#f59e0b' }
  ].map((item) => (
    <div key={item.label} style={{ marginBottom: '12px' }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        marginBottom: '5px'
      }}>
        <span>{item.label}</span>
        <strong>{item.count}</strong>
      </div>

      <div style={{
        height: '12px',
        background: '#e5e7eb',
        borderRadius: '8px',
        overflow: 'hidden'
      }}>
        <div style={{
          height: '100%',
          width: `${
            totalRecordedDoses > 0
              ? (item.count / totalRecordedDoses) * 100
              : 0
          }%`,
          background: item.color,
          borderRadius: '8px',
          transition: 'width 0.4s ease'
        }} />
      </div>
    </div>
  ))}
</div>
            </div>

            <div className="patient-panel" id="my-medicines">
              <div className="panel-heading">
                <h2>💊 My Medicines</h2>
              </div>

              {medicineActionMessage && (
                <p role="status" className={medicineActionMessage.includes('successfully')
                  ? 'pill-feedback pill-success' : 'pill-feedback pill-error'}>
                  {medicineActionMessage}
                </p>
              )}
              {medications.length === 0 ? (
                <p className="empty-message">No medicines available.</p>
              ) : (
                medications.map((medication) => (
                  <div className="simple-list-item" key={medication.medication_id}>
                    {editingMedicine?.medication_id === medication.medication_id ? (
                      <form className="pill-medication-form" onSubmit={saveMedicineEdit}>
                        <strong>Edit Medication</strong>
                        <input aria-label="Edit medicine name" required
                          value={editingMedicine.medication_name}
                          onChange={e=>setEditingMedicine({...editingMedicine,medication_name:e.target.value})}/>
                        <input aria-label="Edit dosage" required
                          value={editingMedicine.dosage}
                          onChange={e=>setEditingMedicine({...editingMedicine,dosage:e.target.value})}/>
                        <input aria-label="Edit frequency" required
                          value={editingMedicine.frequency}
                          onChange={e=>setEditingMedicine({...editingMedicine,frequency:e.target.value})}/>
                        <input aria-label="Edit medicine type" placeholder="Medicine type"
                          value={editingMedicine.medication_type}
                          onChange={e=>setEditingMedicine({...editingMedicine,medication_type:e.target.value})}/>
                        <input type="number" min="1" step="1" placeholder="Total quantity"
                          value={editingMedicine.total_quantity}
                          onChange={e=>setEditingMedicine({...editingMedicine,total_quantity:e.target.value})}/>
                        <input placeholder="Health condition"
                          value={editingMedicine.health_condition}
                          onChange={e=>setEditingMedicine({...editingMedicine,health_condition:e.target.value})}/>
                        <textarea placeholder="Instructions"
                          value={editingMedicine.instructions}
                          onChange={e=>setEditingMedicine({...editingMedicine,instructions:e.target.value})}/>
                        <label>Start
                          <input type="date" required value={editingMedicine.start_date}
                            onChange={e=>setEditingMedicine({...editingMedicine,start_date:e.target.value})}/>
                        </label>
                        <label>End
                          <input type="date" min={editingMedicine.start_date || undefined}
                            value={editingMedicine.end_date}
                            onChange={e=>setEditingMedicine({...editingMedicine,end_date:e.target.value})}/>
                        </label>
                        <button type="submit" disabled={busyMedicine}>Save</button>
                        <button type="button" disabled={busyMedicine}
                          onClick={()=>setEditingMedicine(null)}>Cancel</button>
                      </form>
                    ) : (
                      <>
                        <div>
                          <h3>{medication.medication_name}</h3>
                          <p>{medication.dosage} ? {medication.frequency}</p>
                          <p>Scheduled: {formatTime(medication.scheduled_time)}</p>
                          <button type="button" disabled={busyMedicine}
                            onClick={()=>startMedicineEdit(medication)}>Edit</button>
                          {medication.is_active !== false && (
                            <button type="button" disabled={busyMedicine}
                              onClick={()=>deactivateMedication(medication)}>Deactivate</button>
                          )}
                        </div>
                        <span className={getMedicationStatus(medication) === 'Active' ? 'active-label' : 'inactive-label'}>
                          {getMedicationStatus(medication)}
                        </span>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
<div className="patient-panel" id="milestone3">
  <div className="panel-heading">
    <h2>Smart Medicine Tools</h2>
  </div>

  <Milestone3
  medications={medications}
  onCreateMedication={createOCRMedication}
/>
</div>
            <div className="patient-panel" id="my-profile">
  <div className="panel-heading">
    <h2>👤 My Profile</h2>
  </div>
  <button onClick={() => {
  setProfileForm({
    date_of_birth: patientProfile?.date_of_birth || '',
    contact_number: patientProfile?.contact_number || ''
  })
  setEditingProfile(true)
}}>
  Edit Profile
</button>
{editingProfile && (
  <div className="profile-edit-form">
    <label>Date of Birth</label>
    <input
      type="date"
      value={profileForm.date_of_birth}
      onChange={(e) =>
        setProfileForm({
          ...profileForm,
          date_of_birth: e.target.value
        })
      }
    />

    <label>Contact Number</label>
    <input
      type="text"
      value={profileForm.contact_number}
      onChange={(e) =>
        setProfileForm({
          ...profileForm,
          contact_number: e.target.value
        })
      }
    />

    <button onClick={updatePatientProfile}>
  Save Changes
</button>

<button onClick={() => setEditingProfile(false)}>
  Cancel
</button>
  </div>
)}
  {patientProfile ? (
    <div className="simple-list-item">
      <div>
        <h3>{patientProfile.full_name}</h3>
        <p>Email: {patientProfile.email}</p>
        <p>
          Date of Birth: {patientProfile.date_of_birth || 'Not provided'}
        </p>
        <p>
          Contact Number: {patientProfile.contact_number || 'Not provided'}
        </p>
      </div>
    </div>
  ) : (
    <p className="empty-message">Profile information unavailable.</p>
  )}
</div>

            <div className="patient-panel" id="dose-history">
              <div className="panel-heading">
                <h2>◷ Medication History</h2>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginBottom: '15px', flexWrap: 'wrap' }}>
                <select
                  aria-label="History period"
                  value={historyPeriod}
                  onChange={(e) => setHistoryPeriod(e.target.value)}
                >
                  <option value="daily">Daily (Today)</option>
                  <option value="weekly">Weekly (Last 7 days)</option>
                  <option value="monthly">Monthly (This month)</option>
                </select>

                <select
                  aria-label="Dose status"
                  value={historyStatus}
                  onChange={(e) => setHistoryStatus(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="taken">Taken</option>
                  <option value="missed">Missed</option>
                  <option value="skipped">Skipped</option>
                  <option value="pending">Pending</option>
                </select>
              </div>

              {filteredHistory.length === 0 ? (
                <p className="empty-message">No dose history found for this filter.</p>
              ) : (
                filteredHistory.map((dose) => (
                  <div className="simple-list-item" key={dose.dose_id}>
                    <div>
                      <h3>{medications.find(
                        m => m.medication_id === dose.medication_id
                      )?.medication_name || 'Medication unavailable'}</h3>
                      <p>Date: {dose.scheduled_date || 'Not available'}</p>
                      <p>Time: {formatTime(dose.scheduled_time)}</p>
                      <p>{dose.notes || 'No notes'}</p>
                    </div>
                    <span className={`status-pill ${dose.status.toLowerCase()}`}>
                      {dose.status}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="patient-panel" id="health-conditions">
              <div className="panel-heading">
                <h2>♡ Health Conditions</h2>
              </div>

              {healthConditions.length === 0 ? (
                <p className="empty-message">No health conditions found.</p>
              ) : (
                healthConditions.map((condition) => (
                  <div className="simple-list-item" key={condition.condition_id}>
                    <div>
                      <h3>{condition.condition_name}</h3>
                      <p>{condition.description}</p>
                      <p>Diagnosed: {condition.diagnosed_on || 'Not specified'}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="patient-panel" id="notifications">
              <PushRegistration />
              <div className="panel-heading">
                <h2>♧ Notifications</h2>
                <span>{notifications.length} total</span>
              </div>

              {notifications.length === 0 ? (
                <p className="empty-message">No notifications found.</p>
              ) : (
                notifications.map((notification) => (
                  <div className="simple-list-item" key={notification.notification_id}>
                    <div>
                      <h3>{notification.title}</h3>
                      <p>{notification.message}</p>
                      <p>{new Date(notification.created_at).toLocaleString()}</p>
                    </div>
                    <div className="notification-actions">
  <span className={notification.is_read === 'Unread' ? 'unread-label' : 'read-label'}>
    {notification.is_read}
  </span>

  {notification.is_read === 'Unread' && (
    <button
      onClick={() => markNotificationAsRead(notification.notification_id)}
    >
      Mark as Read
    </button>
    
  )}
  <button
  onClick={() => deleteNotification(notification.notification_id)}
>
  Delete
</button>
</div>
                  </div>
                ))
              )}
            </div>

            <div className="patient-panel">
              <div className="panel-heading">
                <h2>◷ Reminders</h2>
                <span>{todayReminders.length} today</span>
              </div>

              {reminders.length === 0 ? (
                <p className="empty-message">No reminders found.</p>
              ) : (
                reminders.map((reminder) => (
                  <div className="simple-list-item" key={reminder.reminder_id}>
                    <div>
                      <h3>{reminder.message}</h3>
                      <p>Date: {reminder.reminder_date}</p>
                      <p>Time: {formatTime(reminder.reminder_time)}</p>
                    </div>
                    <span className="status-pill scheduled">
                      {reminder.status}
                    </span>
                  </div>
                ))
              )}
            </div>

          </section>
        </main>
      </div>
    )
  }
const handleUserStatus = async (user) => {
  if (user.role === 'Admin') {
    alert('Admin accounts cannot be managed here.')
    return
  }

  const action = user.is_active ? 'deactivate' : 'activate'

  try {
    const response = await fetch(
      `${API_BASE_URL}/admin/users/${user.user_id}/${action}`,
      {
        method: 'PUT',
        headers: authHeaders()
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.detail || 'Unable to update user status.')
    }

    setAdminUsers((previousUsers) =>
      previousUsers.map((item) =>
        item.user_id === user.user_id
          ? { ...item, is_active: !user.is_active }
          : item
      )
    )

    alert(data.message)
  } catch (error) {
    alert(error.message)
  }
}
const handleAssignCaregiver = async () => {
  if (!adminSelectedPatient || !adminSelectedCaregiver) {
    alert('Please select both a patient and a caregiver.')
    return
  }

  try {
    const response = await fetch(
      `${API_BASE_URL}/admin/assignments`,
      {
        method: 'POST',
        headers: {
          ...authHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          patient_id: Number(adminSelectedPatient),
          caregiver_id: Number(adminSelectedCaregiver)
        })
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.detail || 'Assignment failed.')
    }

    alert(data.message)

    const assignmentsResponse = await fetch(
      `${API_BASE_URL}/admin/assignments`,
      { headers: authHeaders() }
    )

    if (!assignmentsResponse.ok) {
      throw new Error('Assignment created, but refreshing the list failed.')
    }

    const assignmentsData = await assignmentsResponse.json()
    setAdminAssignments(assignmentsData.assignments || [])

    setAdminSelectedPatient('')
    setAdminSelectedCaregiver('')
  } catch (error) {
    alert(error.message)
  }
} 
  if (role === 'admin') {
  return (
    <div className="admin-shell">

  <aside className="admin-sidebar">
    <div className="admin-brand">
      <h2>PillSync</h2>
      <span>ADMIN ACCOUNT</span>
    </div>

    <div className="admin-profile">
      <div className="admin-avatar">A</div>
      <div>
        <h3>Admin User</h3>
        <p>Admin Account</p>
      </div>
    </div>

    <nav className="admin-nav">
      <a href="#admin-home">Dashboard</a>
      <a href="#user-management">User Management</a>
      <a href="#patient-management">Patient Management</a>
      <a href="#caregiver-management">Caregiver Management</a>
      <a href="#caregiver-assignments">Caregiver Assignments</a>
      <a href="#platform-activity">Reports &amp; Analytics</a>
      <a href="#admin-settings">Settings</a>
    </nav>

    <button className="admin-logout" onClick={onLogout}>
      Logout
    </button>
  </aside>

  <main className="admin-layout" id="admin-home">
  <header className="admin-header">
    <div>
      <h1>Welcome back, Admin!</h1>
      <p>Here's an overview of your PillSync platform.</p>
    </div>

    <button onClick={onLogout}>Logout</button>
  </header>

  {loading && <p>Loading statistics...</p>}
  {error && <p className="dashboard-error">{error}</p>}

  {adminStats && (
    <section className="admin-stats">
    <div className="admin-stat-card">
  <h3>Total Users</h3>
  <h2>{adminStats.total_users}</h2>
</div>

<div className="admin-stat-card">
  <h3>Total Patients</h3>
  <h2>{adminStats.total_patients}</h2>
</div>

<div className="admin-stat-card">
  <h3>Total Caregivers</h3>
  <h2>{adminStats.total_caregivers}</h2>
</div>

<div className="admin-stat-card">
  <h3>Active Assignments</h3>
  <h2>{adminStats.active_assignments}</h2>
</div>
    </section>
  )}
  <section className="admin-panel" id="user-management">
  <h2>User Management</h2>
  <p>Total Registered Users: {adminUsers.length}</p>

  <div className="admin-table-wrapper">
    <table className="admin-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Email</th>
          <th>Role</th>
          <th>Status</th>
          <th>Action</th>
        </tr>
      </thead>

      <tbody>
        {adminUsers.map((user) => (
          <tr key={user.user_id}>
            <td>{user.full_name}</td>
            <td>{user.email}</td>
            <td>{user.role}</td>
            <td>
              <span className={user.is_active ? 'status-active' : 'status-inactive'}>
                {user.is_active ? 'Active' : 'Inactive'}
              </span>
            </td>
            <td>
  <button
    onClick={() => handleUserStatus(user)}
    className={user.is_active ? 'deactivate-button' : 'activate-button'}
  >
    {user.is_active ? 'Deactivate' : 'Activate'}
  </button>
</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
</section>
<section className="admin-panel" id="patient-management">
  <h2>Patient Management</h2>
  <p>Total Registered Patients: {adminPatients.length}</p>

  <div className="admin-table-wrapper">
    <table className="admin-table">
      <thead>
        <tr>
          <th>Patient Name</th>
          <th>Email</th>
          <th>Date of Birth</th>
          <th>Contact Number</th>
          <th>Status</th>
        </tr>
      </thead>

      <tbody>
        {adminPatients.map((patient) => (
          <tr key={patient.patient_id}>
            <td>{patient.full_name}</td>
            <td>{patient.email}</td>
            <td>{patient.date_of_birth}</td>
            <td>{patient.contact_number}</td>
            <td>
              <span className={patient.is_active ? 'status-active' : 'status-inactive'}>
                {patient.is_active ? 'Active' : 'Inactive'}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
</section>
<section className="admin-panel" id="caregiver-management">
  <h2>Caregiver Management</h2>
  <p>Total Registered Caregivers: {adminCaregivers.length}</p>

  <div className="admin-table-wrapper">
    <table className="admin-table">
      <thead>
        <tr>
          <th>Caregiver Name</th>
          <th>Email</th>
          <th>Contact Number</th>
          <th>Status</th>
        </tr>
      </thead>

      <tbody>
        {adminCaregivers.map((caregiver) => (
          <tr key={caregiver.caregiver_id}>
            <td>{caregiver.full_name}</td>
            <td>{caregiver.email}</td>
            <td>{caregiver.contact_number}</td>
            <td>
              <span className={caregiver.is_active ? 'status-active' : 'status-inactive'}>
                {caregiver.is_active ? 'Active' : 'Inactive'}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
</section>
<section className="admin-panel" id="caregiver-assignments">
  <h2>Caregiver Assignments</h2>
  <div className="assignment-form">
  <h3>Assign Caregiver to Patient</h3>

  <select
    value={adminSelectedPatient}
    onChange={(e) => setAdminSelectedPatient(e.target.value)}
  >
    <option value="">Select Patient</option>
    {adminPatients.map((patient) => (
      <option key={patient.patient_id} value={patient.patient_id}>
        {patient.full_name}
      </option>
    ))}
  </select>

  <select
    value={adminSelectedCaregiver}
    onChange={(e) => setAdminSelectedCaregiver(e.target.value)}
  >
    <option value="">Select Caregiver</option>
    {adminCaregivers.map((caregiver) => (
      <option key={caregiver.caregiver_id} value={caregiver.caregiver_id}>
        {caregiver.full_name}
      </option>
    ))}
  </select>

  <button onClick={handleAssignCaregiver}>
    Assign Caregiver
  </button>
</div>
  <p>Total Assignments: {adminAssignments.length}</p>

  <div className="admin-table-wrapper">
    <table className="admin-table">
      <thead>
        <tr>
          <th>Caregiver</th>
          <th>Patient</th>
          <th>Assigned Date</th>
          <th>Status</th>
        </tr>
      </thead>

      <tbody>
        {adminAssignments.map((assignment) => (
          <tr key={assignment.assignment_id}>
            <td>{assignment.caregiver_name}</td>
            <td>{assignment.patient_name}</td>
            <td>
              {assignment.assigned_at
                ? new Date(assignment.assigned_at).toLocaleDateString()
                : '--'}
            </td>
            <td>
              <span className={assignment.status === 'Active' ? 'status-active' : 'status-inactive'}>
                {assignment.status}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
</section>
<section className="admin-panel" id="platform-activity">
  <h2>Platform Activity</h2>

  <div className="admin-activity-item">
    <h3>User Management</h3>
    <p>{adminUsers.length} registered users in the platform.</p>
  </div>

  <div className="admin-activity-item">
    <h3>Patient Management</h3>
    <p>{adminStats?.total_patients ?? 0} registered patients.</p>
  </div>

  <div className="admin-activity-item" id="patient-management">
    <h3>Caregiver Management</h3>
    <p>{adminStats?.total_caregivers ?? 0} registered caregivers.</p>
  </div>

  <div className="admin-activity-item">
    <h3>Caregiver Assignments</h3>
    <p>{adminAssignments.length} assignments recorded.</p>
  </div>
</section>
<section className="admin-panel" id="admin-settings">
  <h2>Admin Settings</h2>
  <p>Manage your PillSync administrator account and platform preferences.</p>

  <div className="admin-activity-item">
    <h3>Account Role</h3>
    <p>Administrator</p>
  </div>

  <div className="admin-activity-item">
    <h3>Platform</h3>
    <p>PillSync Medication Management System</p>
  </div>

  <div className="admin-activity-item">
    <h3>Account Status</h3>
    <p>Active</p>
  </div>
</section>
</main>
</div>
  )
}

return (
    <div className="caregiver-layout">
      {/* Sidebar */}
      <aside className="caregiver-sidebar">

        <div className="caregiver-brand">
          <h2>PillSync</h2>
          <span>CAREGIVER ACCOUNT</span>
        </div>

        <div className="caregiver-profile">
          <div className="caregiver-avatar">C</div>
          <div>
            <h3>Caregiver</h3>
            <p>Caregiver Account</p>
          </div>
        </div>

        <nav className="caregiver-nav">
          <a href="#caregiver-home">Dashboard</a>
          <a href="#assigned-patients">My Patients</a>
          <a href="#medication-monitoring">Medication Monitoring</a>
          <a
  href="#caregiver-alerts"
  onClick={fetchCaregiverAlerts}
>
  Alerts &amp; Reminders
</a>
<a
  href="#caregiver-profile"
  className={activeSection === 'caregiver-profile' ? 'active' : ''}
  onClick={(e) => {
    e.preventDefault()
    setActiveSection('caregiver-profile')
    document.getElementById('caregiver-profile')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    })
  }}
>
  👤 My Profile
</a>
        </nav>

        <button
          className="caregiver-logout"
          onClick={onLogout}
        >
          Logout
        </button>

      </aside>

      {/* Main Content */}
      <main className="caregiver-main" id="caregiver-home">

        <header className="caregiver-topbar">
          <div>
            <h1>Welcome back!</h1>
            <p>Here's an overview of your assigned patients.</p>
          </div>

          <button onClick={onLogout}>
            Logout
          </button>
        </header>

        {loading && (
          <p className="dashboard-message">
            Loading dashboard...
          </p>
        )}

        {error && (
          <p className="dashboard-error">{error}</p>
        )}

        {/* Summary Cards */}
        <section className="caregiver-summary">

          <div className="caregiver-stat-card">
            <p>Assigned Patients</p>
            <h2>{assignedPatients.length}</h2>
          </div>

          <div className="caregiver-stat-card">
            <p>Active Medications</p>
            <h2>
              {caregiverSummary?.total_active_medications ?? '--'}
            </h2>
          </div>

          <div className="caregiver-stat-card">
            <p>Doses Taken</p>
            <h2>
              {caregiverSummary?.total_taken_doses ?? '--'}
            </h2>
          </div>

          <div className="caregiver-stat-card attention">
            <p>Patients Needing Attention</p>
            <h2>
              {caregiverSummary?.patients_needing_attention ?? '--'}
            </h2>
          </div>

        </section>
                {/* Caregiver Profile */}
        <section className="caregiver-panel" id="caregiver-profile">
          <div className="caregiver-panel-heading">
            <h2>👤 My Profile</h2>
            <button
              onClick={() => {
                setCaregiverProfileForm({
                  contact_number: caregiverProfile?.contact_number || ''
                })
                setEditingCaregiverProfile(true)
              }}
            >
              Edit Profile
            </button>
          </div>

          {caregiverProfile && (
            <div className="simple-list-item">
              <div>
                <h3>{caregiverProfile.full_name}</h3>
                <p>Email: {caregiverProfile.email}</p>
                <p>
                  Contact Number: {caregiverProfile.contact_number || 'Not provided'}
                </p>
              </div>
            </div>
          )}

          {editingCaregiverProfile && (
            <div className="profile-edit-form">
              <label>Contact Number</label>
              <input
                type="text"
                value={caregiverProfileForm.contact_number}
                onChange={(e) =>
                  setCaregiverProfileForm({
                    ...caregiverProfileForm,
                    contact_number: e.target.value
                  })
                }
              />

              <button onClick={updateCaregiverProfile}>
                Save Changes
              </button>

              <button onClick={() => setEditingCaregiverProfile(false)}>
                Cancel
              </button>
            </div>
          )}
        </section>
        {/* Assigned Patients */}
        <section
          className="caregiver-panel"
          id="assigned-patients"
        >
          <div className="caregiver-panel-heading">
            <h2>My Assigned Patients</h2>

            <button onClick={fetchCaregiverSummary}>
              Refresh Summary
            </button>
          </div>

          <div className="caregiver-patient-grid">

            {assignedPatients.length === 0 ? (
              <p>No assigned patients found.</p>
            ) : (

              assignedPatients.map((patient) => (

                <div
                  className="caregiver-patient-card"
                  key={patient.patient_id}
                >

                  <h3>{patient.full_name}</h3>

                  <p>Patient ID: {patient.patient_id}</p>
                  <p>Email: {patient.email}</p>
                  <p>Date of Birth: {patient.date_of_birth}</p>
                  <p>Contact: {patient.contact_number}</p>

                  <div className="caregiver-card-actions">

                    <button
                      onClick={() =>
                        fetchPatientDetails(patient.patient_id)
                      }
                    >
                      View Details
                    </button>

                    <button
                      onClick={() =>
                        fetchMedicationMonitoring(patient.patient_id)
                      }
                    >
                      Medication Monitoring
                    </button>

                  </div>

                </div>

              ))

            )}

          </div>
        </section>

        {/* Patient Details */}
        {selectedPatient && (
          <section className="caregiver-panel">
            <h2>Patient Details</h2>

            <h3>
              {selectedPatient.patient_profile.full_name}
            </h3>

            <p>
              Email: {selectedPatient.patient_profile.email}
            </p>

            <h3>Active Medications</h3>

            {selectedPatient.active_medications.map((item) => (
              <p key={item.medication_id}>
                {item.medication_name} - {item.dosage}
              </p>
            ))}

            <h3>Health Conditions</h3>

            {selectedPatient.health_conditions.map((item) => (
              <p key={item.condition_id}>
                {item.condition_name}: {item.description}
              </p>
            ))}
          </section>
        )}

        {/* Medication Monitoring */}
        {medicationMonitoring && (
          <section
            className="caregiver-panel"
            id="medication-monitoring"
          >
            <h2>Medication Monitoring</h2>

            {medicationMonitoring.medication_monitoring.map((item) => (
              <div
                className="caregiver-patient-card"
                key={item.medication_id}
              >
                <h3>{item.medication_name}</h3>
                <p>Dosage: {item.dosage}</p>
                <p>Frequency: {item.frequency}</p>
                <p>Taken: {item.taken_doses}</p>
                <p>Missed: {item.missed_doses}</p>
                <p>Adherence: {item.adherence_percentage}%</p>
              </div>
            ))}
          </section>
        )}
        {/* Alerts & Reminders */}
        <section
          className="caregiver-panel"
          id="caregiver-alerts"
        >
          <h2>Alerts & Reminders</h2>

          
  <h3>Total Alerts: {caregiverAlerts.length}</h3>

  {caregiverAlerts.length === 0 ? (
    <p>No medication alerts available.</p>
  ) : (
    caregiverAlerts.map((alert, index) => (
      <div
        className="caregiver-patient-card"
        key={`${alert.patient_id}-${alert.date}-${alert.time}-${index}`}
      >
        <h3>{alert.type}</h3>

        <p>Patient: {alert.patient_name}</p>

        <p>Message: {alert.message}</p>

        <p>Date: {alert.date}</p>

        <p>Time: {alert.time}</p>

        <p>Status: {alert.status}</p>
      </div>
    ))
  )}


          {caregiverSummary && (
            <>
              <p>
                Patients needing attention:
                {' '}
                {caregiverSummary.patients_needing_attention}
              </p>

              <p>
                Missed doses:
                {' '}
                {caregiverSummary.total_missed_doses}
              </p>

              <p>
                Skipped doses:
                {' '}
                {caregiverSummary.total_skipped_doses}
              </p>
            </>
          )}
        </section>
        {/* Caregiver Summary */}
        {caregiverSummary && (
          <section
            className="caregiver-panel"
            id="caregiver-overview"
          >
            <h2>Caregiver Overview</h2>

            <p>
              Overall Adherence:
              {' '}
              {caregiverSummary.overall_adherence_percentage}%
            </p>

            <p>
              Missed Doses:
              {' '}
              {caregiverSummary.total_missed_doses}
            </p>

            <p>
              Skipped Doses:
              {' '}
              {caregiverSummary.total_skipped_doses}
            </p>
            <p>
  Overdue Reminders:
  {' '}
  {caregiverSummary.total_overdue_reminders}
</p>
          </section>
        )}

      </main>
    </div>
  )

}

export default Dashboard
