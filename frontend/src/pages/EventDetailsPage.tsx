import { Link, useParams } from 'react-router-dom'
import BookingPanel from '../components/BookingPanel'
import { ErrorState, LoadingState } from '../components/States'
import { useAuth } from '../context/AuthContext'
import { useEvent } from '../hooks/queries'
import { formatDate, formatMoney } from '../utils/format'

export default function EventDetailsPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const event = useEvent(Number(id))

  if (event.isPending) return <LoadingState label="Loading event…" />
  if (event.isError) {
    return <ErrorState message={event.error.message} onRetry={() => event.refetch()} />
  }
  const e = event.data

  return (
    <>
      <Link to="/events" className="text-sm underline">← All events</Link>
      <div className="mt-4 grid gap-6 md:grid-cols-[1fr_20rem]">
        <article aria-label={e.name} className="rounded-xl bg-white p-6">
          <span className="chip">{e.category}</span>
          <h1 className="mt-2 text-4xl font-extrabold leading-tight">{e.name}</h1>
          <p className="mt-1 text-ink/70">{e.venue}</p>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <dt className="text-ink/70">When</dt><dd className="font-semibold">{formatDate(e.event_datetime)}</dd>
            <dt className="text-ink/70">Event code</dt><dd>{e.event_code}</dd>
            <dt className="text-ink/70">Ticket price</dt><dd className="font-semibold">{formatMoney(e.ticket_price)}</dd>
            <dt className="text-ink/70">Availability</dt>
            <dd className="font-semibold">
              {e.has_started ? 'Event has started' : e.sold_out ? 'Sold out' : `${e.available_seats} of ${e.total_seats} seats left`}
            </dd>
          </dl>
          {e.description && <p className="mt-5 whitespace-pre-line">{e.description}</p>}
        </article>
        <BookingPanel event={e} user={user} />
      </div>
    </>
  )
}
