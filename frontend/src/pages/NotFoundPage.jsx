import { Link } from 'react-router'
import { FiCompass } from 'react-icons/fi'

export default function NotFoundPage({
  title = 'Page not found',
  message = 'The page you are looking for does not exist or may have been moved.',
}) {
  return (
    <div className="card center-state" style={{ maxWidth: 520, margin: '48px auto' }}>
      <FiCompass size={42} color="#64748b" />
      <h1 className="page-title" style={{ fontSize: '1.6rem' }}>
        404 — {title}
      </h1>
      <p className="center-state-text">{message}</p>
      <Link to="/services" className="btn btn-primary">
        Browse all services
      </Link>
    </div>
  )
}
