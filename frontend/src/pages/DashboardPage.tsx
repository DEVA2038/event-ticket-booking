import { Link } from 'react-router-dom'
import StatusBadge from '../components/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useAuth } from '../context/AuthContext'
import { useBookings } from '../hooks/queries'
import { formatDate, formatMoney } from '../utils/format'

export default function DashboardPage() {
  const { user } = useAuth()
  const bookings = useBookings()

  if (bookings.isPending) return <LoadingState label="Loading your dashboard…" />
  if (bookings.isError) return <ErrorState message={bookings.error.message} onRetry={() => bookings.refetch()} />

  const upcoming = bookings.data
    .filter((b) => b.can_cancel) // confirmed and not started yet
    .sort((a, b) => a.event.event_datetime.localeCompare(b.event.event_datetime))
  const ticketCount = upcoming.reduce((sum, b) => sum + b.ticket_quantity, 0)

  return (
    <>
      <h1 className="text-4xl font-extrabold">Hello, {user?.name}</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-white p-5"><p className="text-sm text-ink/70">Upcoming bookings</p>
          <p className="font-display text-4xl font-extrabold">{upcoming.length}</p></div>
        <div className="rounded-xl bg-white p-5"><p className="text-sm text-ink/70">Tickets in hand</p>
          <p className="font-display text-4xl font-extrabold">{ticketCount}</p></div>
        <div className="rounded-xl bg-white p-5"><p className="text-sm text-ink/70">All bookings</p>
          <p className="font-display text-4xl font-extrabold">{bookings.data.length}</p></div>
      </div>

      <h2 className="mb-3 mt-8 text-2xl font-extrabold">Next up</h2>
      {upcoming.length === 0 ? (
        <EmptyState title="No upcoming events">
          <Link to="/events" className="underline">Find something to go to</Link>
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {upcoming.slice(0, 3).map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-4">
              <div>
                <Link to={`/bookings/${b.id}`} className="font-bold hover:underline">{b.event.name}</Link>
                <p className="text-sm text-ink/70">{formatDate(b.event.event_datetime)} · {b.ticket_quantity} × {formatMoney(b.price_per_ticket)}</p>
              </div>
              <StatusBadge status={b.status} />
            </li>
          ))}
        </ul>
      )}
      <Link to="/bookings" className="mt-4 inline-block text-sm underline">See all bookings</Link>
    </>
  )
}
