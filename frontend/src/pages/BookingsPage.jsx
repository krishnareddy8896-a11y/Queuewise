import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FiCalendar, FiRefreshCw } from 'react-icons/fi'
import { apiFetch, extractErrorMessage } from '../api'
import { formatReadableDate } from '../utils/date'
import { formatCurrency } from '../utils/format'
import LoadingView from '../components/LoadingView'
import RetryView from '../components/RetryView'
import StatusBadge from '../components/StatusBadge'

export default function BookingsPage() {
  const [data, setData] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionMsg, setActionMsg] = useState(null)
  const [cancellingId, setCancellingId] = useState(null)

  const fetchBookings = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiFetch(`/api/bookings/?page=${page}&page_size=10`)
      if (!res.ok) {
        setError(extractErrorMessage(res.data, 'Could not load your bookings.'))
        return
      }
      setData(res.data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => {
    fetchBookings()
  }, [fetchBookings])

  const handleCancel = async bookingId => {
    setActionMsg(null)
    setCancellingId(bookingId)
    try {
      const res = await apiFetch(`/api/bookings/${bookingId}/cancel/`, {
        method: 'POST',
      })
      if (!res.ok) {
        setActionMsg({
          type: 'danger',
          text: extractErrorMessage(res.data, 'Could not cancel this booking.'),
        })
        return
      }
      setActionMsg({
        type: 'success',
        text: `Token #${res.data.token_number} cancelled. Your seat has been returned to the slot.`,
      })
      fetchBookings()
    } catch (err) {
      setActionMsg({ type: 'danger', text: err.message })
    } finally {
      setCancellingId(null)
    }
  }

  const bookings = data?.results || []
  const totalPages = data?.total_pages || 1

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Bookings</h1>
          <p className="page-subtitle">
            Track your tokens, view live queue positions, or cancel upcoming appointments.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={fetchBookings}>
            <FiRefreshCw size={15} />
            Refresh
          </button>
          <Link to="/services" className="btn btn-primary">
            Book a service
          </Link>
        </div>
      </div>

      {actionMsg && (
        <div className={`banner banner-${actionMsg.type}`}>
          <p className="banner-text">{actionMsg.text}</p>
        </div>
      )}

      {loading ? (
        <div className="card">
          <LoadingView message="Loading your bookings…" />
        </div>
      ) : error ? (
        <RetryView
          title="Could not load bookings"
          message={error}
          onRetry={fetchBookings}
        />
      ) : bookings.length === 0 ? (
        <div className="card center-state">
          <FiCalendar size={34} color="#64748b" />
          <h3 className="center-state-title">No bookings yet</h3>
          <p className="center-state-text">
            Pick a city service and reserve a time slot to get your first queue token.
          </p>
          <Link to="/services" className="btn btn-primary">
            Browse services
          </Link>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Service</th>
                  <th>Date &amp; Slot</th>
                  <th>Fee Paid</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map(b => (
                  <tr key={b.id}>
                    <td>
                      <Link
                        to={`/bookings/${b.id}`}
                        style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--primary)' }}
                      >
                        #{b.token_number}
                      </Link>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{b.service_name}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-subtle)' }}>
                        {b.service_department}
                        {b.service === null && ' (service withdrawn)'}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{formatReadableDate(b.booking_date)}</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        Slot {b.slot_time}
                      </div>
                    </td>
                    <td style={{ fontWeight: 700 }}>{formatCurrency(b.fee_charged)}</td>
                    <td>
                      <StatusBadge status={b.status} />
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: 8 }}>
                        <Link to={`/bookings/${b.id}`} className="btn btn-secondary btn-sm">
                          View token
                        </Link>
                        {b.can_cancel && (
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            disabled={cancellingId === b.id}
                            onClick={() => handleCancel(b.id)}
                          >
                            {cancellingId === b.id ? 'Cancelling…' : 'Cancel'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="pagination" style={{ paddingBottom: 18, marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!data?.previous || page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
              >
                ← Previous
              </button>
              <span className="pagination-info">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!data?.next || page >= totalPages}
                onClick={() => setPage(p => p + 1)}
              >
                Next →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
