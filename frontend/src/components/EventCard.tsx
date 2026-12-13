import { Link } from 'react-router-dom'
import type { EventItem } from '../types'
import { formatMoney } from '../utils/format'

export default function EventCard({ event }: { event: EventItem }) {
  const date = new Date(event.event_datetime)
  const unavailable = event.sold_out || event.has_started
  const label = event.has_started ? 'Started' : event.sold_out ? 'Sold out' : 'Book'
  const low = !unavailable && event.available_seats <= 10

  return (
    <article className="ticket flex overflow-hidden rounded-xl bg-white" aria-label={event.name}>
      <time dateTime={event.event_datetime}
        className="flex w-[6.5rem] shrink-0 flex-col items-center justify-center bg-ink px-2 py-5 text-center text-white">
        <span className="text-sm font-medium">{date.toLocaleString(undefined, { month: 'short' })}</span>
        <span className="font-display text-4xl font-extrabold leading-none">{date.getDate()}</span>
        <span className="mt-1 text-xs text-white/75">
          {date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
        </span>
      </time>

      <div className="perforation flex flex-1 flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <span className="chip">{event.category}</span>
          <h3 className="mt-1 text-xl font-bold leading-tight">
            <Link to={`/events/${event.id}`} className="hover:underline">{event.name}</Link>
          </h3>
          <p className="text-sm text-ink/70">{event.venue}</p>
          <p className={`mt-1 text-sm ${low ? 'font-semibold text-brick' : 'text-ink/70'}`}>
            {event.sold_out ? 'No seats left' : low ? `Only ${event.available_seats} left` : `${event.available_seats} seats left`}
          </p>
        </div>
        <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
          <p className="font-display text-2xl font-extrabold">{formatMoney(event.ticket_price)}</p>
          {unavailable ? (
            <button className="btn-accent min-w-24" disabled aria-label={`${label}: ${event.name}`}>{label}</button>
          ) : (
            <Link className="btn-accent min-w-24" to={`/events/${event.id}`} aria-label={`Book ${event.name}`}>Book</Link>
          )}
        </div>
      </div>
    </article>
  )
}
