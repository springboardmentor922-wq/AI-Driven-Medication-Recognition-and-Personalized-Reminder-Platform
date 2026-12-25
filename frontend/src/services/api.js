import axios from 'axios'

const configuredBaseURL = import.meta.env.VITE_API_BASE_URL

const apiBaseURL =
  configuredBaseURL === 'same-origin'
    ? ''
    : configuredBaseURL ||
      (import.meta.env.DEV
        ? ''
        : 'https://pillsync-backend-8h67.onrender.com')

const api = axios.create({
  baseURL: apiBaseURL,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('pillsync_token')

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  return config
})

export default api