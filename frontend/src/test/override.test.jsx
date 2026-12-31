import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import OverrideForm from '../components/cr/OverrideForm.jsx'
import * as crApi from '../api/cr.js'

vi.mock('../api/cr.js', () => ({
  createCROverride: vi.fn(),
}))

describe('OverrideForm', () => {
  const subjects = [{ id: 10, code: 'CN', name: 'Computer Networks' }]
  const faculty = [{ id: 20, name: 'Dr. G. Prasanthi', department: 'CSE' }]

  it('shows 409 clash details when teacher is busy', async () => {
    const user = userEvent.setup()
    const clashErr = new Error('Dr. G. Prasanthi is already booked')
    clashErr.status = 409
    clashErr.clashes = [{ message: 'Dr. G. Prasanthi is already booked in II Year · CSE II' }]
    crApi.createCROverride.mockRejectedValueOnce(clashErr)

    render(<OverrideForm subjects={subjects} faculty={faculty} onCreated={vi.fn()} />)

    // Ensure a non-Sunday date
    const dateInput = screen.getByLabelText(/date/i)
    await user.clear(dateInput)
    await user.type(dateInput, '2026-12-29')

    await user.selectOptions(screen.getByLabelText(/subject/i), '10')
    await user.selectOptions(screen.getByLabelText(/faculty/i), '20')
    await user.click(screen.getByRole('button', { name: /create override/i }))

    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent(/already booked/i)
      expect(alert).toHaveTextContent(/CSE II/i)
    })
  })
})
