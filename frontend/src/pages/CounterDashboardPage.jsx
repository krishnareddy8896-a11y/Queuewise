import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FiCalendar, FiLayers, FiList, FiRefreshCw } from 'react-icons/fi'
import { apiFetch, extractErrorMessage } from '../api'
import { useUser } from '../context/UserContext'
import { todayISO } from '../utils/date'
import { ALL_STATUS_ORDER, formatMoneyExact, toNumber } from '../utils/format'
import LoadingView from '../components/LoadingView'
import RetryView from '../components/RetryView'
import StatusBadge from '../components/StatusBadge'

export default function CounterDashboardPage() {
  const { user } = useUser()
  const [selectedDate, setSelectedDate] = useState(() => todayISO())
  const [dash, setDash] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiFetch(
        `/api/counter/dashboard/?date=${encodeURIComponent(selectedDate)}`,
      )
      if (!res.ok) {
        setError(extractErrorMessage(res.data, 'Could not load dashboard stats.'))
        return
      }
      setDash(res.data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [selectedDate])

  useEffect(() => {
    fetchDashboard()
  }, [fetchDashboard])

  const trend = Array.isArray(dash?.daily_trend) ? dash.daily_trend : []
  const maxBarValue = Math.max(
    1,
    ...trend.flatMap(item => [Number(item.booked) || 0, Number(item.served) || 0]),
  )

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Counter Dashboard</h1>
          <p className="page-subtitle">
            {user?.counter_name || 'Your Counter'} · {user?.department || 'Staff View'} — All
            figures computed by the server.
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
          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchDashboard}>
            <FiRefreshCw size={14} />
            Refresh
          </button>
          <Link to="/counter/queue" className="btn btn-accent btn-sm">
            <FiList size={14} />
            Live Queue
          </Link>
          <Link to="/counter/services" className="btn btn-primary btn-sm">
            <FiLayers size={14} />
            My Services
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="card">
          <LoadingView message="Loading counter metrics…" />
        </div>
      ) : error ? (
        <RetryView
          title="Could not load dashboard"
          message={error}
          onRetry={fetchDashboard}
        />
      ) : dash ? (
        <>
          {/* Seven number tiles */}
          <div className="kpi-grid" aria-label="Key metrics">
            <div className="card kpi-tile">
              <span className="kpi-label">My Services</span>
              <span className="kpi-value">{dash.total_services}</span>
            </div>
            <div className="card kpi-tile kpi-tile-primary">
              <span className="kpi-label">Bookings Today</span>
              <span className="kpi-value">{dash.total_bookings_today}</span>
            </div>
            <div className="card kpi-tile">
              <span className="kpi-label">Waiting</span>
              <span className="kpi-value">{dash.waiting_count}</span>
            </div>
            <div className="card kpi-tile">
              <span className="kpi-label">Serving Now</span>
              <span className="kpi-value">{dash.serving_count}</span>
            </div>
            <div className="card kpi-tile kpi-tile-accent">
              <span className="kpi-label">Served Today</span>
              <span className="kpi-value">{dash.served_today}</span>
            </div>
            <div className="card kpi-tile">
              <span className="kpi-label">Avg Wait (min)</span>
              <span className="kpi-value">{toNumber(dash.avg_wait_minutes).toFixed(1)}</span>
            </div>
            <div className="card kpi-tile kpi-tile-accent">
              <span className="kpi-label">Revenue Today</span>
              <span className="kpi-value" style={{ fontSize: '1.45rem' }}>
                {formatMoneyExact(dash.revenue_today)}
              </span>
            </div>
          </div>

          {/* 7-bar chart + Status breakdown (all 6 rows) */}
          <div className="dashboard-grid-2">
            <section className="card card-body">
              <h2 className="section-heading" style={{ marginBottom: 4 }}>
                Last 7 Days: Booked vs Served
              </h2>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-subtle)' }}>
                Always displays all 7 days, including days with zero activity.
              </p>

              <div className="bar-chart" role="img" aria-label="7-day booked versus served bar chart">
                {trend.map(day => {
                  const bookedH = Math.round(((Number(day.booked) || 0) / maxBarValue) * 150)
                  const servedH = Math.round(((Number(day.served) || 0) / maxBarValue) * 150)
                  return (
                    <div key={day.date} className="bar-group">
                      <div className="bar-counts">
                        {day.booked}/{day.served}
                      </div>
                      <div className="bar-pair">
                        <div
                          className="bar bar-booked"
                          style={{ height: `${Math.max(bookedH, 3)}px` }}
                          title={`${day.date} Booked: ${day.booked}`}
                        />
                        <div
                          className="bar bar-served"
                          style={{ height: `${Math.max(servedH, 3)}px` }}
                          title={`${day.date} Served: ${day.served}`}
                        />
                      </div>
                      <span className="bar-label">{day.label}</span>
                    </div>
                  )
                })}
              </div>

              <div className="chart-legend">
                <span>
                  <span className="legend-dot" style={{ background: '#3b82f6' }} />
                  Booked
                </span>
                <span>
                  <span className="legend-dot" style={{ background: '#10b981' }} />
                  Served
                </span>
              </div>
            </section>

            <section className="card card-body">
              <h2 className="section-heading" style={{ marginBottom: 12 }}>
                Status Breakdown
              </h2>
              <div className="breakdown-list">
                {ALL_STATUS_ORDER.map(statusKey => (
                  <div key={statusKey} className="breakdown-row">
                    <StatusBadge status={statusKey} />
                    <span className="breakdown-count">
                      {dash.status_breakdown?.[statusKey] ?? 0}
                    </span>
                  </div>
                ))}
              </div>
              <p style={{ margin: '12px 0 0', fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                Revenue counts <code>served</code> bookings only.
              </p>
            </section>
          </div>

          {/* Busiest Slots & Busiest Services */}
          <div className="dashboard-grid-2">
            <section className="card card-body">
              <h2 className="section-heading" style={{ marginBottom: 12 }}>
                Busiest Slots
              </h2>
              {dash.busiest_slots?.length > 0 ? (
                <div className="breakdown-list">
                  {dash.busiest_slots.map(item => (
                    <div key={item.slot_time} className="breakdown-row">
                      <span style={{ fontWeight: 700 }}>{item.slot_time}</span>
                      <span className="breakdown-count">{item.count} bookings</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: 'var(--text-subtle)', margin: 0, fontSize: '0.9rem' }}>
                  No active bookings recorded for this date.
                </p>
              )}
            </section>

            <section className="card card-body">
              <h2 className="section-heading" style={{ marginBottom: 12 }}>
                Busiest Services
              </h2>
              {dash.busiest_services?.length > 0 ? (
                <div className="breakdown-list">
                  {dash.busiest_services.map((item, idx) => (
                    <div key={item.service_id ?? item.service_name ?? idx} className="breakdown-row">
                      <span style={{ fontWeight: 600 }}>{item.service_name}</span>
                      <span className="breakdown-count">{item.count}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: 'var(--text-subtle)', margin: 0, fontSize: '0.9rem' }}>
                  No active services recorded for this date.
                </p>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  )
}
