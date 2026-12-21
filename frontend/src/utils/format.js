/**
 * Convert decimal strings ("150.00") from the API into numbers once on entry.
 */
export function toNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

export function formatCurrency(value) {
  const num = toNumber(value, 0)
  if (num === 0) return 'Free'
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatMoneyExact(value) {
  const num = toNumber(value, 0)
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export const ALL_STATUS_ORDER = [
  'booked',
  'checked_in',
  'serving',
  'served',
  'cancelled',
  'no_show',
]

export const STATUS_META = {
  booked: {
    label: 'booked',
    title: 'Booked',
    className: 'status-booked',
    color: '#2563eb',
    bg: '#eff6ff',
  },
  checked_in: {
    label: 'checked_in',
    title: 'Checked In',
    className: 'status-checked_in',
    color: '#7c3aed',
    bg: '#f5f3ff',
  },
  serving: {
    label: 'serving',
    title: 'Serving Now',
    className: 'status-serving',
    color: '#d97706',
    bg: '#fffbeb',
  },
  served: {
    label: 'served',
    title: 'Served',
    className: 'status-served',
    color: '#059669',
    bg: '#ecfdf5',
  },
  cancelled: {
    label: 'cancelled',
    title: 'Cancelled',
    className: 'status-cancelled',
    color: '#64748b',
    bg: '#f1f5f9',
  },
  no_show: {
    label: 'no_show',
    title: 'No Show',
    className: 'status-no_show',
    color: '#dc2626',
    bg: '#fef2f2',
  },
}

export const NEXT_STATUS_LABELS = {
  checked_in: 'Check In',
  serving: 'Call Next (Serving)',
  served: 'Mark Served',
}

export const CATEGORIES = [
  'Certificates',
  'Licences',
  'Property & Tax',
  'Health Services',
  'Pension Services',
]

export const MODES = ['In Person', 'Online']
