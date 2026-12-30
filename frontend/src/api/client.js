import axios from 'axios'

const API_BASE_URL = (
  import.meta.env.DEV ? '' : import.meta.env.VITE_API_BASE_URL || ''
).replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: { Accept: 'application/json' },
})

function getErrorMessage(detail, status) {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc.at(-1) : undefined
        return field ? `${field}: ${item.msg}` : item.msg
      })
      .join(' ')
  }
  if (detail && typeof detail === 'object') {
    for (const field of ['message', 'error', 'reason', 'title']) {
      if (typeof detail[field] === 'string' && detail[field].trim()) {
        return detail[field]
      }
    }
  }
  return `The PillSync API returned an unexpected response (HTTP ${status}). Please try again.`
}

async function request(config) {
  try {
    const response = await api.request(config)
    return response.data
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (!error.response) {
        throw new ApiError(
          'Unable to reach the PillSync API. Check that the backend is running and try again.',
          0,
        )
      }
      throw new ApiError(
        getErrorMessage(error.response.data?.detail, error.response.status),
        error.response.status,
      )
    }
    throw error
  }
}

function authorizedRequest(url, token, config = {}) {
  return request({
    ...config,
    url,
    headers: {
      ...config.headers,
      Authorization: `Bearer ${token}`,
    },
  })
}

export function registerAccount({ fullName, email, password, role }) {
  return request({
    url: '/api/v1/auth/register',
    method: 'POST',
    data: {
      full_name: fullName,
      email,
      password,
      role,
    },
  })
}

export function loginAccount({ email, password }) {
  const form = new URLSearchParams({
    username: email,
    password,
  })
  return request({
    url: '/api/v1/auth/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    data: form,
  })
}

export function logoutAccount(token) {
  return authorizedRequest('/api/v1/auth/logout', token, { method: 'POST' })
}

export function getCurrentAccount(token) {
  return authorizedRequest('/api/v1/auth/me', token)
}

function getUsersPage(token, offset) {
  return authorizedRequest('/api/v1/users', token, {
    params: { offset, limit: 100 },
  })
}

export function getUsers(token) {
  return getUsersPage(token, 0)
}

export function updateUser(token, userId, updates) {
  return authorizedRequest(`/api/v1/users/${userId}`, token, {
    method: 'PATCH',
    data: updates,
  })
}

export function getCaregiverAssignments(token, offset = 0) {
  return authorizedRequest('/api/v1/caregiver-assignments/me', token, {
    params: { offset, limit: 100 },
  })
}

async function getAllPages(fetchPage) {
  const records = []
  while (true) {
    const page = await fetchPage(records.length)
    records.push(...page)
    if (page.length < 100) return records
  }
}

export function getAllUsers(token) {
  return getAllPages((offset) => getUsersPage(token, offset))
}

export function getAllCaregiverAssignments(token) {
  return getAllPages((offset) => getCaregiverAssignments(token, offset))
}

export function createCaregiverAssignment(token, assignment) {
  return authorizedRequest('/api/v1/caregiver-assignments', token, {
    method: 'POST',
    data: assignment,
  })
}

export function removeCaregiverAssignment(token, assignmentId) {
  return authorizedRequest(`/api/v1/caregiver-assignments/${assignmentId}`, token, {
    method: 'DELETE',
  })
}

export function getPatientProfile(token, patientId) {
  return authorizedRequest(`/api/v1/patients/${patientId}/profile`, token)
}

export function getMyPatientProfile(token) {
  return authorizedRequest('/api/v1/patients/me/profile', token)
}

export function getMyCaregiverProfile(token) {
  return authorizedRequest('/api/v1/caregivers/me/profile', token)
}

export function getMyCaregiverDashboard(token) {
  return authorizedRequest('/api/v1/caregivers/me/dashboard', token)
}

export function updateMyCaregiverProfile(token, updates) {
  return authorizedRequest('/api/v1/caregivers/me/profile', token, {
    method: 'PATCH',
    data: updates,
  })
}

export function updateMyPatientProfile(token, updates) {
  return authorizedRequest('/api/v1/patients/me/profile', token, {
    method: 'PATCH',
    data: updates,
  })
}

export function getPatientHealthConditions(token, patientId) {
  return authorizedRequest(
    `/api/v1/patients/${patientId}/health-conditions`,
    token,
  )
}

export function createPatientHealthCondition(token, patientId, condition) {
  return authorizedRequest(
    `/api/v1/patients/${patientId}/health-conditions`,
    token,
    { method: 'POST', data: condition },
  )
}

export function updatePatientHealthCondition(
  token,
  patientId,
  conditionId,
  updates,
) {
  return authorizedRequest(
    `/api/v1/patients/${patientId}/health-conditions/${conditionId}`,
    token,
    { method: 'PATCH', data: updates },
  )
}

export function deletePatientHealthCondition(token, patientId, conditionId) {
  return authorizedRequest(
    `/api/v1/patients/${patientId}/health-conditions/${conditionId}`,
    token,
    { method: 'DELETE' },
  )
}

