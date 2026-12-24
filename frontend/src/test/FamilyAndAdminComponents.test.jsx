import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import FamilyProfilesPanel, { FamilySwitcherBar } from '../components/FamilyProfilesPanel'
import AdminOperationsPanel from '../components/AdminOperationsPanel'
import api from '../services/api'

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))

describe('FamilyProfilesPanel & FamilySwitcherBar', () => {
  const members = [
    { id: 1, full_name: 'Aarav', relationship_label: 'Self', is_primary: true, blood_group: 'O+' },
    { id: 2, full_name: 'Lakshmi', relationship_label: 'Mother', is_primary: false, blood_group: 'B+' },
  ]

  beforeEach(() => {
    api.post.mockResolvedValue({
      data: { id: 3, full_name: 'Rohan', relationship_label: 'Father', is_primary: false, blood_group: 'A+' },
    })
    api.delete.mockResolvedValue({ data: null })
  })

  it('switches household profiles when clicked in FamilySwitcherBar', () => {
    const onSelect = vi.fn()
    const onAdd = vi.fn()
    render(
      <FamilySwitcherBar
        familyMembers={members}
        activeFamilyId="1"
        onSelectFamily={onSelect}
        onOpenAddFamily={onAdd}
      />
    )

    fireEvent.click(screen.getByText('Lakshmi (Mother)'))
    expect(onSelect).toHaveBeenCalledWith(members[1])

    fireEvent.click(screen.getByText('+ Add Family Member'))
    expect(onAdd).toHaveBeenCalledTimes(1)
  })

  it('protects primary profile from removal and submits new family profile', async () => {
    const onRefresh = vi.fn().mockResolvedValue()
    const onSelect = vi.fn()
    const showToast = vi.fn()

    render(
      <FamilyProfilesPanel
        familyMembers={members}
        activeFamilyId="1"
        onSelectFamily={onSelect}
        onRefreshFamily={onRefresh}
        showToast={showToast}
      />
    )

    // Only dependent member (Mother) has a Remove button
    const removeBtns = screen.getAllByText('Remove')
    expect(removeBtns).toHaveLength(1)

    fireEvent.click(screen.getByText('Add Family Member'))
    fireEvent.change(screen.getByPlaceholderText('e.g. Lakshmi Devi'), {
      target: { value: 'Rohan Sharma' },
    })
    fireEvent.click(screen.getByText('Save Family Profile'))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/profiles/family',
        expect.objectContaining({ full_name: 'Rohan Sharma' })
      )
    })
    expect(onRefresh).toHaveBeenCalled()
  })
})

describe('AdminOperationsPanel', () => {
  it('loads notification settings and audit logs, and saves updated settings', async () => {
    const showToast = vi.fn()
    api.get.mockImplementation((url) => {
      if (url.includes('/admin/settings/notifications')) {
        return Promise.resolve({
          data: {
            id: 1,
            push_notifications_enabled: true,
            email_reminders_enabled: true,
            sms_reminders_enabled: false,
            caregiver_escalation_enabled: true,
            default_refill_lead_days: 5,
            quiet_hours_start: '22:00',
            quiet_hours_end: '07:00',
          },
        })
      }
      return Promise.resolve({
        data: [
          {
            id: 10,
            actor_email: 'admin@example.com',
            actor_role: 'ADMIN',
            action: 'CAREGIVER_ASSIGNED',
            details: 'Assigned Bob -> Anu',
            created_at: '2026-12-17T10:00:00Z',
          },
        ],
      })
    })
    api.put.mockResolvedValue({
      data: {
        id: 1,
        push_notifications_enabled: true,
        email_reminders_enabled: true,
        sms_reminders_enabled: true,
        caregiver_escalation_enabled: true,
        default_refill_lead_days: 5,
        quiet_hours_start: '22:00',
        quiet_hours_end: '07:00',
      },
    })

    render(<AdminOperationsPanel refreshKey={0} showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByText('Assigned Bob -> Anu')).toBeInTheDocument()
    })

    const smsCheckbox = screen.getByLabelText('SMS / WhatsApp Channel')
    expect(smsCheckbox).not.toBeChecked()
    fireEvent.click(smsCheckbox)
    expect(smsCheckbox).toBeChecked()

    fireEvent.click(screen.getByText('Save Global Settings'))

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        '/admin/settings/notifications',
        expect.objectContaining({ sms_reminders_enabled: true })
      )
    })
    expect(showToast).toHaveBeenCalledWith('✓ Global notification settings saved!')
  })
})
