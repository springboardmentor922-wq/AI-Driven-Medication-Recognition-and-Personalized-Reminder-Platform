import api from './axios'


// Get caregiver profile
export async function getCaregiverProfile() {
  const response = await api.get(
    '/caregiver/profile'
  )

  return response.data
}


// Update caregiver profile
export async function updateCaregiverProfile(data) {
  const response = await api.put(
    '/caregiver/profile',
    data
  )

  return response.data
}


// Get assigned patients
export async function getAssignedPatients() {
  const response = await api.get(
    '/caregiver/patients'
  )

  return response.data
}


// Get individual patient details
export async function getAssignedPatient(patientId) {
  const response = await api.get(
    `/caregiver/patients/${patientId}`
  )

  return response.data
}


// Get assigned patient's health conditions
export async function getAssignedPatientConditions(patientId) {
  const response = await api.get(
    `/caregiver/patients/${patientId}/health-conditions`
  )

  return response.data
}