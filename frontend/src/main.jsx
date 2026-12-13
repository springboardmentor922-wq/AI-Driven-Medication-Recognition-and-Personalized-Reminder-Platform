import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'

import { AuthProvider } from './context/AuthContext.jsx'

import ErrorBoundary from './components/ErrorBoundary'

import App from './App.jsx'
import './index.css'


createRoot(document.getElementById('root')).render(
  <StrictMode>

    <ErrorBoundary>

      <BrowserRouter>

        <AuthProvider>

          <App />

          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3000,

              style: {
                borderRadius: '12px',
                padding: '14px',
                fontSize: '14px',
              },
            }}
          />

        </AuthProvider>

      </BrowserRouter>

    </ErrorBoundary>

  </StrictMode>
)