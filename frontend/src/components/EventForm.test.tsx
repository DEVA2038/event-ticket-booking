import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { anAdmin, anEvent, renderWithProviders } from '../test/utils'
import EventForm from './EventForm'

vi.mock('../api/client')
const create = vi.mocked(api.createEvent)
const update = vi.mocked(api.updateEvent)

async function fillNewEvent() {
  await userEvent.type(screen.getByLabelText('Event code'), 'GALA-1')
  await userEvent.type(screen.getByLabelText('Name'), 'Spring Gala')
  await userEvent.type(screen.getByLabelText('Venue'), 'City Hall')
  await userEvent.type(screen.getByLabelText('Starts'), '2030-05-01T19:00')
  await userEvent.type(screen.getByLabelText('Ticket price'), '25')
}

describe('EventForm', () => {
  beforeEach(() => { create.mockReset(); update.mockReset() })

  it('validates required fields and the price format', async () => {
    renderWithProviders(<EventForm onSaved={() => {}} onCancel={() => {}} />, { user: anAdmin })
    await userEvent.type(screen.getByLabelText('Ticket price'), '10.999')
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }))
    expect(await screen.findByText('Enter an event code')).toBeInTheDocument()
    expect(screen.getByText('Use a price like 25 or 25.50')).toBeInTheDocument()
    expect(screen.getByText('Choose a date and time')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it('creates an event with a canonical decimal price and numeric seats', async () => {
    create.mockResolvedValue(anEvent())
    const onSaved = vi.fn()
    renderWithProviders(<EventForm onSaved={onSaved} onCancel={() => {}} />, { user: anAdmin })
    await fillNewEvent()
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }))
    await waitFor(() => expect(create).toHaveBeenCalled())
    expect(create.mock.calls[0][0]).toMatchObject({
      event_code: 'GALA-1', name: 'Spring Gala', venue: 'City Hall', ticket_price: '25.00', total_seats: 100,
    })
    expect(create.mock.calls[0][0].event_datetime).toMatch(/Z$/)
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
  })

  it('shows server errors such as a duplicate event code', async () => {
    create.mockRejectedValue(new Error("An event with code 'GALA-1' already exists"))
    renderWithProviders(<EventForm onSaved={() => {}} onCancel={() => {}} />, { user: anAdmin })
    await fillNewEvent()
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists')
  })

  it('prefills when editing, locks the seat count and sends the changes', async () => {
    update.mockResolvedValue(anEvent({ name: 'Renamed' }))
    renderWithProviders(<EventForm event={anEvent()} onSaved={() => {}} onCancel={() => {}} />, { user: anAdmin })
    expect(screen.getByLabelText('Name')).toHaveValue('Midnight Jazz')
    expect(screen.getByLabelText('Ticket price')).toHaveValue('25.00')
    expect(screen.getByLabelText(/total seats/i)).toHaveAttribute('readonly')
    await userEvent.clear(screen.getByLabelText('Name'))
    await userEvent.type(screen.getByLabelText('Name'), 'Renamed')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(update).toHaveBeenCalled())
    expect(update.mock.calls[0][0]).toBe(1)
    expect(update.mock.calls[0][1]).toMatchObject({ name: 'Renamed', ticket_price: '25.00' })
    expect(update.mock.calls[0][1]).not.toHaveProperty('total_seats')
  })
})
