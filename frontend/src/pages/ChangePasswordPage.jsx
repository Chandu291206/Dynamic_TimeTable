import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { changePassword } from '../api/auth.js'
import useAuth from '../hooks/useAuth.js'

function dashboardForRole(role) {
  if (role === 'ADMIN' || role === 'HOD') return '/admin/dashboard'
  if (role === 'CR') return '/cr/dashboard'
  if (role === 'FACULTY') return '/faculty/dashboard'
  return '/'
}

export default function ChangePasswordPage() {
  const navigate = useNavigate()
  const { user, loading, updateUser } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true })
    }
  }, [loading, user, navigate])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (newPassword.length < 10) {
      setError('New password must be at least 10 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.')
      return
    }

    setSubmitting(true)
    try {
      const updatedUser = await changePassword(currentPassword, newPassword)
      if (updatedUser) {
        updateUser(updatedUser)
      }
      navigate(dashboardForRole(updatedUser?.role || user?.role), { replace: true })
    } catch (err) {
      setError(err.message || 'Failed to update password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="login-page" aria-labelledby="change-password-heading">
      <div className="login-card">
        <header className="login-header">
          <p className="login-kicker">Account Security</p>
          <h1 id="change-password-heading" className="login-title">Change Password</h1>
          <p className="login-subtitle">
            {user?.mustChangePassword
              ? 'You must set a new password (at least 10 characters) before continuing.'
              : 'Choose a strong password of at least 10 characters.'}
          </p>
        </header>

        {error && (
          <div className="form-error-alert" role="alert">
            <span aria-hidden="true">⚠</span>
            <p>{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form" noValidate>
          <div className="form-group">
            <label htmlFor="current-password" className="field-label">Current Password</label>
            <input
              id="current-password"
              type="password"
              className="text-input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="new-password" className="field-label">New Password (min 10 characters)</label>
            <input
              id="new-password"
              type="password"
              className="text-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              minLength={10}
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="confirm-password" className="field-label">Confirm New Password</label>
            <input
              id="confirm-password"
              type="password"
              className="text-input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              minLength={10}
              required
              disabled={submitting}
            />
          </div>

          <button type="submit" className="btn-primary login-submit" disabled={submitting}>
            {submitting ? 'Updating…' : 'Update Password'}
          </button>
        </form>
      </div>
    </section>
  )
}
