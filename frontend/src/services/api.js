import axios from 'axios'

const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
})

// Attach Bearer token and active family profile header to outgoing requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('pillsync_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    const familyMemberId = localStorage.getItem('pillsync_family_member_id')
    if (familyMemberId) {
      config.headers['X-Family-Member-Id'] = familyMemberId
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Handle 401 Unauthorized responses
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear token if invalid/expired
      localStorage.removeItem('pillsync_token')
      localStorage.removeItem('pillsync_user')
    }
    return Promise.reject(error)
  }
)

export default api

