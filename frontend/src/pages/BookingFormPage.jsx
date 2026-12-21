import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { FiAlertTriangle, FiArrowLeft, FiCheckCircle } from 'react-icons/fi'
import { apiFetch, extractErrorMessage } from '../api'
import { useUser } from '../context/UserContext'
import { formatReadableDate, todayISO } from '../utils/date'
import { formatCurrency } from '../utils/format'
import LoadingView from '../components/LoadingView'
import RetryView from '../components/RetryView'

export default function BookingFormPage() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useUser()

  const chosenDate = searchParams.get('date') || todayISO()
  const chosenSlot = searchParams.get('slot') || ''

  const [service, setService] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [visitorName, setVisitorName] = useState('')
  const [visitorPhone, setVisitorPhone] = useState('')
  const [notes, setNotes] = useState('')

  const [fieldErrors, setFieldErrors] = useState({})
  const [conflictBanner, setConflictBanner] = useState('')
  const [generalError, setGeneralError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (user) {
      setVisitorName(prev => prev || user.username || '')
      setVisitorPhone(prev => prev || user.phone || '')
    }
  }, [user])

  const fetchService = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await apiFetch(`/api/services/${id}/`)
      if (!res.ok) {
        setLoadError(extractErrorMessage(res.data, 'Could not load selected service.'))
        return
      }
      setService(res.data)
    } catch (err) {
      setLoadError(err.message)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchService()
  }, [fetchService])

  const handleSubmit = async e => {
    e.preventDefault()
    setFieldErrors({})
    setConflictBanner('')
    setGeneralError('')
    setSubmitting(true)

    try {
      const res = await apiFetch('/api/bookings/', {
        method: 'POST',
        body: {
          service: Number(id),
          booking_date: chosenDate,
          slot_time: chosenSlot,
          visitor_name: visitorName.trim(),
          visitor_phone: visitorPhone.trim(),
          notes: notes.trim(),
        },
      })

      if (res.status === 201 && res.data?.id) {
        navigate(`/bookings/${res.data.id}`, {
          replace: true,
          state: { justBooked: true },
        })
        return
      }

      // 409 Conflict: the slot filled up while you were filling the form.
      // Send the user back to the slot grid with fresh availability!
      if (res.status === 409) {
        setConflictBanner(
          extractErrorMessage(
            res.data,
            'This time slot just filled up. Please return to the slot grid and choose another slot.',
          ),
        )
        return
      }

      // 400 Bad Request: show field errors under the exact field that caused them.
      if (res.status === 400 && res.data && typeof res.data === 'object') {
        if (res.data.detail) {
          setGeneralError(res.data.detail)
        } else {
          const mapped = {}
          for (const [key, val] of Object.entries(res.data)) {
            mapped[key] = Array.isArray(val) ? val[0] : String(val)
          }
          setFieldErrors(mapped)
          if (mapped.booking_date || mapped.slot_time || mapped.service) {
            setGeneralError(
              mapped.slot_time || mapped.booking_date || mapped.service,
            )
          }
        }
        return
      }

      setGeneralError(extractErrorMessage(res.data, 'Could not complete your booking.'))
    } catch (err) {
      setGeneralError(err.message || 'Unable to reach the server.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="card">
        <LoadingView message="Preparing booking form…" />
      </div>
    )
  }

  if (loadError) {
    return (
      <RetryView
        title="Could not load service"
        message={loadError}
        onRetry={fetchService}
      />
    )
  }

  if (!chosenSlot) {
    return (
      <div className="card center-state" style={{ maxWidth: 560, margin: '32px auto' }}>
        <FiAlertTriangle size={34} color="#d97706" />
        <h2 className="center-state-title">No time slot selected</h2>
        <p className="center-state-text">
          Please pick an open time slot from the service availability grid first.
        </p>
        <Link to={`/services/${id}`} className="btn btn-primary">
          Go to slot grid
        </Link>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      <div style={{ marginBottom: 18 }}>
        <Link to={`/services/${id}`} className="btn btn-secondary btn-sm">
          <FiArrowLeft size={14} />
          Back to slot grid
        </Link>
      </div>

      <div className="card card-body">
        <div style={{ marginBottom: 18 }}>
          <h1 className="page-title" style={{ fontSize: '1.5rem' }}>
            Confirm your booking
          </h1>
          <p className="page-subtitle">
            Review the selected slot below and enter the visitor details for your queue token.
          </p>
        </div>

        {/* Read-only booking selection */}
        <div className="readonly-summary">
          <div>
            <div className="meta-tile-label">Service</div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{service.name}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-subtle)' }}>
              {service.department} · {formatCurrency(service.fee)}
            </div>
          </div>
          <div>
            <div className="meta-tile-label">Date</div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
              {formatReadableDate(chosenDate)}
            </div>
          </div>
          <div>
            <div className="meta-tile-label">Time Slot</div>
            <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--primary)' }}>
              {chosenSlot}
            </div>
          </div>
        </div>

        {/* 409 Conflict Banner */}
        {conflictBanner && (
          <div className="banner banner-warning" role="alert">
            <div className="banner-content">
              <FiAlertTriangle size={20} style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <p className="banner-title">Slot just filled (409 Conflict)</p>
                <p className="banner-text">{conflictBanner}</p>
              </div>
            </div>
            <Link to={`/services/${id}`} className="btn btn-primary btn-sm">
              Pick another slot
            </Link>
          </div>
        )}

        {/* 400 / General Error */}
        {generalError && !conflictBanner && (
          <div className="banner banner-danger" role="alert">
            <p className="banner-text">{generalError}</p>
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-field">
            <label className="form-label" htmlFor="visitor-name">
              Visitor full name
            </label>
            <input
              id="visitor-name"
              type="text"
              className="text-input"
              value={visitorName}
              onChange={e => {
                setVisitorName(e.target.value)
                setFieldErrors(prev => ({ ...prev, visitor_name: '' }))
              }}
              placeholder="Name of the person visiting the counter"
              required
            />
            {fieldErrors.visitor_name && (
              <span className="field-error">{fieldErrors.visitor_name}</span>
            )}
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="visitor-phone">
              Phone number
            </label>
            <input
              id="visitor-phone"
              type="tel"
              className="text-input"
              value={visitorPhone}
              onChange={e => {
                setVisitorPhone(e.target.value)
                setFieldErrors(prev => ({ ...prev, visitor_phone: '' }))
              }}
              placeholder="e.g. 9876500011"
              required
            />
            {fieldErrors.visitor_phone && (
              <span className="field-error">{fieldErrors.visitor_phone}</span>
            )}
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="visitor-notes">
              Notes (optional)
            </label>
            <textarea
              id="visitor-notes"
              rows={3}
              className="textarea-input"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Any reference numbers or special assistance notes…"
            />
            {fieldErrors.notes && <span className="field-error">{fieldErrors.notes}</span>}
          </div>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 6 }}>
            <Link to={`/services/${id}`} className="btn btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              <FiCheckCircle size={17} />
              {submitting ? 'Reserving token…' : 'Confirm & Get Token'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
