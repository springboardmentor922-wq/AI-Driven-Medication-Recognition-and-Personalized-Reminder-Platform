import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import AuthModal from '../components/AuthModal'
import api from '../services/api'

const mockLoginWithGoogle = vi.fn()

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: vi.fn(),
    loginWithGoogle: mockLoginWithGoogle,
    register: vi.fn(),
  }),
}))

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

vi.mock('../utils/sound', () => ({
  sound: {
    playSuccessChime: vi.fn(),
    playReminderAlarm: vi.fn(),
    playSnoozeBeep: vi.fn(),
  },
}))

describe('AuthModal Google OAuth2 Integration', () => {
  beforeEach(() => {
    delete window.google
  })

  it('shows Continue with Google button and setup notice when GOOGLE_CLIENT_ID is unconfigured', async () => {
    api.get.mockResolvedValue({ data: { google_enabled: false, google_client_id: '' } })

    render(<AuthModal isOpen={true} onClose={vi.fn()} initialMode="login" />)

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/auth/oauth/config')
    })

    const googleBtn = screen.getByText('Continue with Google (OAuth2)')
    fireEvent.click(googleBtn)

    expect(screen.getByText(/Google OAuth2 requires GOOGLE_CLIENT_ID/)).toBeInTheDocument()
  })

  it('initializes Google Identity Services and calls loginWithGoogle when GOOGLE_CLIENT_ID is configured', async () => {
    api.get.mockResolvedValue({
      data: { google_enabled: true, google_client_id: 'demo-client-id.apps.googleusercontent.com' },
    })

    let capturedCallback = null
    const renderButtonMock = vi.fn()
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn(({ callback }) => {
            capturedCallback = callback
          }),
          renderButton: renderButtonMock,
        },
      },
    }

    mockLoginWithGoogle.mockResolvedValue({ role: 'PATIENT' })
    const onClose = vi.fn()

    render(<AuthModal isOpen={true} onClose={onClose} initialMode="login" />)

    await waitFor(() => {
      expect(renderButtonMock).toHaveBeenCalled()
    })

    expect(window.google.accounts.id.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: 'demo-client-id.apps.googleusercontent.com' })
    )

    await capturedCallback({ credential: 'signed-google-credential-jwt' })
    expect(mockLoginWithGoogle).toHaveBeenCalledWith('signed-google-credential-jwt', 'PATIENT')
    expect(onClose).toHaveBeenCalled()
  })
})
