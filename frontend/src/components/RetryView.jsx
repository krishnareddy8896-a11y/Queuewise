import { FiAlertTriangle, FiRefreshCw } from 'react-icons/fi'

export default function RetryView({
  title = 'Could not load data',
  message = 'Please check that the QueueWise backend server is running and try again.',
  onRetry,
}) {
  return (
    <div className="card center-state">
      <FiAlertTriangle size={34} color="#dc2626" />
      <h3 className="center-state-title">{title}</h3>
      <p className="center-state-text">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          <FiRefreshCw size={15} />
          Retry
        </button>
      )}
    </div>
  )
}
