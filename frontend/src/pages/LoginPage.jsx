import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { FiLogIn } from 'react-icons/fi'
import { useUser } from '../context/UserContext'

export default function LoginPage() {
  const { login } = useUser()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const successNotice = location.state?.message || ''
  const redirectTarget = location.state?.from || ''

  const handleSubmit = async e => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const result = await login(username.trim(), password)
      if (!result.ok) {
        setError(result.message)
        return
      }
      if (redirectTarget) {
        navigate(redirectTarget, { replace: true })
      } else if (result.profile?.is_staff_member) {
        navigate('/counter', { replace: true })
      } else {
        navigate('/services', { replace: true })
      }
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="card card-body">
        <div style={{ marginBottom: 20 }}>
          <h1 className="page-title" style={{ fontSize: '1.5rem' }}>
            Log in to QueueWise
          </h1>
          <p className="page-subtitle">
            Sign in to book time slots, view priority desks, and track your live token.
          </p>
        </div>

        {successNotice && (
          <div className="banner banner-success" style={{ marginBottom: 16 }}>
            <p className="banner-text">{successNotice}</p>
          </div>
        )}

        {error && (
          <div className="banner banner-danger" style={{ marginBottom: 16 }}>
            <p className="banner-text">{error}</p>
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-field">
            <label className="form-label" htmlFor="login-username">
              Username
            </label>
            <input
              id="login-username"
              type="text"
              className="text-input"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="e.g. Meera or Arjun"
              required
              autoComplete="username"
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              className="text-input"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
              autoComplete="current-password"
            />
          </div>

          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
            <FiLogIn size={16} />
            {submitting ? 'Signing in…' : 'Log in'}
          </button>
        </form>

        <div
          style={{
            marginTop: 20,
            paddingTop: 16,
            borderTop: '1px solid var(--border)',
            fontSize: '0.88rem',
            color: 'var(--text-muted)',
          }}
        >
          <p style={{ margin: '0 0 8px' }}>
            New citizen? <Link to="/register">Create an account</Link>
          </p>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-subtle)' }}>
            Demo accounts: <strong>Meera</strong> / <code>secret123</code> (citizen) or{' '}
            <strong>Arjun</strong> / <code>secret123</code> (staff, Counter 3).
          </p>
        </div>
      </div>
    </div>
  )
}
