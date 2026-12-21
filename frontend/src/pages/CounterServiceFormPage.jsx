import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { FiArrowLeft, FiSave } from 'react-icons/fi'
import { apiFetch, extractErrorMessage } from '../api'
import { useUser } from '../context/UserContext'
import { CATEGORIES, MODES } from '../utils/format'
import LoadingView from '../components/LoadingView'
import RetryView from '../components/RetryView'

const DEFAULT_DEPARTMENTS = ['Health', 'Municipal', 'Revenue', 'Social Welfare', 'Transport']

export default function CounterServiceFormPage() {
  const { id } = useParams()
  const isEditing = Boolean(id)
  const navigate = useNavigate()
  const { user } = useUser()

  const [departments, setDepartments] = useState(DEFAULT_DEPARTMENTS)
  const [form, setForm] = useState({
    name: '',
    description: '',
    department: user?.department || 'Revenue',
    category: 'Certificates',
    fee: '100.00',
    duration_minutes: 15,
    capacity_per_slot: 8,
    rating: 4.2,
    mode: 'In Person',
    image_url: '',
    is_priority: false,
  })
  const [loading, setLoading] = useState(isEditing)
  const [loadError, setLoadError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [generalError, setGeneralError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    apiFetch('/api/departments/')
      .then(res => {
        if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
          setDepartments(res.data)
        }
      })
      .catch(() => {})
  }, [])

  const fetchService = useCallback(async () => {
    if (!isEditing) return
    setLoading(true)
    setLoadError(null)
    try {
      const res = await apiFetch(`/api/counter/services/${id}/`)
      if (!res.ok) {
        setLoadError(extractErrorMessage(res.data, 'Could not load service for editing.'))
        return
      }
      const s = res.data
      setForm({
        name: s.name || '',
        description: s.description || '',
        department: s.department || 'Revenue',
        category: s.category || 'Certificates',
        fee: s.fee ?? '0.00',
        duration_minutes: s.duration_minutes ?? 15,
        capacity_per_slot: s.capacity_per_slot ?? 8,
        rating: s.rating ?? 4.0,
        mode: s.mode || 'In Person',
        image_url: s.image_url || '',
        is_priority: Boolean(s.is_priority),
      })
    } catch (err) {
      setLoadError(err.message)
    } finally {
      setLoading(false)
    }
  }, [id, isEditing])

  useEffect(() => {
    fetchService()
  }, [fetchService])

  const handleChange = e => {
    const { name, value, type, checked } = e.target
    setForm(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
    setFieldErrors(prev => ({ ...prev, [name]: '' }))
  }

  const handleSubmit = async e => {
    e.preventDefault()
    setFieldErrors({})
    setGeneralError('')
    setSaving(true)

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      department: form.department,
      category: form.category,
      fee: String(form.fee),
      duration_minutes: Number(form.duration_minutes),
      capacity_per_slot: Number(form.capacity_per_slot),
      rating: Number(form.rating),
      mode: form.mode,
      image_url: form.image_url.trim(),
      is_priority: Boolean(form.is_priority),
    }

    try {
      const res = await apiFetch(
        isEditing ? `/api/counter/services/${id}/` : '/api/counter/services/',
        {
          method: isEditing ? 'PATCH' : 'POST',
          body: payload,
        },
      )

      if (!res.ok) {
        if (res.data && typeof res.data === 'object' && !res.data.detail) {
          const mapped = {}
          for (const [k, v] of Object.entries(res.data)) {
            mapped[k] = Array.isArray(v) ? v[0] : String(v)
          }
          setFieldErrors(mapped)
        } else {
          setGeneralError(extractErrorMessage(res.data, 'Could not save service.'))
        }
        return
      }

      navigate('/counter/services', { replace: true })
    } catch (err) {
      setGeneralError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="card">
        <LoadingView message="Loading service…" />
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

  return (
    <div style={{ maxWidth: 700, margin: '0 auto' }}>
      <div style={{ marginBottom: 18 }}>
        <Link to="/counter/services" className="btn btn-secondary btn-sm">
          <FiArrowLeft size={14} />
          Back to my services
        </Link>
      </div>

      <div className="card card-body">
        <div style={{ marginBottom: 20 }}>
          <h1 className="page-title" style={{ fontSize: '1.5rem' }}>
            {isEditing ? `Edit service #${id}` : 'Add a new service'}
          </h1>
          <p className="page-subtitle">
            This form handles both adding and editing, branching on <code>useParams().id</code>.
          </p>
        </div>

        {generalError && (
          <div className="banner banner-danger">
            <p className="banner-text">{generalError}</p>
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-field">
            <label className="form-label" htmlFor="svc-name">
              Service name
            </label>
            <input
              id="svc-name"
              name="name"
              type="text"
              className="text-input"
              value={form.name}
              onChange={handleChange}
              placeholder="e.g. Certified Land Extract — Urgent"
              required
            />
            {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="svc-desc">
              Description
            </label>
            <textarea
              id="svc-desc"
              name="description"
              rows={3}
              className="textarea-input"
              value={form.description}
              onChange={handleChange}
              placeholder="Describe required documents and processing steps…"
            />
            {fieldErrors.description && (
              <span className="field-error">{fieldErrors.description}</span>
            )}
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="svc-dept">
                Department
              </label>
              <select
                id="svc-dept"
                name="department"
                className="select-input"
                value={form.department}
                onChange={handleChange}
              >
                {departments.map(d => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              {fieldErrors.department && (
                <span className="field-error">{fieldErrors.department}</span>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="svc-cat">
                Category
              </label>
              <select
                id="svc-cat"
                name="category"
                className="select-input"
                value={form.category}
                onChange={handleChange}
              >
                {CATEGORIES.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <span className="field-error">{fieldErrors.category}</span>
              )}
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="svc-fee">
                Fee (INR)
              </label>
              <input
                id="svc-fee"
                name="fee"
                type="number"
                step="0.01"
                min="0"
                className="text-input"
                value={form.fee}
                onChange={handleChange}
                required
              />
              {fieldErrors.fee && <span className="field-error">{fieldErrors.fee}</span>}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="svc-mode">
                Mode
              </label>
              <select
                id="svc-mode"
                name="mode"
                className="select-input"
                value={form.mode}
                onChange={handleChange}
              >
                {MODES.map(m => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              {fieldErrors.mode && <span className="field-error">{fieldErrors.mode}</span>}
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="svc-dur">
                Duration (minutes)
              </label>
              <input
                id="svc-dur"
                name="duration_minutes"
                type="number"
                min="5"
                max="240"
                className="text-input"
                value={form.duration_minutes}
                onChange={handleChange}
                required
              />
              {fieldErrors.duration_minutes && (
                <span className="field-error">{fieldErrors.duration_minutes}</span>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="svc-cap">
                Capacity per slot
              </label>
              <input
                id="svc-cap"
                name="capacity_per_slot"
                type="number"
                min="1"
                max="100"
                className="text-input"
                value={form.capacity_per_slot}
                onChange={handleChange}
                required
              />
              {fieldErrors.capacity_per_slot && (
                <span className="field-error">{fieldErrors.capacity_per_slot}</span>
              )}
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="svc-rating">
                Rating (1.0 – 5.0)
              </label>
              <input
                id="svc-rating"
                name="rating"
                type="number"
                step="0.1"
                min="1"
                max="5"
                className="text-input"
                value={form.rating}
                onChange={handleChange}
              />
              {fieldErrors.rating && <span className="field-error">{fieldErrors.rating}</span>}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="svc-img">
                Image URL (optional)
              </label>
              <input
                id="svc-img"
                name="image_url"
                type="url"
                className="text-input"
                value={form.image_url}
                onChange={handleChange}
                placeholder="https://picsum.photos/seed/..."
              />
              {fieldErrors.image_url && (
                <span className="field-error">{fieldErrors.image_url}</span>
              )}
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 9, fontSize: '0.92rem' }}>
            <input
              type="checkbox"
              name="is_priority"
              checked={form.is_priority}
              onChange={handleChange}
            />
            Priority desk (hidden from anonymous visitors)
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 8 }}>
            <Link to="/counter/services" className="btn btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
              <FiSave size={16} />
              {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create service'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
