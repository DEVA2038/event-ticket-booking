import { useState } from 'react'
import { Link } from 'react-router-dom'
import ConfirmDialog from '../components/ConfirmDialog'
import Notice from '../components/Notice'
import Pagination from '../components/Pagination'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useToast } from '../context/ToastContext'
import { useAddSeats, useDeleteEvent, useEvents } from '../hooks/queries'
import type { EventItem } from '../types'
import { EMPTY_FILTERS, formatDate, formatMoney } from '../utils/format'

export default function AdminEventsPage() {
  const [page, setPage] = useState(1)
  const events = useEvents({ ...EMPTY_FILTERS, page, pageSize: 10, includePast: true })
  const addSeats = useAddSeats()
  const remove = useDeleteEvent()
  const { notify } = useToast()
  const [seatInputs, setSeatInputs] = useState<Record<number, string>>({})
  const [seatError, setSeatError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<EventItem | null>(null)

  async function submitSeats(event: EventItem) {
    const raw = seatInputs[event.id] ?? ''
    if (!/^\d+$/.test(raw) || Number(raw) < 1) return setSeatError('Seats to add must be a whole number of at least 1.')
    setSeatError(null)
    try {
      await addSeats.mutateAsync({ id: event.id, seats: Number(raw) })
      setSeatInputs({ ...seatInputs, [event.id]: '' })
      notify(`Added ${raw} seats to ${event.name}.`)
    } catch (e) {
      setSeatError(e instanceof Error ? e.message : 'Could not add seats')
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    try {
      await remove.mutateAsync(deleting.id)
      notify(`${deleting.name} deleted.`)
      setDeleting(null)
    } catch { /* shown in the dialog through remove.error */ }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-4xl font-extrabold">Manage events</h1>
        <Link to="/admin/events/new" className="btn-accent">New event</Link>
      </div>

      <div className="mt-5 space-y-4">
        {seatError && <Notice kind="error">{seatError}</Notice>}
        {events.isPending && <LoadingState label="Loading events…" />}
        {events.isError && <ErrorState message={events.error.message} onRetry={() => events.refetch()} />}
        {events.data?.items.length === 0 && <EmptyState title="No events yet">Create the first one.</EmptyState>}

        {events.data && events.data.items.length > 0 && (
          <div className="overflow-x-auto rounded-xl bg-white">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <caption className="sr-only">All events</caption>
              <thead className="border-b border-ink/15">
                <tr>
                  <th scope="col" className="p-3">Event</th><th scope="col" className="p-3">Starts</th>
                  <th scope="col" className="p-3">Price</th><th scope="col" className="p-3">Seats</th>
                  <th scope="col" className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.data.items.map((ev) => (
                  <tr key={ev.id} className="border-b border-ink/10 align-top last:border-0">
                    <td className="p-3">
                      <Link to={`/events/${ev.id}`} className="font-semibold hover:underline">{ev.name}</Link>
                      <div className="text-ink/60">{ev.event_code} · {ev.venue}</div>
                    </td>
                    <td className="p-3">{formatDate(ev.event_datetime)}{ev.has_started && <span className="chip ml-2">started</span>}</td>
                    <td className="p-3">{formatMoney(ev.ticket_price)}</td>
                    <td className="p-3">{ev.available_seats} / {ev.total_seats}</td>
                    <td className="space-y-2 p-3">
                      <div className="flex gap-1">
                        <label htmlFor={`seats-${ev.id}`} className="sr-only">Seats to add to {ev.name}</label>
                        <input id={`seats-${ev.id}`} inputMode="numeric" className="field w-20 py-1" placeholder="+ seats"
                          value={seatInputs[ev.id] ?? ''} onChange={(e) => setSeatInputs({ ...seatInputs, [ev.id]: e.target.value })} />
                        <button className="btn-ghost py-1" aria-label={`Add seats to ${ev.name}`} onClick={() => submitSeats(ev)}>Add</button>
                      </div>
                      <div className="flex gap-1">
                        <Link className="btn-ghost py-1" to={`/admin/events/${ev.id}/edit`} aria-label={`Edit ${ev.name}`}>Edit</Link>
                        <button className="btn-ghost py-1 text-brick" aria-label={`Delete ${ev.name}`}
                          onClick={() => { remove.reset(); setDeleting(ev) }}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {events.data && <Pagination page={events.data.page} pages={events.data.pages} onChange={setPage} />}
      </div>

      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.name}?`}
          message="The event will be removed permanently. Events with confirmed bookings can’t be deleted."
          confirmLabel="Delete event" busy={remove.isPending} error={remove.error?.message}
          onConfirm={confirmDelete} onCancel={() => setDeleting(null)} />
      )}
    </>
  )
}
