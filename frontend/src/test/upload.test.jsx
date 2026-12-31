import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import UploadExcelModal from '../admin/UploadExcelModal.jsx'

describe('UploadExcelModal', () => {
  it('renders upload modal when open and triggers onClose', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    render(<UploadExcelModal isOpen={true} onClose={onClose} onSuccess={vi.fn()} />)

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText(/upload & convert timetable/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /close/i }))
    expect(onClose).toHaveBeenCalled()
  })
})
