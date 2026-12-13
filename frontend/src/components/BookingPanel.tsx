import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { useBookEvent } from '../hooks/queries'
import { quantitySchema, type QuantityValues } from '../schemas'
import type { Booking, EventItem, User } from '../types'
import { formatDate, formatMoney, multiplyMoney } from '../utils/format'
import Notice from './Notice'

interface Props { event: EventItem; user: User | null }

export default function BookingPanel({ event, user }: Props) {
  const location = useLocation()
  const { notify } = useToast()
  const book = useBookEvent()
  const [confirmed, setConfirmed] = useState<Booking | null>(null)
  const max = event.available_seats
  const resolver = useMemo(() => zodResolver(quantitySchema(max)), [max])
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<QuantityValues>({
    resolver,
    defaultValues: { quantity: '1' },
  })

  const unavailable = event.sold_out || event.has_started
  const quantity = watch('quantity')
  const valid = /^\d+$/.test(quantity) && Number(quantity) >= 1 && Number(quantity) <= max
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(1, (Number(quantity) || 0) + delta))
    setValue('quantity', String(next), { shouldValidate: true })
  }

  if (confirmed) {
    return (
      <section aria-label="Booking confirmation" className="rounded-xl bg-white p-6">
        <Notice kind="success">Booking confirmed. Your tickets are reserved.</Notice>
        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <dt className="text-ink/70">Reference</dt><dd className="font-semibold">#{confirmed.id}</dd>
          <dt className="text-ink/70">Tickets</dt><dd className="font-semibold">{confirmed.ticket_quantity}</dd>
          <dt className="text-ink/70">Total paid</dt><dd className="font-semibold">{formatMoney(confirmed.total_price)}</dd>
          <dt className="text-ink/70">Booked</dt><dd>{formatDate(confirmed.booked_at)}</dd>
        </dl>
        <Link to={`/bookings/${confirmed.id}`} className="btn-primary mt-5 w-full">View booking</Link>
      </section>
    )
  }

  if (!user) {
    return (
      <section aria-label="Book tickets" className="rounded-xl bg-white p-6">
        <p className="font-semibold">Log in to book tickets</p>
        <p className="mt-1 text-sm text-ink/70">You need an account to reserve seats.</p>
        <Link to="/login" state={{ from: location.pathname }} className="btn-primary mt-4 w-full">Log in</Link>
      </section>
    )
  }

  const onSubmit = handleSubmit(async ({ quantity: q }) => {
    try {
      const booking = await book.mutateAsync({ eventId: event.id, tickets: Number(q) })
      setConfirmed(booking)
      notify(`Booked ${booking.ticket_quantity} ticket${booking.ticket_quantity > 1 ? 's' : ''} for ${event.name}.`)
    } catch { /* surfaced below through book.error */ }
  })

  return (
    <section aria-label="Book tickets" className="rounded-xl bg-white p-6">
      <p className="font-display text-3xl font-extrabold">{formatMoney(event.ticket_price)}</p>
      <p className="text-sm text-ink/70">per ticket · {event.sold_out ? 'sold out' : `${event.available_seats} left`}</p>

      <form onSubmit={onSubmit} noValidate className="mt-5">
        <label htmlFor="quantity" className="label">Number of tickets</label>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost" aria-label="Fewer tickets" disabled={unavailable} onClick={() => step(-1)}>−</button>
          <input id="quantity" inputMode="numeric" disabled={unavailable} autoComplete="off"
            aria-invalid={!!errors.quantity} aria-describedby={errors.quantity ? 'quantity-error' : undefined}
            className={`field w-20 text-center ${errors.quantity ? 'field-error' : ''}`} {...register('quantity')} />
          <button type="button" className="btn-ghost" aria-label="More tickets" disabled={unavailable} onClick={() => step(1)}>+</button>
        </div>
        {errors.quantity && <p id="quantity-error" role="alert" className="mt-2 text-sm text-brick">{errors.quantity.message}</p>}

        <p className="mt-5 flex items-baseline justify-between">
          <span className="text-sm">Total</span>
          <span className="font-display text-2xl font-extrabold" data-testid="total">
            {valid ? formatMoney(multiplyMoney(event.ticket_price, Number(quantity))) : '—'}
          </span>
        </p>

        {book.error && <div className="mt-4"><Notice kind="error">{book.error.message}</Notice></div>}

        <button className="btn-accent mt-5 w-full" disabled={unavailable || book.isPending}>
          {event.has_started ? 'Event has started' : event.sold_out ? 'Sold out' : book.isPending ? 'Booking…' : 'Book tickets'}
        </button>
      </form>
    </section>
  )
}
