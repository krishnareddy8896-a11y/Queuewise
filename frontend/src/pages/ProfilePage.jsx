import { Link } from 'react-router'
import { FiBarChart2, FiCalendar, FiShield, FiUser } from 'react-icons/fi'
import { useUser } from '../context/UserContext'

export default function ProfilePage() {
  const { user, isStaff } = useUser()

  return (
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Account</h1>
          <p className="page-subtitle">
            Role and counter details loaded live from the server.
          </p>
        </div>
      </div>

      <div className="card card-body">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 22 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: isStaff ? 'var(--accent)' : 'var(--primary)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.45rem',
              fontWeight: 800,
            }}
          >
            {user.username.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>{user.username}</h2>
            <span
              className="chip"
              style={{
                marginTop: 4,
                background: isStaff ? 'var(--accent-soft)' : 'var(--primary-soft)',
                color: isStaff ? 'var(--accent)' : 'var(--primary)',
              }}
            >
              <FiShield size={12} /> {user.user_type}
            </span>
          </div>
        </div>

        <div className="meta-grid" style={{ marginTop: 0 }}>
          <div className="meta-tile">
            <div className="meta-tile-label">Account ID</div>
            <div className="meta-tile-value">#{user.id}</div>
          </div>
          <div className="meta-tile">
            <div className="meta-tile-label">Email</div>
            <div className="meta-tile-value" style={{ fontSize: '0.9rem' }}>
              {user.email || '—'}
            </div>
          </div>
          <div className="meta-tile">
            <div className="meta-tile-label">Phone</div>
            <div className="meta-tile-value">{user.phone || '—'}</div>
          </div>
          <div className="meta-tile">
            <div className="meta-tile-label">is_staff_member</div>
            <div className="meta-tile-value">{String(Boolean(user.is_staff_member))}</div>
          </div>
          {isStaff && (
            <>
              <div className="meta-tile">
                <div className="meta-tile-label">Counter Name</div>
                <div className="meta-tile-value">{user.counter_name || '—'}</div>
              </div>
              <div className="meta-tile">
                <div className="meta-tile-label">Department</div>
                <div className="meta-tile-value">{user.department || '—'}</div>
              </div>
            </>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 12,
            flexWrap: 'wrap',
            marginTop: 22,
            paddingTop: 18,
            borderTop: '1px solid var(--border)',
          }}
        >
          <Link to="/bookings" className="btn btn-secondary">
            <FiCalendar size={15} />
            My Bookings
          </Link>
          {isStaff ? (
            <Link to="/counter" className="btn btn-accent">
              <FiBarChart2 size={15} />
              Open Counter Dashboard
            </Link>
          ) : (
            <Link to="/services" className="btn btn-primary">
              <FiUser size={15} />
              Browse Services
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
