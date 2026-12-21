import { NavLink, Link, useNavigate } from 'react-router'
import {
  FiBarChart2,
  FiCalendar,
  FiGrid,
  FiLayers,
  FiList,
  FiLogOut,
  FiUser,
} from 'react-icons/fi'
import { useUser } from '../context/UserContext'

export default function Navbar() {
  const { user, isAuthenticated, isStaff, logout } = useUser()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/services" className="brand">
          <span className="brand-mark">Q</span>
          <span>
            QueueWise
            <span className="brand-sub">City Services Centre</span>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary navigation">
          <NavLink to="/services" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <FiGrid size={15} />
            Services
          </NavLink>

          {isAuthenticated && (
            <NavLink to="/bookings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <FiCalendar size={15} />
              My Bookings
            </NavLink>
          )}

          {isStaff && (
            <>
              <NavLink to="/counter" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <FiBarChart2 size={15} />
                Dashboard
              </NavLink>
              <NavLink to="/counter/queue" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <FiList size={15} />
                Live Queue
              </NavLink>
              <NavLink to="/counter/services" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <FiLayers size={15} />
                My Services
              </NavLink>
            </>
          )}
        </nav>

        <div className="nav-actions">
          {isAuthenticated ? (
            <>
              <Link
                to="/profile"
                className={`user-pill ${isStaff ? 'user-pill-staff' : ''}`}
                title="View account profile"
              >
                <span className="user-avatar">
                  {user.username.slice(0, 1).toUpperCase()}
                </span>
                <span>{user.username}</span>
                {isStaff && <span className="role-chip">{user.counter_name || 'Staff'}</span>}
              </Link>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleLogout}
              >
                <FiLogOut size={14} />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-secondary btn-sm">
                <FiUser size={14} />
                Log in
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
