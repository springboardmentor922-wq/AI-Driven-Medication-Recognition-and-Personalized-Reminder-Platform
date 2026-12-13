import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL
    || 'http://127.0.0.1:8000',

  timeout: 15000,
})

// Automatically attach the JWT token
api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('access_token')

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    return config
  },

  (error) => Promise.reject(error)
)

// Handle expired or invalid sessions
api.interceptors.response.use(
  (response) => response,

  (error) => {
    const token = sessionStorage.getItem('access_token')

    const requestToken =
      error.config?.headers?.Authorization

    if (
      error.response?.status === 401 &&
      token &&
      requestToken === `Bearer ${token}` &&
      error.config?.url !== '/auth/login'
    ) {
      sessionStorage.removeItem('access_token')

      window.dispatchEvent(
        new Event('auth:unauthorized')
      )
    }

    return Promise.reject(error)
  }
)

export default api