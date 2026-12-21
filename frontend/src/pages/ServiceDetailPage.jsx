import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  FiArrowLeft,
  FiCalendar,
  FiClock,
  FiStar,
  FiUsers,
  FiZap,
} from 'react-icons/fi'
import { apiFetch, extractErrorMessage } from '../api'
import { useUser } from '../context/UserContext'
import { todayISO, formatReadableDate } from '../utils/date'
import { formatCurrency } from '../utils/format'
import LoadingView from '../components/LoadingView'
import RetryView from '../components/RetryView'
import NotFoundPage from './NotFoundPage'

export default function ServiceDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAuthenticated, isUserLoaded } = useUser()

  const [service, setService] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [serviceError, setServiceError] = useState(null)
  const [loadingService, setLoadingService] = useState(true)

  const [selectedDate, setSelectedDate] = useState(() => todayISO())
  const [slots, setSlots] = useState([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [slotsError, setSlotsError] = useState(null)

  const minDate = todayISO()

  const fetchService = useCallback(async () => {
    setLoadingService(true)
    setServiceError(null)
    setNotFound(false)
    try {
      const res = await apiFetch(`/api/services/${id}/`)
      if (res.status === 404) {
        // Priority desk opened by a visitor also returns 404 intentionally.
        setNotFound(true)
        setService(null)
        return
      }
      if (!res.ok) {
        setServiceError(extractErrorMessage(res.data, 'Could not load service details.'))
        return
      }
      setService(res.data)
    } catch (err) {
      setServiceError(err.message)
    } finally {
      setLoadingService(false)
    }
  }, [id])

  // Plain array of exactly 8 slots from the server (no 13:00!)
  const fetchAvailability = useCallback(async () => {
    setLoadingSlots(true)
    setSlotsError(null)
    try {
      const res = await apiFetch(
        `/api/services/${id}/availability/?date=${encodeURIComponent(selectedDate)}`,
      )
      if (!res.ok) {
        setSlotsError(extractErrorMessage(res.data, 'Could not load slot availability.'))
        setSlots([])
        return
      }
      setSlots(Array.isArray(res.data) ? res.data : [])
    } catch (err) {
      setSlotsError(err.message)
      setSlots([])
    } finally {
      setLoadingSlots(false)
    }
  }, [id, selectedDate])

  useEffect(() => {
    if (isUserLoaded) {
      fetchService()
    }
  }, [isUserLoaded, isAuthenticated, fetchService])

  useEffect(() => {
    if (service && selectedDate) {
      fetchAvailability()
    }
  }, [service, selectedDate, fetchAvailability])

  const handleSelectSlot = slotTime => {
    const query = `date=${encodeURIComponent(selectedDate)}&slot=${encodeURIComponent(slotTime)}`
    if (!isAuthenticated) {
      navigate('/login', {
        state: {
          from: `/services/${id}/book?${query}`,
          message: 'Please log in to book your time slot.',
        },
      })
      return
    }
    navigate(`/services/${id}/book?${query}`)
  }

  if (loadingService) {
    return (
      <div className="card">
        <LoadingView message="Loading service details…" />
      </div>
    )
  }

  if (notFound) {
    return (
      <NotFoundPage
        title="Service not found"
        message="This service does not exist or requires signing in before it can be viewed."
      />
    )
  }

  if (serviceError) {
    return (
      <RetryView
        title="Could not load service"
        message={serviceError}
        onRetry={fetchService}
      />
    )
  }

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <Link to="/services" className="btn btn-secondary btn-sm">
          <FiArrowLeft size={14} />
          Back to services
        </Link>
      </div>

      <div className="detail-grid">
        {/* Service Details */}
        <article className="card">
          <img
            src={service.imageUrl}
            alt={service.name}
            className="detail-hero-img"
          />
          <div className="card-body">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <span className="chip">{service.department}</span>
              <span className="chip">{service.category}</span>
              <span className={`chip ${service.mode === 'Online' ? 'chip-mode-online' : ''}`}>
                {service.mode}
              </span>
              {service.is_priority && (
                <span className="chip chip-priority">
                  <FiZap size={12} /> Priority Desk
                </span>
              )}
            </div>

            <h1 className="page-title" style={{ fontSize: '1.55rem' }}>
              {service.name}
            </h1>
            <p style={{ color: 'var(--text-muted)', marginTop: 10 }}>{service.description}</p>

            <div className="meta-grid">
              <div className="meta-tile">
                <div className="meta-tile-label">Service Fee</div>
                <div className="meta-tile-value">{formatCurrency(service.fee)}</div>
              </div>
              <div className="meta-tile">
                <div className="meta-tile-label">Duration</div>
                <div className="meta-tile-value" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <FiClock size={14} /> {service.duration_minutes} min
                </div>
              </div>
              <div className="meta-tile">
                <div className="meta-tile-label">Seats / Slot</div>
                <div className="meta-tile-value" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <FiUsers size={14} /> {service.capacity_per_slot}
                </div>
              </div>
              <div className="meta-tile">
                <div className="meta-tile-label">Rating</div>
                <div className="meta-tile-value" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <FiStar size={14} color="#d97706" /> {Number(service.rating).toFixed(1)}
                </div>
              </div>
              <div className="meta-tile">
                <div className="meta-tile-label">Counter</div>
                <div className="meta-tile-value">{service.counter_name || 'Main Desk'}</div>
              </div>
              <div className="meta-tile">
                <div className="meta-tile-label">Total Visits</div>
                <div className="meta-tile-value">{service.total_visits}</div>
              </div>
            </div>
          </div>
        </article>

        {/* Slot Availability Picker */}
        <section className="card card-body">
          <div style={{ marginBottom: 16 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.2rem', fontWeight: 800 }}>
              Choose a date &amp; time slot
            </h2>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              The centre runs 8 hourly slots per day and closes from 13:00–14:00 for lunch.
            </p>
          </div>

          <div className="form-field" style={{ marginBottom: 12 }}>
            <label className="form-label" htmlFor="slot-date-picker">
              <FiCalendar size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
              Appointment date
            </label>
            <input
              id="slot-date-picker"
              type="date"
              className="text-input"
              min={minDate}
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
            />
            <span style={{ fontSize: '0.8rem', color: 'var(--text-subtle)' }}>
              Selected: <strong>{formatReadableDate(selectedDate)}</strong>
            </span>
          </div>

          {loadingSlots ? (
            <LoadingView message="Checking live slot capacity…" />
          ) : slotsError ? (
            <RetryView
              title="Could not load slots"
              message={slotsError}
              onRetry={fetchAvailability}
            />
          ) : (
            <div className="slots-grid" role="list" aria-label="Time slots">
              {slots.map(slot => {
                const isFull = slot.is_full
                const isLow = !isFull && slot.available <= 2
                return (
                  <button
                    key={slot.slot_time}
                    type="button"
                    role="listitem"
                    disabled={isFull}
                    className={`slot-tile ${isFull ? 'slot-tile-full' : ''}`}
                    onClick={() => handleSelectSlot(slot.slot_time)}
                  >
                    <span className="slot-time">{slot.slot_time}</span>
                    <span
                      className={`slot-count ${
                        isFull
                          ? 'slot-count-full'
                          : isLow
                          ? 'slot-count-low'
                          : 'slot-count-open'
                      }`}
                    >
                      {isFull
                        ? `Full (${slot.booked}/${slot.capacity})`
                        : `${slot.available} of ${slot.capacity} left`}
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {!isAuthenticated && (
            <div className="banner banner-info" style={{ marginTop: 18, marginBottom: 0 }}>
              <p className="banner-text">
                Clicking an open slot will ask you to log in before confirming your token.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
