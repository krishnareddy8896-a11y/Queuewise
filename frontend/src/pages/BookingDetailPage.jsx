import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { FiArrowLeft, FiCheckCircle, FiRefreshCw } from 'react-icons/fi'
import { apiFetch, extractErrorMessage } from '../api'
import { formatReadableDate, formatTimeStamp } from '../utils/date'
import { formatCurrency } from '../utils/format'
import LoadingView from '../components/LoadingView'
import RetryView from '../components/RetryView'
import StatusBadge from '../components/StatusBadge'
import NotFoundPage from './NotFoundPage'

export default function BookingDetailPage() {
  const { id } = useParams()
  const location = useLocation()

  const [booking, setBooking] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionMsg, setActionMsg] = useState(null)
  const [cancelling, setCancelling] = useState(false)

  const justBooked = Boolean(location.state?.justBooked)

  const fetchBooking = useCallback(async () => {
    setLoading(true)
    setError(null)
    setNotFound(false)
    try {
      const res = await apiFetch(`/api/bookings/${id}/`)
      if (res.status === 404) {
        setNotFound(true)
        return
      }
      if (!res.ok) {
        setError(extractErrorMessage(res.data, 'Could not load booking details.'))
        return
      }
      setBooking(res.data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchBooking()
  }, [fetchBooking])

  const handleCancel = async () => {
    setActionMsg(null)
    setCancelling(true)
    try {
      const res = await apiFetch(`/api/bookings/${id}/cancel/`, {
        method: 'POST',
      })
      if (!res.ok) {
        setActionMsg({
          type: 'danger',
          text: extractErrorMessage(res.data, 'Could not cancel this booking.'),
        })
        return
      }
      setBooking(res.data)
      setActionMsg({
        type: 'success',
        text: 'Booking cancelled. Your seat has been returned to the slot grid.',
      })
    } catch (err) {
      setActionMsg({ type: 'danger', text: err.message })
    } finally {
      setCancelling(false)
    }
  }

  if (loading) {
    return (
      <div className="card">
        <LoadingView message="Fetching live token status…" />
      </div>
    )
  }

  if (notFound) {
    return (
      <NotFoundPage
        title="Booking not found"
        message="This booking could not be found or belongs to another account."
      />
    )
  }

  if (error) {
    return (
      <RetryView
        title="Could not load booking"
        message={error}
        onRetry={fetchBooking}
      />
    )
  }

  const posDisplay =
    booking.status === 'serving'
      ? 'At counter'
      : booking.position_in_queue !== null && booking.position_in_queue !== undefined
      ? `#${booking.position_in_queue}`
      : '—'

  const waitDisplay =
    booking.status === 'serving'
      ? '0 min'
      : booking.estimated_wait_minutes !== null && booking.estimated_wait_minutes !== undefined
      ? `~${booking.estimated_wait_minutes} min`
      : '—'

  return (
    <div style={{ maxWidth: 740, margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 18,
          flexWrap: 'wrap',
        }}
      >
        <Link to="/bookings" className="btn btn-secondary btn-sm">
          <FiArrowLeft size={14} />
          Back to my bookings
        </Link>
        <button type="button" className="btn btn-secondary btn-sm" onClick={fetchBooking}>
          <FiRefreshCw size={14} />
          Refresh live position
        </button>
      </div>

      {justBooked && !actionMsg && (
        <div className="banner banner-success">
          <div className="banner-content">
            <FiCheckCircle size={18} style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <p className="banner-title">Token confirmed!</p>
              <p className="banner-text">
                Your slot is reserved. Keep this token number handy when you visit the counter.
              </p>
            </div>
          </div>
        </div>
      )}

      {actionMsg && (
        <div className={`banner banner-${actionMsg.type}`}>
          <p className="banner-text">{actionMsg.text}</p>
        </div>
      )}

      <div className="card ticket-card">
        <div className="ticket-header">
          <div>
            <div className="ticket-token-label">Queue Token</div>
            <div className="ticket-token-number">#{booking.token_number}</div>
            <div style={{ marginTop: 6, fontSize: '0.92rem', opacity: 0.9 }}>
              {booking.service_name}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ marginBottom: 10 }}>
              <StatusBadge status={booking.status} />
            </div>
            <div style={{ fontSize: '0.84rem', opacity: 0.85 }}>
              {booking.service_department}
            </div>
            {booking.counter_name && (
              <div style={{ fontSize: '0.8rem', opacity: 0.72 }}>{booking.counter_name}</div>
            )}
          </div>
        </div>

        {/* Live computed metrics (never stored in the DB!) */}
        <div className="ticket-metrics">
          <div>
            <div className="ticket-metric-label">Position in Queue</div>
            <div className="ticket-metric-value" style={{ color: 'var(--primary)' }}>
              {posDisplay}
            </div>
          </div>
          <div>
            <div className="ticket-metric-label">Now Serving</div>
            <div className="ticket-metric-value">
              {booking.now_serving ? `#${booking.now_serving}` : '—'}
            </div>
          </div>
          <div>
            <div className="ticket-metric-label">Est. Wait</div>
            <div className="ticket-metric-value">{waitDisplay}</div>
          </div>
          <div>
            <div className="ticket-metric-label">Fee Snapshot</div>
            <div className="ticket-metric-value">{formatCurrency(booking.fee_charged)}</div>
          </div>
        </div>

        <div className="card-body">
          <div className="meta-grid" style={{ marginTop: 0 }}>
            <div className="meta-tile">
              <div className="meta-tile-label">Date</div>
              <div className="meta-tile-value">{formatReadableDate(booking.booking_date)}</div>
            </div>
            <div className="meta-tile">
              <div className="meta-tile-label">Time Slot</div>
              <div className="meta-tile-value">{booking.slot_time}</div>
            </div>
            <div className="meta-tile">
              <div className="meta-tile-label">Visitor Name</div>
              <div className="meta-tile-value">{booking.visitor_name}</div>
            </div>
            <div className="meta-tile">
              <div className="meta-tile-label">Visitor Phone</div>
              <div className="meta-tile-value">{booking.visitor_phone}</div>
            </div>
            <div className="meta-tile">
              <div className="meta-tile-label">Booked At</div>
              <div className="meta-tile-value" style={{ fontSize: '0.86rem' }}>
                {formatTimeStamp(booking.booked_at)}
              </div>
            </div>
            <div className="meta-tile">
              <div className="meta-tile-label">Served At</div>
              <div className="meta-tile-value" style={{ fontSize: '0.86rem' }}>
                {booking.served_at ? formatTimeStamp(booking.served_at) : '—'}
              </div>
            </div>
          </div>

          {booking.notes && (
            <div
              style={{
                marginTop: 16,
                padding: 12,
                borderRadius: 'var(--radius-sm)',
                background: 'var(--surface-alt)',
                fontSize: '0.88rem',
              }}
            >
              <strong>Notes:</strong> {booking.notes}
            </div>
          )}

          {booking.service === null && (
            <div className="banner banner-info" style={{ marginTop: 16, marginBottom: 0 }}>
              <p className="banner-text">
                This service has since been withdrawn, but your historical booking record and fee
                snapshot remain preserved.
              </p>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginTop: 22,
              paddingTop: 16,
              borderTop: '1px solid var(--border)',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '0.82rem', color: 'var(--text-subtle)' }}>
              Booking ID #{booking.id} · Position updates freshly on every reload
            </span>
            {booking.can_cancel && (
              <button
                type="button"
                className="btn btn-danger-outline"
                disabled={cancelling}
                onClick={handleCancel}
              >
                {cancelling ? 'Cancelling…' : 'Cancel booking'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
