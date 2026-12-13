import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded px-2 py-1 text-sm ${isActive ? 'bg-white/15 font-semibold' : 'hover:bg-white/10'}`

export default function Navbar() {
  const { user, status, logout } = useAuth()
  return (
    <header className="bg-ink text-white">
      <nav aria-label="Main" className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <Link to="/" className="mr-2 font-display text-xl font-extrabold tracking-tight">Doorline</Link>
        <NavLink to="/events" className={link}>Events</NavLink>
        {user && (
          <>
            <NavLink to="/dashboard" className={link}>Dashboard</NavLink>
            <NavLink to="/bookings" className={link}>My bookings</NavLink>
            {user.role === 'admin' && <NavLink to="/admin" className={link}>Admin</NavLink>}
          </>
        )}
        <div className="ml-auto flex items-center gap-3 text-sm">
          {status === 'loading' ? null : user ? (
            <>
              <span className="hidden sm:inline">{user.name}{user.role === 'admin' && ' (admin)'}</span>
              <button onClick={() => logout()} className="rounded border border-white/40 px-3 py-1 hover:bg-white/10">
                Log out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={link}>Log in</NavLink>
              <NavLink to="/register" className={link}>Sign up</NavLink>
            </>
          )}
        </div>
      </nav>
    </header>
  )
}
