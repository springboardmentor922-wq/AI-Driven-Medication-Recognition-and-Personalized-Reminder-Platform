import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import ClinicalSafetyAndCarePlanModule from '../components/ClinicalSafetyAndCarePlanModule'
import api from '../services/api'

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}))

vi.mock('../utils/sound', () => ({
  sound: {
    playSuccessChime: vi.fn(),
    playReminderAlarm: vi.fn(),
  },
}))

describe('ClinicalSafetyAndCarePlanModule (Milestone 5)', () => {
  beforeEach(() => {
    api.get.mockImplementation((url) => {
      if (url.includes('/care-plans/metrics')) {
        return Promise.resolve({
          data: {
            total_plans: 1,
            draft_count: 1,
            approved_count: 0,
            approval_rate_pct: 0,
            avg_edits_per_plan: 0,
            total_estimated_minutes_saved: 0,
          },
        })
      }
      if (url.includes('/care-plans')) {
        return Promise.resolve({
          data: [
            {
              id: 11,
              title: 'Cardiology Review Plan',
              patient_summary: 'Take Lisinopril 10 mg every morning before breakfast.',
              follow_up_date: '2026-12-30',
              medications: [{ name: 'Lisinopril', dosage: '10 mg', frequency: 'Once daily' }],
              lifestyle_recommendations: ['Limit sodium intake.'],
              red_flag_symptoms: ['Chest pain or severe dizziness'],
              status: 'DRAFT',
              imported_to_tracker: false,
            },
          ],
        })
      }
      if (url.includes('/safety/interactions')) {
        return Promise.resolve({
          data: {
            checked_medicines: ['Warfarin'],
            polypharmacy_risk: 'HIGH',
            total_interactions: 1,
            drug_drug_interactions: [],
            food_drug_interactions: [
              {
                interaction_type: 'FOOD_DRUG',
                severity: 'HIGH',
                primary_drug: 'Warfarin',
                interacting_with: 'Vitamin-K Greens',
                clinical_effect: 'Destabilizes INR.',
                recommendation: 'Keep intake consistent.',
              },
            ],
            openfda_status: 'offline_verified',
          },
        })
      }
      if (url.includes('/safety/sos')) {
        return Promise.resolve({ data: [] })
      }
      return Promise.resolve({ data: {} })
    })
  })

  it('allows caregiver to approve draft care plan and check candidate drug interactions', async () => {
    const showToast = vi.fn()
    api.post.mockResolvedValue({ data: { caregivers_notified_count: 1, status: 'APPROVED_SHARED' } })

    render(<ClinicalSafetyAndCarePlanModule role="CAREGIVER" showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByText('Cardiology Review Plan')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('Approve & Share with Patient'))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/care-plans/11/approve')
    })

    // Switch to Drug & Food Safety Engine tab
    fireEvent.click(screen.getByText('Drug & Food Safety Engine'))
    expect(screen.getByText('Warfarin + Vitamin-K Greens')).toBeInTheDocument()

    // Trigger 1-touch Emergency SOS button
    fireEvent.click(screen.getByText(/Emergency SOS$/))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/safety/sos',
        expect.objectContaining({ location_label: 'Patient Registered Residence' })
      )
    })
  })
})
