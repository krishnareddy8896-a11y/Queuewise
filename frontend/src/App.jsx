import { Navigate, Route, Routes } from 'react-router'
import Navbar from './components/Navbar'
import { ProtectedRoute, StaffRoute } from './components/RouteGuards'

import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ServicesPage from './pages/ServicesPage'
import ServiceDetailPage from './pages/ServiceDetailPage'
import BookingFormPage from './pages/BookingFormPage'
import BookingsPage from './pages/BookingsPage'
import BookingDetailPage from './pages/BookingDetailPage'
import ProfilePage from './pages/ProfilePage'
import CounterDashboardPage from './pages/CounterDashboardPage'
import CounterQueuePage from './pages/CounterQueuePage'
import CounterServicesPage from './pages/CounterServicesPage'
import CounterServiceFormPage from './pages/CounterServiceFormPage'
import NotFoundPage from './pages/NotFoundPage'

export default function App() {
  return (
    <div className="app-shell">
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Navigate to="/services" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Public service browsing */}
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/services/:id" element={<ServiceDetailPage />} />

          {/* Logged-in citizen routes */}
          <Route
            path="/services/:id/book"
            element={
              <ProtectedRoute>
                <BookingFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute>
                <BookingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookings/:id"
            element={
              <ProtectedRoute>
                <BookingDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          {/* Staff counter routes (wait for isUserLoaded before redirecting) */}
          <Route
            path="/counter"
            element={
              <StaffRoute>
                <CounterDashboardPage />
              </StaffRoute>
            }
          />
          <Route
            path="/counter/queue"
            element={
              <StaffRoute>
                <CounterQueuePage />
              </StaffRoute>
            }
          />
          <Route
            path="/counter/services"
            element={
              <StaffRoute>
                <CounterServicesPage />
              </StaffRoute>
            }
          />
          <Route
            path="/counter/services/new"
            element={
              <StaffRoute>
                <CounterServiceFormPage />
              </StaffRoute>
            }
          />
          <Route
            path="/counter/services/:id/edit"
            element={
              <StaffRoute>
                <CounterServiceFormPage />
              </StaffRoute>
            }
          />

          <Route path="/not-found" element={<NotFoundPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <footer className="footer">
        QueueWise City Services Centre — The server decides who is next, not the board.
      </footer>
    </div>
  )
}
