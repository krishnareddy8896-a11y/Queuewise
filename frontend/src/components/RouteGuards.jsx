import { Navigate, useLocation } from 'react-router'
import { useUser } from '../context/UserContext'
import LoadingView from './LoadingView'
import RetryView from './RetryView'

export function ProtectedRoute({ children }) {
  const { isAuthenticated, isUserLoaded, profileError, loadProfile } = useUser()
  const location = useLocation()

  if (!isUserLoaded) {
    return <LoadingView message="Checking your session…" />
  }

  if (profileError && !isAuthenticated) {
    return (
      <RetryView
        title="Could not verify your session"
        message={profileError}
        onRetry={loadProfile}
      />
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  }

  return children
}

export function StaffRoute({ children }) {
  const { isAuthenticated, isStaff, isUserLoaded, profileError, loadProfile } = useUser()
  const location = useLocation()

  // Wait for /api/users/profile/ before deciding!
  // Without this check, reloading /counter bounces staff back home.
  if (!isUserLoaded) {
    return <LoadingView message="Loading counter workspace…" />
  }

  if (profileError && !isAuthenticated) {
    return (
      <RetryView
        title="Could not verify counter access"
        message={profileError}
        onRetry={loadProfile}
      />
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  }

  if (!isStaff) {
    return <Navigate to="/services" replace />
  }

  return children
}
