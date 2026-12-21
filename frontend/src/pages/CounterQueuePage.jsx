import { useCallback, useEffect, useState } from 'react'
import { FiCalendar, FiList, FiRefreshCw } from 'react-icons/fi'
import { apiFetch, extractErrorMessage } from '../api'
import { useUser } from '../context/UserContext'
import { todayISO } from '../utils/date'
import { NEXT_STATUS_LABELS } from '../utils/format'
import LoadingView from '../components/LoadingView'
import RetryView from '../components/RetryView'
import StatusBadge from '../components/StatusBadge'

export default function CounterQueuePage() {
  const { user } = useUser()
  const [selectedDate, setSelectedDate] = useState(() => todayISO())
  const [queue, setQueue] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionBanner, setActionBanner] = useState(null)
  const [busyId, setBusyId] = useState(null)

  // Plain array from the server (NOT wrapped in .results!)
  // Ordered by token_number; cancelled and no_show rows are absent.
  const fetchQueue = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiFetch(
        `/api/counter/queue/?date=${encodeURIComponent(selectedDate)}`,
      )
      if (!res.ok) {
        setError(extractErrorMessage(res.data, 'Could not load counter queue.'))
        return
      }
      setQueue(Array.isArray(res.data) ? res.data : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [selectedDate])

  useEffect(() => {
    fetchQueue()
  }, [fetchQueue])

  const handleStatusChange = async (bookingId, nextStatus) => {
    setActionBanner(null)
    setBusyId(bookingId)
    try {
      const res = await apiFetch(`/api/counter/queue/${bookingId}/status/`, {
        method: 'PATCH',
        body: { status: nextStatus },
      })
      if (!res.ok) {
        setActionBanner({
          type: 'danger',
          text: extractErrorMessage(res.data, 'Could not update token status.'),
        })
        return
      }
      setActionBanner({
        type: 'success',
        text: `Token #${res.data.token_number} moved to ${res.data.status}.`,
      })
      fetchQueue()
    } catch (err) {
      setActionBanner({ type: 'danger', text: err.message })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Live Queue</h1>
          <p className="page-subtitle">
            {user?.counter_name || 'Your Counter'} ({user?.department}) — Showing your counter's
            tokens only. Cancelled and no-show rows are excluded.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.88rem' }}>
            <FiCalendar size={15} />
            <input
              type="date"
              className="text-input"
              style={{ width: 'auto', padding: '7px 10px' }}
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
            />
          </label>
          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchQueue}>
            <FiRefreshCw size={14} />
            Refresh queue
          </button>
        </div>
      </div>

      {actionBanner && (
        <div className={`banner banner-${actionBanner.type}`} role="alert">
          <p className="banner-text">{actionBanner.text}</p>
        </div>
      )}

      {loading ? (
        <div className="card">
          <LoadingView message="Loading today's live queue…" />
        </div>
      ) : error ? (
        <RetryView
          title="Could not load queue"
          message={error}
          onRetry={fetchQueue}
        />
      ) : queue.length === 0 ? (
        <div className="card center-state">
          <FiList size={34} color="#64748b" />
          <h3 className="center-state-title">Queue is empty</h3>
          <p className="center-state-text">
            There are no active or served tokens for your counter on {selectedDate}.
          </p>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Slot</th>
                  <th>Service</th>
                  <th>Visitor</th>
                  <th>Position</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {queue.map(row => {
                  const isServing = row.status === 'serving'
                  const nextLabel = row.next_status
                    ? NEXT_STATUS_LABELS[row.next_status] || row.next_status
                    : null
                  const rowBusy = busyId === row.id
                  return (
                    <tr key={row.id} className={isServing ? 'row-serving' : ''}>
                      <td>
                        <strong style={{ fontSize: '1.15rem' }}>#{row.token_number}</strong>
                      </td>
                      <td style={{ fontWeight: 600 }}>{row.slot_time}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{row.service_name}</div>
                        {row.notes && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                            {row.notes}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{row.visitor_name}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                          {row.visitor_phone}
                        </div>
                      </td>
                      <td>
                        {isServing
                          ? 'At desk'
                          : row.position_in_queue !== null
                          ? `#${row.position_in_queue}`
                          : '—'}
                      </td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 8 }}>
                          {row.next_status && (
                            <button
                              type="button"
                              className={`btn btn-sm ${
                                row.next_status === 'served' ? 'btn-accent' : 'btn-primary'
                              }`}
                              disabled={rowBusy}
                              onClick={() => handleStatusChange(row.id, row.next_status)}
                            >
                              {rowBusy ? 'Updating…' : nextLabel}
                            </button>
                          )}
                          {row.can_no_show && (
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              disabled={rowBusy}
                              onClick={() => handleStatusChange(row.id, 'no_show')}
                            >
                              No show
                            </button>
                          )}
                          {!row.next_status && !row.can_no_show && (
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-subtle)' }}>
                              Done
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
