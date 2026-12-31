import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AdminLogin from '../pages/AdminLogin.jsx'
import { AuthContext } from '../context/AuthContext.jsx'

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

describe('Staff sign-in', () => {
  it('shows validation error when submitted empty and routes on success', async () => {
    const user = userEvent.setup()
    const login = vi.fn().mockResolvedValue({ user: { id: 1, username: 'cr1', role: 'CR' } })

    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ user: null, loading: false, login }}>
          <AdminLogin />
        </AuthContext.Provider>
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/username and password are required/i)

    await user.type(screen.getByLabelText(/username/i), 'cr1')
    await user.type(screen.getByLabelText(/password/i), 'crpass12345')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith('cr1', 'crpass12345')
      expect(mockNavigate).toHaveBeenCalledWith('/cr/dashboard')
    })
  })
})
