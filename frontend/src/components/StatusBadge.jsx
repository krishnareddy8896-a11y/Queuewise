import { STATUS_META } from '../utils/format'

export default function StatusBadge({ status }) {
  const meta = STATUS_META[status] || {
    label: status || 'unknown',
    className: 'status-cancelled',
  }
  return (
    <span className={`status-badge ${meta.className}`}>
      <span className="status-dot" />
      {meta.label}
    </span>
  )
}