export function getMyRefillPredictions(token) {
  return authorizedRequest('/api/v1/patients/me/refill-predictions', token)
}

export function getMyRefillReminders(token, { includeHistory = true, limit = 100 } = {}) {
  return authorizedRequest('/api/v1/patients/me/refill-reminders', token, {
    params: { include_history: includeHistory, limit },
  })
}

export function acknowledgeMyRefillReminder(token, reminderId) {
  return authorizedRequest(
    `/api/v1/patients/me/refill-reminders/${reminderId}/acknowledge`,
    token,
    { method: 'PATCH' },
  )
}

export function getMyMedicines(token, filters = {}) {
  const params = {}
  if (filters.medicine_name?.trim()) {
    params.medicine_name = filters.medicine_name.trim()
  }
  if (typeof filters.is_active === 'boolean') {
    params.is_active = filters.is_active
  }
  return authorizedRequest('/api/v1/patients/me/medicines', token, { params })
}

export function getMyMedicineScans(token, limit = 100) {
  return authorizedRequest('/api/v1/patients/me/medicine-scans', token, {
    params: { limit },
  })
}

export function extractMedicineScanText(token, rawText) {
  return authorizedRequest(
    '/api/v1/patients/me/medicine-scans/extract',
    token,
    {
      method: 'POST',
      data: { raw_text: rawText },
    },
  )
}

export function confirmMyMedicineScan(token, scan) {
  return authorizedRequest('/api/v1/patients/me/medicine-scans', token, {
    method: 'POST',
    data: scan,
  })
}

export function getMedicineInfo(token, name) {
  return authorizedRequest('/api/v1/medicine-info', token, {
    params: { name },
  })
}

export function getMyMedicationHistory(token, filters = {}) {
  return authorizedRequest(
    '/api/v1/patients/me/medication-history',
    token,
    { params: filters },
  )
}

export function getMyMedicationAnalytics(token, filters = {}) {
  return authorizedRequest(
    '/api/v1/patients/me/medication-history/analytics',
    token,
    { params: filters },
  )
}

export function createMyMedicine(token, medicine) {
  return authorizedRequest('/api/v1/patients/me/medicines', token, {
    method: 'POST',
    data: medicine,
  })
}

export function updateMyMedicine(token, medicineId, updates) {
  return authorizedRequest(`/api/v1/patients/me/medicines/${medicineId}`, token, {
    method: 'PATCH',
    data: updates,
  })
}

export function discontinueMyMedicine(token, medicineId) {
  return authorizedRequest(`/api/v1/patients/me/medicines/${medicineId}`, token, {
    method: 'DELETE',
  })
}

export function getMyMedicationSchedules(token, filters = {}) {
  const params = {}
  if (Number.isInteger(filters.medicine_id)) {
    params.medicine_id = filters.medicine_id
  }
  if (typeof filters.is_active === 'boolean') {
    params.is_active = filters.is_active
  }
  return authorizedRequest(
    '/api/v1/patients/me/medication-schedules',
    token,
    { params },
  )
}

export function createMyMedicationSchedule(token, schedule) {
  return authorizedRequest(
    '/api/v1/patients/me/medication-schedules',
    token,
    { method: 'POST', data: schedule },
  )
}

export function updateMyMedicationSchedule(token, scheduleId, updates) {
  return authorizedRequest(
    `/api/v1/patients/me/medication-schedules/${scheduleId}`,
    token,
    { method: 'PATCH', data: updates },
  )
}

export function getGoogleCalendarStatus(token) {
  return authorizedRequest('/api/v1/google-calendar/status', token)
}

export function startGoogleCalendarConnection(token) {
  return authorizedRequest('/api/v1/google-calendar/oauth/authorize', token, {
    method: 'POST',
    withCredentials: true,
  })
}

export function disconnectGoogleCalendar(token) {
  return authorizedRequest('/api/v1/google-calendar/connection', token, {
    method: 'DELETE',
  })
}

export function retryGoogleCalendarSync(token) {
  return authorizedRequest('/api/v1/google-calendar/sync', token, {
    method: 'POST',
  })
}

export function getDueMedicationReminders(token) {
  return authorizedRequest('/api/v1/patients/me/reminders', token)
}

export function markMedicationReminderTaken(token, reminderId) {
  return authorizedRequest(
    `/api/v1/patients/me/reminders/${reminderId}/taken`,
    token,
    { method: 'POST' },
  )
}

export function markMedicationReminderMissed(token, reminderId) {
  return authorizedRequest(
    `/api/v1/patients/me/reminders/${reminderId}/missed`,
    token,
    { method: 'POST' },
  )
}

export function snoozeMedicationReminder(token, reminderId, minutes = 10) {
  return authorizedRequest(
    `/api/v1/patients/me/reminders/${reminderId}/snooze`,
    token,
    { method: 'POST', data: { minutes } },
  )
}

export function registerMyFcmDeviceToken(token, registration) {
  return authorizedRequest('/api/v1/users/me/device-tokens', token, {
    method: 'POST',
    data: registration,
  })
}

export { API_BASE_URL }
