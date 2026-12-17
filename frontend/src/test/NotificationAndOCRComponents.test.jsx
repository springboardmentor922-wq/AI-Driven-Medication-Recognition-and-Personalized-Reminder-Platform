import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import PushNotificationModule from '../components/PushNotificationModule'
import PrescriptionOCRModule from '../components/PrescriptionOCRModule'
import { buildGoogleCalendarUrl } from '../utils/calendar'
import api from '../services/api'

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
    playRefillTone: vi.fn(),
  },
}))

vi.mock('tesseract.js', () => ({
  default: { recognize: vi.fn().mockResolvedValue({ data: { text: '' } }) },
  recognize: vi.fn().mockResolvedValue({ data: { text: '' } }),
}))

describe('PushNotificationModule & Calendar Util', () => {
  beforeEach(() => {
    api.get.mockImplementation((url) => {
      if (url.includes('/notifications/token')) return Promise.resolve({ data: null })
      if (url.includes('/notifications/history')) return Promise.resolve({ data: { notifications: [] } })
      if (url.includes('/medicines/schedules/all')) return Promise.resolve({ data: [] })
      if (url.includes('/notifications/channels/status')) {
        return Promise.resolve({
          data: {
            push_enabled: true,
            email_enabled: true,
            sms_enabled: false,
            caregiver_escalation_enabled: true,
            fcm_configured: false,
            smtp_configured: false,
            twilio_configured: false,
            registered_devices: 0,
            default_refill_lead_days: 5,
            quiet_hours_start: '22:00',
            quiet_hours_end: '07:00',
            scheduler_enabled: true,
          },
        })
      }
      return Promise.resolve({ data: {} })
    })
  })

  it('displays channel status strip and triggers automated scheduler sweep', async () => {
    const showToast = vi.fn()
    api.post.mockResolvedValue({
      data: {
        due_reminders_sent: 1,
        expiry_alerts_sent: 1,
        refill_alerts_sent: 0,
        total_sent: 2,
      },
    })

    render(<PushNotificationModule showToast={showToast} medicines={[]} />)

    await waitFor(() => {
      expect(screen.getByText(/Quiet Hours: 22:00/)).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('Prescription Expiry'))
    expect(screen.getByDisplayValue('Prescription Expiring Soon: Metformin')).toBeInTheDocument()

    fireEvent.click(screen.getByText(/Run Auto-Check Now/))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/notifications/run-scheduler')
    })
    expect(showToast).toHaveBeenCalledWith(expect.stringContaining('2 alert(s) dispatched'))
  })

  it('generates valid recurring Google Calendar URL', () => {
    const url = buildGoogleCalendarUrl({
      medicineName: 'Metformin',
      dosage: '500 mg',
      timeStr: '08:00',
      repeatDays: 'Daily',
    })
    expect(url).toContain('https://calendar.google.com/calendar/render')
    expect(url).toContain('RRULE%3AFREQ%3DDAILY')
    expect(url).toContain('Metformin')
  })
})

describe('PrescriptionOCRModule', () => {
  it('flags non-AIza/sk- autofilled passwords and displays backend warnings visibly', async () => {
    api.get.mockResolvedValue({ data: [] })
    api.post.mockResolvedValue({
      data: {
        scan_id: 99,
        filename: 'sample.txt',
        file_type: 'text',
        ocr_engine: 'Clinical NLP',
        raw_text: 'Tab. Metformin 500 mg OD',
        overall_confidence: 0.9,
        extracted_medicines: [
          {
            name: 'Metformin',
            dosage: '500 mg',
            form: 'Tablet',
            quantity: 30,
            frequency: 'Once daily',
            disease_category: 'Diabetes',
            meal_relation: 'After Meal',
            schedule_times: ['08:00'],
            confidence: 0.95,
          },
        ],
        warnings: ['Verify handwriting spelling before import.'],
        created_at: '2026-12-17T10:00:00Z',
      },
    })

    render(<PrescriptionOCRModule onRefresh={vi.fn()} showToast={vi.fn()} />)

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/ocr/scans')
    })

    // Simulate browser autofilling a regular password into Vision API Key field
    fireEvent.click(screen.getByText('+ Add Gemini / OpenAI Key'))
    const keyInput = screen.getByPlaceholderText('AIzaSy... or sk-...')
    fireEvent.change(keyInput, { target: { value: 'Password123!' } })
    expect(screen.getByText(/Key must start with "AIza"/)).toBeInTheDocument()

    // Clear removes the invalid autofilled value cleanly
    fireEvent.click(screen.getByText('Clear'))
    expect(screen.queryByText(/Key must start with "AIza"/)).not.toBeInTheDocument()

    // Sample prescription scan surfaces backend warnings banner
    fireEvent.click(screen.getByText(/Diabetes & Blood Pressure Rx/))
    await waitFor(() => {
      expect(screen.getByText('Verify handwriting spelling before import.')).toBeInTheDocument()
    })
  })
})
