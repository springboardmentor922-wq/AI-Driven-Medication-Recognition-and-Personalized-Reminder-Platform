import api from './axios'


// Get all registered users
export async function getUsers() {
  const response = await api.get('/admin/users')
  return response.data
}


// Activate or deactivate a user
export async function updateUserStatus(userId, isActive) {
  const response = await api.patch(
    `/admin/users/${userId}/status`,
    {
      is_active: isActive,
    }
  )

  return response.data
}


// Get all patients
export async function getPatients() {
  const response = await api.get('/admin/patients')
  return response.data
}


// Get all caregivers
export async function getCaregivers() {
  const response = await api.get('/admin/caregivers')
  return response.data
}


// Get all assignments
export async function getAssignments() {
  const response = await api.get('/admin/assignments')
  return response.data
}


// Create caregiver assignment
export async function createAssignment(data) {
  const response = await api.post(
    '/admin/assignments',
    data
  )

  return response.data
}


// Remove caregiver assignment
export async function deleteAssignment(assignmentId) {
  const response = await api.delete(
    `/admin/assignments/${assignmentId}`
  )

  return response.data
}