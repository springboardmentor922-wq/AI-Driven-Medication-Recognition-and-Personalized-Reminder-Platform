import api from './axios'


// Register a new user
export async function registerUser(userData) {
  const response = await api.post(
    '/auth/register',
    userData
  )

  return response.data
}


// Login an existing user
export async function loginUser(email, password) {
  const formData = new URLSearchParams()

  formData.append('grant_type', 'password')
  formData.append('username', email)
  formData.append('password', password)

  const response = await api.post(
    '/auth/login',
    formData,
    {
      headers: {
        'Content-Type':
          'application/x-www-form-urlencoded',
      },
    }
  )

  return response.data
}


// Get authenticated user details
export async function getCurrentUser() {
  const response = await api.get('/auth/me')

  return response.data
}


// Check backend connectivity
export async function checkBackend() {
  const response = await api.get('/health')

  return response.data
}


// Check database connectivity
export async function checkDatabase() {
  const response = await api.get('/database-check')

  return response.data
}