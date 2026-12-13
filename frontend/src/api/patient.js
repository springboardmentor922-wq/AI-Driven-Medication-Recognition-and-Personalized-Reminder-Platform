import api from './axios'


// Get patient profile
export async function getPatientProfile() {
  const response = await api.get('/patient/profile')
  return response.data
}


// Update patient profile
export async function updatePatientProfile(data) {
  const response = await api.put(
    '/patient/profile',
    data
  )

  return response.data
}


// Get health conditions
export async function getHealthConditions() {
  const response = await api.get(
    '/patient/health-conditions'
  )

  return response.data
}


// Add health condition
export async function addHealthCondition(data) {
  const response = await api.post(
    '/patient/health-conditions',
    data
  )

  return response.data
}


// Update health condition
export async function updateHealthCondition(id, data) {
  const response = await api.put(
    `/patient/health-conditions/${id}`,
    data
  )

  return response.data
}


// Delete health condition
export async function deleteHealthCondition(id) {
  const response = await api.delete(
    `/patient/health-conditions/${id}`
  )

  return response.data
}