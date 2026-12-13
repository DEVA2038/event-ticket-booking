import { useState } from 'react'
import { Link } from 'react-router-dom'
import ConfirmDialog from '../components/ConfirmDialog'
import StatusBadge from '../components/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useToast } from '../context/ToastContext'
import { useBookings, useCancelBooking } from '../hooks/queries'
import type { Booking } from '../types'
import { formatDate, formatMoney } from '../utils/format'

export default function MyBookingsPage() {
  const bookings = useBookings()
  const cancel = useCancelBooking()
  const { notify } = useToast()
  const [target, setTarget] = useState<Booking | null>(null)

  async function confirmCancel() {
    if (!target) return
    try {
      await cancel.mutateAsync(target.id)
      notify(`Cancelled your booking for ${target.event.name}.`)
      setTarget(null)
    } catch { /* shown in the dialog through cancel.error */ }
  }

  return (
    <>
      <h1 className="text-4xl font-extrabold">My bookings</h1>
      <div className="mt-5 space-y-4">
        {bookings.isPending && <LoadingState label="Loading your bookings…" />}
        {bookings.isError && <ErrorState message={bookings.error.message} onRetry={() => bookings.refetch()} />}
        {bookings.data?.length === 0 && (
          <EmptyState title="No bookings yet">
            <Link to="/events" className="font-semibold underline">Find an event</Link>
          </EmptyState>
        )}
        {bookings.data?.map((b) => (
          <article key={b.id} aria-label={`Booking for ${b.event.name}`}
            className={`rounded-xl bg-white p-4 sm:flex sm:items-center sm:justify-between ${b.status === 'cancelled' ? 'opacity-70' : ''}`}>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold"><Link to={`/bookings/${b.id}`} className="hover:underline">{b.event.name}</Link></h2>
                <StatusBadge status={b.status} />
              </div>
              <p className="text-sm text-ink/70">{b.event.venue} · {formatDate(b.event.event_datetime)}</p>
              <p className="mt-1 text-sm">
                {b.ticket_quantity} × {formatMoney(b.price_per_ticket)} = <strong>{formatMoney(b.total_price)}</strong>
              </p>
            </div>
            {b.can_cancel && (
              <button className="btn-ghost mt-3 sm:mt-0" onClick={() => { cancel.reset(); setTarget(b) }}>Cancel</button>
            )}
          </article>
        ))}
      </div>

      {target && (
        <ConfirmDialog title="Cancel this booking?"
          message={`${target.ticket_quantity} ticket(s) for ${target.event.name} will be released. This can’t be undone.`}
          confirmLabel="Yes, cancel booking" busy={cancel.isPending} error={cancel.error?.message}
          onConfirm={confirmCancel} onCancel={() => setTarget(null)} />
      )}
    </>
  )
}
