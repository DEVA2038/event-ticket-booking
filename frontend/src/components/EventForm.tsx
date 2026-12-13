import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useCreateEvent, useUpdateEvent } from '../hooks/queries'
import { eventFormSchema, type EventFormValues } from '../schemas'
import type { EventItem } from '../types'
import { fromLocalInput, normalizePrice, toLocalInput } from '../utils/format'
import Notice from './Notice'

interface Props { event?: EventItem; onSaved: (event: EventItem) => void; onCancel: () => void }

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {error && <p role="alert" className="mt-1 text-sm text-brick">{error}</p>}
    </div>
  )
}

/** Create (no `event`) or edit (with `event`). Seats are set on create and changed later with "Add seats". */
export default function EventForm({ event, onSaved, onCancel }: Props) {
  const create = useCreateEvent()
  const update = useUpdateEvent()
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      event_code: event?.event_code ?? '',
      name: event?.name ?? '',
      description: event?.description ?? '',
      venue: event?.venue ?? '',
      category: event?.category ?? 'concert',
      event_datetime: event ? toLocalInput(event.event_datetime) : '',
      ticket_price: event?.ticket_price ?? '',
      total_seats: String(event?.total_seats ?? 100),
    },
  })

  const onSubmit = handleSubmit(async (v) => {
    setServerError(null)
    const base = {
      event_code: v.event_code, name: v.name, description: v.description, venue: v.venue, category: v.category,
      event_datetime: fromLocalInput(v.event_datetime), ticket_price: normalizePrice(v.ticket_price),
    }
    try {
      const saved = event
        ? await update.mutateAsync({ id: event.id, data: base })
        : await create.mutateAsync({ ...base, total_seats: Number(v.total_seats) })
      onSaved(saved)
    } catch (e) {
      setServerError(e instanceof Error ? e.message : 'Could not save the event')
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate className="rounded-xl bg-white p-5" aria-label={event ? 'Edit event' : 'New event'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="e-code" label="Event code" error={errors.event_code?.message}>
          <input id="e-code" className="field" {...register('event_code')} /></Field>
        <Field id="e-name" label="Name" error={errors.name?.message}>
          <input id="e-name" className="field" {...register('name')} /></Field>
        <Field id="e-venue" label="Venue" error={errors.venue?.message}>
          <input id="e-venue" className="field" {...register('venue')} /></Field>
        <Field id="e-category" label="Category" error={errors.category?.message}>
          <input id="e-category" className="field" list="categories" {...register('category')} />
          <datalist id="categories">{['concert', 'conference', 'sports', 'theatre'].map((c) => <option key={c} value={c} />)}</datalist></Field>
        <Field id="e-start" label="Starts" error={errors.event_datetime?.message}>
          <input id="e-start" type="datetime-local" className="field" {...register('event_datetime')} /></Field>
        <Field id="e-price" label="Ticket price" error={errors.ticket_price?.message}>
          <input id="e-price" inputMode="decimal" className="field" placeholder="25.00" {...register('ticket_price')} /></Field>
        <Field id="e-seats" label={event ? 'Total seats (use “Add seats” to change)' : 'Total seats'} error={errors.total_seats?.message}>
          <input id="e-seats" inputMode="numeric" className="field" readOnly={!!event} {...register('total_seats')} /></Field>
        <div className="sm:col-span-2">
          <Field id="e-desc" label="Description" error={errors.description?.message}>
            <textarea id="e-desc" rows={3} className="field" {...register('description')} /></Field>
        </div>
      </div>
      {serverError && <div className="mt-4"><Notice kind="error">{serverError}</Notice></div>}
      <div className="mt-5 flex gap-2">
        <button className="btn-primary" disabled={isSubmitting}>{event ? 'Save changes' : 'Create event'}</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
