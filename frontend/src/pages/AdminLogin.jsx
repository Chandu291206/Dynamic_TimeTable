import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth.js'

export default function AdminLogin() {
  const navigate = useNavigate()
  const { user, login, loading: authLoading } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!authLoading && user) {
      if (user.role === 'ADMIN' || user.role === 'HOD') {
        navigate('/admin/dashboard', { replace: true })
      } else if (user.role === 'FACULTY') {
        navigate('/faculty/dashboard', { replace: true })
      } else if (user.role === 'CR') {
        navigate('/cr/dashboard', { replace: true })
      }
    }
  }, [user, authLoading, navigate])

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('Username and password are required.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const session = await login(username.trim(), password)
      const role = session?.user?.role
      if (role === 'ADMIN' || role === 'HOD') {
        navigate('/admin/dashboard')
      } else if (role === 'FACULTY') {
        navigate('/faculty/dashboard')
      } else if (role === 'CR') {
        navigate('/cr/dashboard')
      } else {
        navigate('/')
      }
    } catch (err) {
      setError(err.message || 'Sign-in failed. Check your username and password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="login-page" aria-labelledby="staff-login-heading">
      <div className="login-card login-card--admin">
        <Link className="back-link" to="/">← All classes</Link>
        <p className="kicker kicker--admin">GRIET Timetable Portal</p>
        <h1 id="staff-login-heading">Staff sign in</h1>
        <p className="login-desc">
          Sign in with your administrator, HOD, faculty, or class representative account. You will be routed to your workspace automatically.
        </p>

        {error && (
          <div className="form-error-alert" role="alert">
            <span aria-hidden="true">⚠</span>
            <p>{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <div className="form-group">
            <label htmlFor="admin-username" className="field-label">Username</label>
            <input
              id="admin-username"
              type="text"
              className="text-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your username"
              autoComplete="username"
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="admin-password" className="field-label">Password</label>
            <input
              id="admin-password"
              type="password"
              className="text-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
              disabled={submitting}
            />
          </div>

          <button type="submit" className="button auth-submit-btn button--admin" disabled={submitting}>
            {submitting ? 'Verifying credentials…' : 'Sign in →'}
          </button>
        </form>
      </div>
    </section>
  )
}
