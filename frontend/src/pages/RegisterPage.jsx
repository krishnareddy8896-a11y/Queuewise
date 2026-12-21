import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { FiUserPlus } from 'react-icons/fi'
import { apiFetch, extractErrorMessage } from '../api'

export default function RegisterPage() {
  const navigate = useNavigate()

  const [form, setForm] = useState({
    username: '',
    email: '',
    phone: '',
    password: '',
  })
  const [fieldErrors, setFieldErrors] = useState({})
  const [generalError, setGeneralError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleChange = e => {
    const { name, value } = e.target
    setForm(prev => ({ ...prev, [name]: value }))
    setFieldErrors(prev => ({ ...prev, [name]: '' }))
  }

  const handleSubmit = async e => {
    e.preventDefault()
    setFieldErrors({})
    setGeneralError('')
    setSubmitting(true)
    try {
      const res = await apiFetch('/api/users/register/', {
        method: 'POST',
        body: {
          username: form.username.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          password: form.password,
        },
      })

      if (!res.ok) {
        if (res.data && typeof res.data === 'object' && !res.data.detail) {
          const mapped = {}
          for (const [key, val] of Object.entries(res.data)) {
            mapped[key] = Array.isArray(val) ? val[0] : String(val)
          }
          setFieldErrors(mapped)
        } else {
          setGeneralError(extractErrorMessage(res.data, 'Could not create your account.'))
        }
        return
      }

      // Registration intentionally returns only a message and NO token.
      // Send the citizen to /login to sign in.
      navigate('/login', {
        replace: true,
        state: { message: res.data?.message || 'Account created! Please log in.' },
      })
    } catch (err) {
      setGeneralError(err.message || 'Unable to connect to the server.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="card card-body">
        <div style={{ marginBottom: 20 }}>
          <h1 className="page-title" style={{ fontSize: '1.5rem' }}>
            Create a citizen account
          </h1>
          <p className="page-subtitle">
            Register once to book appointments and check your live queue position.
          </p>
        </div>

        {generalError && (
          <div className="banner banner-danger" style={{ marginBottom: 16 }}>
            <p className="banner-text">{generalError}</p>
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-field">
            <label className="form-label" htmlFor="reg-username">
              Username
            </label>
            <input
              id="reg-username"
              name="username"
              type="text"
              className="text-input"
              value={form.username}
              onChange={handleChange}
              placeholder="Choose a unique username"
              required
            />
            {fieldErrors.username && <span className="field-error">{fieldErrors.username}</span>}
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="reg-email">
              Email (optional)
            </label>
            <input
              id="reg-email"
              name="email"
              type="email"
              className="text-input"
              value={form.email}
              onChange={handleChange}
              placeholder="you@example.com"
            />
            {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="reg-phone">
              Phone (optional)
            </label>
            <input
              id="reg-phone"
              name="phone"
              type="tel"
              className="text-input"
              value={form.phone}
              onChange={handleChange}
              placeholder="e.g. 9876500011"
            />
            {fieldErrors.phone && <span className="field-error">{fieldErrors.phone}</span>}
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="reg-password">
              Password
            </label>
            <input
              id="reg-password"
              name="password"
              type="password"
              className="text-input"
              value={form.password}
              onChange={handleChange}
              placeholder="At least 6 characters"
              minLength={6}
              required
            />
            {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
          </div>

          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
            <FiUserPlus size={16} />
            {submitting ? 'Creating account…' : 'Register'}
          </button>
        </form>

        <p
          style={{
            marginTop: 20,
            paddingTop: 16,
            borderTop: '1px solid var(--border)',
            fontSize: '0.88rem',
            color: 'var(--text-muted)',
          }}
        >
          Already registered? <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  )
}
