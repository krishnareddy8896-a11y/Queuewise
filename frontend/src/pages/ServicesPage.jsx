import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  FiClock,
  FiFilter,
  FiLock,
  FiSearch,
  FiStar,
  FiUsers,
  FiZap,
} from 'react-icons/fi'
import { apiFetch, clearTokens, extractErrorMessage } from '../api'
import { useUser } from '../context/UserContext'
import { CATEGORIES, MODES, formatCurrency } from '../utils/format'
import LoadingView from '../components/LoadingView'
import RetryView from '../components/RetryView'

const RATING_OPTIONS = [
  { label: 'All ratings', value: '' },
  { label: '4.5 & above', value: '4.5' },
  { label: '4.0 & above', value: '4' },
  { label: '3.5 & above', value: '3.5' },
]

const SORT_OPTIONS = [
  { label: 'Default order', value: '' },
  { label: 'Fee: Low to High', value: 'fee' },
  { label: 'Fee: High to Low', value: '-fee' },
  { label: 'Rating: Highest first', value: '-rating' },
  { label: 'Duration: Shortest first', value: 'duration_minutes' },
  { label: 'Name: A to Z', value: 'name' },
]

export default function ServicesPage() {
  const { isAuthenticated, isUserLoaded, loadProfile } = useUser()
  const [searchParams, setSearchParams] = useSearchParams()
  const latestReqId = useRef(0)

  const category = searchParams.get('category') || ''
  const department = searchParams.get('department') || ''
  const mode = searchParams.get('mode') || ''
  const rating = searchParams.get('rating') || ''
  const ordering = searchParams.get('ordering') || ''
  const search = searchParams.get('search') || ''
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1)

  const [searchInput, setSearchInput] = useState(search)
  const [departments, setDepartments] = useState([])
  const [deptError, setDeptError] = useState(null)

  const [priorityServices, setPriorityServices] = useState([])
  const [priorityAuthBlocked, setPriorityAuthBlocked] = useState(false)
  const [priorityError, setPriorityError] = useState(null)

  const [servicesData, setServicesData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Keep search input synced if user navigates back/forward
  useEffect(() => {
    setSearchInput(search)
  }, [search])

  const updateParams = (updates, resetPage = true) => {
    const next = new URLSearchParams(searchParams)
    Object.entries(updates).forEach(([k, v]) => {
      if (v === '' || v === null || v === undefined) {
        next.delete(k)
      } else {
        next.set(k, String(v))
      }
    })
    if (resetPage) {
      next.delete('page')
    }
    setSearchParams(next)
  }

  const clearFilters = () => {
    setSearchInput('')
    setSearchParams(new URLSearchParams())
  }

  // Fetch plain-array departments list (NOT wrapped in .results!)
  const fetchDepartments = useCallback(async () => {
    try {
      const res = await apiFetch('/api/departments/')
      if (res.ok && Array.isArray(res.data)) {
        setDepartments(res.data)
        setDeptError(null)
      } else {
        setDeptError(extractErrorMessage(res.data, 'Could not load departments.'))
      }
    } catch (err) {
      setDeptError(err.message)
    }
  }, [])

  // Fetch priority strip (always ask for page_size=6 so the 6th desk never disappears!)
  const fetchPriority = useCallback(async () => {
    try {
      const res = await apiFetch('/api/services/?is_priority=true&page_size=6')
      if (res.status === 401) {
        setPriorityAuthBlocked(true)
        setPriorityServices([])
        setPriorityError(null)
        return
      }
      if (res.ok) {
        setPriorityAuthBlocked(false)
        setPriorityServices(res.data?.results || [])
        setPriorityError(null)
      } else {
        setPriorityError(extractErrorMessage(res.data, 'Could not load priority desks.'))
      }
    } catch (err) {
      setPriorityError(err.message)
    }
  }, [])

  // Fetch wrapped paginated service list
  const fetchServices = useCallback(async (didRetryAuth = false) => {
    const reqId = ++latestReqId.current
    setLoading(true)
    setError(null)
    const params = new URLSearchParams()
    params.set('page', String(page))
    if (category) params.set('category', category)
    if (department) params.set('department', department)
    if (mode) params.set('mode', mode)
    if (rating) params.set('rating', rating)
    if (ordering) params.set('ordering', ordering)
    if (search) params.set('search', search)

    try {
      const res = await apiFetch(`/api/services/?${params.toString()}`)
      if (reqId !== latestReqId.current) return

      // If a stale page number (e.g. page=11 after logging out to 48 services)
      // returns 404 Invalid page, reset cleanly to page 1 instead of failing.
      if (res.status === 404 && page > 1) {
        const next = new URLSearchParams(searchParams)
        next.delete('page')
        setSearchParams(next, { replace: true })
        return
      }

      // If a stale/broken token causes 401 on the public list, clear it and retry once.
      if (res.status === 401 && !didRetryAuth) {
        clearTokens()
        await loadProfile()
        return fetchServices(true)
      }

      if (!res.ok) {
        setError(extractErrorMessage(res.data, 'Could not load services.'))
        setServicesData(null)
      } else {
        setServicesData(res.data)
      }
    } catch (err) {
      if (reqId !== latestReqId.current) return
      setError(err.message)
      setServicesData(null)
    } finally {
      if (reqId === latestReqId.current) {
        setLoading(false)
      }
    }
  }, [page, category, department, mode, rating, ordering, search, searchParams, setSearchParams, loadProfile])

  useEffect(() => {
    fetchDepartments()
  }, [fetchDepartments])

  useEffect(() => {
    if (isUserLoaded) {
      fetchPriority()
    }
  }, [isUserLoaded, isAuthenticated, fetchPriority])

  useEffect(() => {
    if (isUserLoaded) {
      fetchServices()
    }
  }, [isUserLoaded, isAuthenticated, fetchServices])

  const handleSearchSubmit = e => {
    e.preventDefault()
    updateParams({ search: searchInput.trim() })
  }

  const handleRetryAll = () => {
    fetchDepartments()
    fetchPriority()
    fetchServices()
  }

  const hasActiveFilters = Boolean(category || department || mode || rating || search || ordering)
  const results = servicesData?.results || []
  const totalCount = servicesData?.count ?? 0
  const totalPages = servicesData?.total_pages ?? 1

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">City Services</h1>
          <p className="page-subtitle">
            Browse desks, check live hourly slot capacity, and reserve your queue token.
          </p>
        </div>
        {!loading && servicesData && (
          <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Showing <strong>{totalCount}</strong>{' '}
            {isAuthenticated ? 'available services (incl. priority desks)' : 'public services'}
          </div>
        )}
      </div>

      {/* Priority Desks Strip */}
      <section className="priority-section" aria-label="Priority desks">
        <h2 className="section-heading">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <FiZap color="#b45309" />
            Priority Desks
          </span>
          {priorityServices.length > 0 && (
            <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-subtle)' }}>
              {priorityServices.length} fast-track desks available
            </span>
          )}
        </h2>

        {priorityAuthBlocked ? (
          <div className="banner banner-warning" style={{ marginBottom: 0 }}>
            <div className="banner-content">
              <FiLock size={18} style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <p className="banner-title">Sign in to view all 6 priority desks</p>
                <p className="banner-text">
                  Fast-track priority counters are available only to logged-in citizens and staff.
                </p>
              </div>
            </div>
            <Link to="/login" className="btn btn-primary btn-sm">
              Log in
            </Link>
          </div>
        ) : priorityError ? (
          <div className="banner banner-danger" style={{ marginBottom: 0 }}>
            <p className="banner-text">{priorityError}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={fetchPriority}>
              Retry
            </button>
          </div>
        ) : priorityServices.length > 0 ? (
          <div className="priority-grid">
            {priorityServices.map(svc => (
              <Link key={svc.id} to={`/services/${svc.id}`} className="priority-card">
                <span className="priority-badge">
                  <FiZap size={11} /> Priority
                </span>
                <h3 className="priority-card-title">{svc.name}</h3>
                <div className="priority-card-meta">
                  <span>{svc.department}</span>
                  <strong>{formatCurrency(svc.fee)}</strong>
                </div>
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      {/* Main Catalog: Filters + Grid */}
      <div className="catalog-layout">
        <aside className="card filter-panel" aria-label="Filters">
          <div className="filter-panel-header">
            <h2 className="filter-panel-title">
              <FiFilter size={15} />
              Filters
            </h2>
            {hasActiveFilters && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '3px 9px', fontSize: '0.75rem' }}
                onClick={clearFilters}
              >
                Clear
              </button>
            )}
          </div>

          <div className="filter-group">
            <span className="filter-label">Category</span>
            <div className="filter-option-list">
              <button
                type="button"
                className={`filter-option ${category === '' ? 'active' : ''}`}
                onClick={() => updateParams({ category: '' })}
              >
                All Categories
              </button>
              {CATEGORIES.map(cat => (
                <button
                  key={cat}
                  type="button"
                  className={`filter-option ${category === cat ? 'active' : ''}`}
                  onClick={() => updateParams({ category: cat })}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-group">
            <span className="filter-label">Department</span>
            {deptError ? (
              <p className="field-error">{deptError}</p>
            ) : (
              <div className="filter-option-list">
                <button
                  type="button"
                  className={`filter-option ${department === '' ? 'active' : ''}`}
                  onClick={() => updateParams({ department: '' })}
                >
                  All Departments
                </button>
                {departments.map(dept => (
                  <button
                    key={dept}
                    type="button"
                    className={`filter-option ${department === dept ? 'active' : ''}`}
                    onClick={() => updateParams({ department: dept })}
                  >
                    {dept}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="filter-group">
            <span className="filter-label">Service Mode</span>
            <div className="filter-option-list">
              <button
                type="button"
                className={`filter-option ${mode === '' ? 'active' : ''}`}
                onClick={() => updateParams({ mode: '' })}
              >
                Any Mode
              </button>
              {MODES.map(m => (
                <button
                  key={m}
                  type="button"
                  className={`filter-option ${mode === m ? 'active' : ''}`}
                  onClick={() => updateParams({ mode: m })}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-group">
            <span className="filter-label">Minimum Rating</span>
            <div className="filter-option-list">
              {RATING_OPTIONS.map(opt => (
                <button
                  key={opt.label}
                  type="button"
                  className={`filter-option ${rating === opt.value ? 'active' : ''}`}
                  onClick={() => updateParams({ rating: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <section>
          <div className="catalog-toolbar">
            <form className="search-wrap" onSubmit={handleSearchSubmit}>
              <FiSearch className="search-icon" size={16} />
              <input
                type="search"
                className="search-input"
                placeholder="Search service name or department (e.g. revenue, licence)…"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                aria-label="Search services"
              />
            </form>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => updateParams({ search: searchInput.trim() })}
            >
              Search
            </button>
            <select
              className="select-input sort-select"
              value={ordering}
              onChange={e => updateParams({ ordering: e.target.value })}
              aria-label="Sort services"
            >
              {SORT_OPTIONS.map(opt => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 8,
                marginBottom: 14,
              }}
              aria-label="Active filters"
            >
              {category && (
                <button
                  type="button"
                  className="chip"
                  style={{ cursor: 'pointer', background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid #bfdbfe' }}
                  onClick={() => updateParams({ category: '' })}
                >
                  Category: {category} ×
                </button>
              )}
              {department && (
                <button
                  type="button"
                  className="chip"
                  style={{ cursor: 'pointer', background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid #bfdbfe' }}
                  onClick={() => updateParams({ department: '' })}
                >
                  Department: {department} ×
                </button>
              )}
              {mode && (
                <button
                  type="button"
                  className="chip"
                  style={{ cursor: 'pointer', background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid #bfdbfe' }}
                  onClick={() => updateParams({ mode: '' })}
                >
                  Mode: {mode} ×
                </button>
              )}
              {rating && (
                <button
                  type="button"
                  className="chip"
                  style={{ cursor: 'pointer', background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid #bfdbfe' }}
                  onClick={() => updateParams({ rating: '' })}
                >
                  Rating: {rating}+ ×
                </button>
              )}
              {search && (
                <button
                  type="button"
                  className="chip"
                  style={{ cursor: 'pointer', background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid #bfdbfe' }}
                  onClick={() => {
                    setSearchInput('')
                    updateParams({ search: '' })
                  }}
                >
                  Search: “{search}” ×
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '3px 10px', fontSize: '0.75rem' }}
                onClick={clearFilters}
              >
                Clear all
              </button>
            </div>
          )}

          {loading ? (
            <div className="card">
              <LoadingView message="Loading services from the counter…" />
            </div>
          ) : error ? (
            <RetryView
              title="Could not load services"
              message={error}
              onRetry={handleRetryAll}
            />
          ) : results.length === 0 ? (
            <div className="card center-state">
              <FiSearch size={30} color="#64748b" />
              <h3 className="center-state-title">No services found</h3>
              <p className="center-state-text">
                {category === 'Pension Services'
                  ? 'The server answered 200 OK — there are currently zero services listed under Pension Services (intentional).'
                  : (() => {
                      const active = [
                        category && `Category "${category}"`,
                        department && `Department "${department}"`,
                        mode && `Mode "${mode}"`,
                        rating && `Rating ${rating}+`,
                        search && `Search "${search}"`,
                      ].filter(Boolean)
                      return active.length > 0
                        ? `No services match the combined filters: ${active.join(' + ')}. Try removing one filter above.`
                        : 'Try clearing some filters or searching with a different keyword.'
                    })()}
              </p>
              {hasActiveFilters && (
                <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="results-summary">
                <span>
                  Page <strong>{page}</strong> of <strong>{totalPages}</strong> —{' '}
                  <strong>{totalCount}</strong> matching services
                </span>
              </div>

              <div className="services-grid">
                {results.map(svc => (
                  <Link key={svc.id} to={`/services/${svc.id}`} className="card service-card">
                    <div className="service-card-image-wrap">
                      <img
                        src={svc.imageUrl}
                        alt={svc.name}
                        className="service-card-image"
                        loading="lazy"
                      />
                      <div className="service-card-badges">
                        <span
                          className={`chip ${
                            svc.mode === 'Online' ? 'chip-mode-online' : ''
                          }`}
                        >
                          {svc.mode}
                        </span>
                        {svc.is_priority && (
                          <span className="chip chip-priority">
                            <FiZap size={11} /> Priority
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="service-card-body">
                      <span className="service-dept">{svc.department}</span>
                      <h3 className="service-title">{svc.name}</h3>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: '0.82rem',
                          color: 'var(--text-subtle)',
                        }}
                      >
                        <span>{svc.category}</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <FiStar size={13} color="#d97706" />
                          <strong>{Number(svc.rating).toFixed(1)}</strong>
                        </span>
                      </div>

                      <div className="service-stats">
                        <span className="service-fee">{formatCurrency(svc.fee)}</span>
                        <span className="service-stat-item" style={{ justifyContent: 'flex-end' }}>
                          <FiClock size={13} /> {svc.duration_minutes} min
                        </span>
                        <span className="service-stat-item">
                          <FiUsers size={13} /> {svc.capacity_per_slot} seats/slot
                        </span>
                        <span
                          className="service-stat-item"
                          style={{ justifyContent: 'flex-end', color: 'var(--primary)', fontWeight: 600 }}
                        >
                          View slots →
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>

              <div className="pagination">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!servicesData?.previous || page <= 1}
                  onClick={() => updateParams({ page: page - 1 }, false)}
                >
                  ← Previous
                </button>
                <span className="pagination-info">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!servicesData?.next || page >= totalPages}
                  onClick={() => updateParams({ page: page + 1 }, false)}
                >
                  Next →
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
