import { Link } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/States'
import { useEvents } from '../hooks/queries'
import { EMPTY_FILTERS } from '../utils/format'

const ALL_EVENTS = { ...EMPTY_FILTERS, page: 1, pageSize: 100, includePast: true }

export default function AdminDashboardPage() {
  const events = useEvents(ALL_EVENTS)
  if (events.isPending) return <LoadingState label="Loading events…" />
  if (events.isError) return <ErrorState message={events.error.message} onRetry={() => events.refetch()} />

  const items = events.data.items
  const stats = [
    ['Events', events.data.total],
    ['Upcoming', items.filter((e) => !e.has_started).length],
    ['Sold out', items.filter((e) => e.sold_out && !e.has_started).length],
    ['Seats still available', items.filter((e) => !e.has_started).reduce((s, e) => s + e.available_seats, 0)],
  ] as const

  return (
    <>
      <h1 className="text-4xl font-extrabold">Admin</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-white p-5">
            <p className="text-sm text-ink/70">{label}</p>
            <p className="font-display text-4xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/admin/events" className="btn-primary">Manage events</Link>
        <Link to="/admin/events/new" className="btn-accent">New event</Link>
      </div>
    </>
  )
}
