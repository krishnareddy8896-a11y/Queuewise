import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FiEdit2, FiLayers, FiPlus, FiTrash2, FiZap } from 'react-icons/fi'
import { apiFetch, extractErrorMessage } from '../api'
import { useUser } from '../context/UserContext'
import { formatCurrency } from '../utils/format'
import LoadingView from '../components/LoadingView'
import RetryView from '../components/RetryView'

export default function CounterServicesPage() {
  const { user } = useUser()
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionBanner, setActionBanner] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  const fetchMyServices = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiFetch('/api/counter/services/?page_size=50')
      if (!res.ok) {
        setError(extractErrorMessage(res.data, 'Could not load your services.'))
        return
      }
      setServices(res.data?.results || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchMyServices()
  }, [fetchMyServices])

  const handleWithdraw = async svc => {
    const confirmed = window.confirm(
      `Withdraw "${svc.name}"? Past bookings remain preserved with their copied snapshots.`,
    )
    if (!confirmed) return

    setActionBanner(null)
    setDeletingId(svc.id)
    try {
      const res = await apiFetch(`/api/counter/services/${svc.id}/`, {
        method: 'DELETE',
      })
      // DELETE answers 204 No Content with an empty body!
      if (res.status !== 204 && !res.ok) {
        setActionBanner({
          type: 'danger',
          text: extractErrorMessage(res.data, 'Could not withdraw service.'),
        })
        return
      }
      setActionBanner({
        type: 'success',
        text: `"${svc.name}" withdrawn (204 No Content). Historical bookings remain readable.`,
      })
      fetchMyServices()
    } catch (err) {
      setActionBanner({ type: 'danger', text: err.message })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Counter Services</h1>
          <p className="page-subtitle">
            Manage services assigned to {user?.counter_name || 'your counter'} ({services.length}{' '}
            services). Uses <code>image_url</code> from the counter endpoint.
          </p>
        </div>
        <Link to="/counter/services/new" className="btn btn-primary">
          <FiPlus size={16} />
          Add service
        </Link>
      </div>

      {actionBanner && (
        <div className={`banner banner-${actionBanner.type}`}>
          <p className="banner-text">{actionBanner.text}</p>
        </div>
      )}

      {loading ? (
        <div className="card">
          <LoadingView message="Loading your services…" />
        </div>
      ) : error ? (
        <RetryView
          title="Could not load services"
          message={error}
          onRetry={fetchMyServices}
        />
      ) : services.length === 0 ? (
        <div className="card center-state">
          <FiLayers size={34} color="#64748b" />
          <h3 className="center-state-title">No services assigned</h3>
          <p className="center-state-text">
            Add your first service so citizens can browse and book appointments at your counter.
          </p>
          <Link to="/counter/services/new" className="btn btn-primary">
            <FiPlus size={15} />
            Add service
          </Link>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Category</th>
                  <th>Mode</th>
                  <th>Fee</th>
                  <th>Duration / Seats</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {services.map(svc => (
                  <tr key={svc.id}>
                    <td>
                      <div className="counter-service-row">
                        <img
                          src={svc.image_url}
                          alt={svc.name}
                          className="counter-thumb"
                        />
                        <div>
                          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                            {svc.name}
                            {svc.is_priority && (
                              <span className="chip chip-priority" style={{ fontSize: '0.68rem' }}>
                                <FiZap size={10} /> Priority
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                            ID #{svc.id} · {svc.department}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{svc.category}</td>
                    <td>
                      <span
                        className={`chip ${svc.mode === 'Online' ? 'chip-mode-online' : ''}`}
                      >
                        {svc.mode}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700 }}>{formatCurrency(svc.fee)}</td>
                    <td style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      {svc.duration_minutes} min · {svc.capacity_per_slot} seats
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: 8 }}>
                        <Link
                          to={`/counter/services/${svc.id}/edit`}
                          className="btn btn-secondary btn-sm"
                        >
                          <FiEdit2 size={13} />
                          Edit
                        </Link>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          disabled={deletingId === svc.id}
                          onClick={() => handleWithdraw(svc)}
                        >
                          <FiTrash2 size={13} />
                          {deletingId === svc.id ? 'Removing…' : 'Withdraw'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
