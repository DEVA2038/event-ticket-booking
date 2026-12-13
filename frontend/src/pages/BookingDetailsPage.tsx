import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ConfirmDialog from '../components/ConfirmDialog'
import StatusBadge from '../components/StatusBadge'
import { ErrorState, LoadingState } from '../components/States'
import { useToast } from '../context/ToastContext'
import { useBooking, useCancelBooking } from '../hooks/queries'
import { formatDate, formatMoney } from '../utils/format'

export default function BookingDetailsPage() {
  const { id } = useParams()
  const booking = useBooking(Number(id))
  const cancel = useCancelBooking()
  const { notify } = useToast()
  const [confirming, setConfirming] = useState(false)

  if (booking.isPending) return <LoadingState label="Loading booking…" />
  if (booking.isError) return <ErrorState message={booking.error.message} onRetry={() => booking.refetch()} />
  const b = booking.data

  async function confirmCancel() {
    try {
      await cancel.mutateAsync(b.id)
      notify('Booking cancelled.')
      setConfirming(false)
    } catch { /* shown in the dialog */ }
  }

  return (
    <>
      <Link to="/bookings" className="text-sm underline">← My bookings</Link>
      <article aria-label={`Booking ${b.id}`} className="mt-4 rounded-xl bg-white p-6">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-extrabold">{b.event.name}</h1>
          <StatusBadge status={b.status} />
        </div>
        <p className="text-ink/70">{b.event.venue} · {formatDate(b.event.event_datetime)}</p>
        <dl className="mt-5 grid max-w-md grid-cols-2 gap-3 text-sm">
          <dt className="text-ink/70">Reference</dt><dd className="font-semibold">#{b.id}</dd>
          <dt className="text-ink/70">Tickets</dt><dd className="font-semibold">{b.ticket_quantity}</dd>
          <dt className="text-ink/70">Price per ticket</dt><dd>{formatMoney(b.price_per_ticket)}</dd>
          <dt className="text-ink/70">Total</dt><dd className="font-semibold">{formatMoney(b.total_price)}</dd>
          <dt className="text-ink/70">Booked</dt><dd>{formatDate(b.booked_at)}</dd>
          {b.cancelled_at && <><dt className="text-ink/70">Cancelled</dt><dd>{formatDate(b.cancelled_at)}</dd></>}
        </dl>
        {b.can_cancel && <button className="btn-ghost mt-6" onClick={() => { cancel.reset(); setConfirming(true) }}>Cancel booking</button>}
        {b.status === 'confirmed' && !b.can_cancel && (
          <p className="mt-6 text-sm text-ink/70">This event has started, so the booking can no longer be cancelled.</p>
        )}
      </article>
      {confirming && (
        <ConfirmDialog title="Cancel this booking?" message="Your tickets will be released. This can’t be undone."
          confirmLabel="Yes, cancel booking" busy={cancel.isPending} error={cancel.error?.message}
          onConfirm={confirmCancel} onCancel={() => setConfirming(false)} />
      )}
    </>
  )
}
