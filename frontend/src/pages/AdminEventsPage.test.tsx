import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { anAdmin, anEvent, renderWithProviders } from '../test/utils'
import AdminEventsPage from './AdminEventsPage'

vi.mock('../api/client')
const events = vi.mocked(api.events)
const addSeats = vi.mocked(api.addSeats)
const remove = vi.mocked(api.deleteEvent)

const page = { items: [anEvent()], total: 1, page: 1, page_size: 10, pages: 1 }

describe('AdminEventsPage', () => {
  beforeEach(() => { events.mockReset().mockResolvedValue(page); addSeats.mockReset(); remove.mockReset() })

  it('requests past events too and lists seats as available / total', async () => {
    renderWithProviders(<AdminEventsPage />, { user: anAdmin })
    expect(await screen.findByText('40 / 50')).toBeInTheDocument()
    expect(events).toHaveBeenCalledWith(expect.objectContaining({ includePast: true }))
  })

  it('adds seats after validating the number', async () => {
    addSeats.mockResolvedValue(anEvent({ available_seats: 60, total_seats: 70 }))
    renderWithProviders(<AdminEventsPage />, { user: anAdmin })
    const input = await screen.findByLabelText('Seats to add to Midnight Jazz')
    await userEvent.type(input, '0')
    await userEvent.click(screen.getByRole('button', { name: 'Add seats to Midnight Jazz' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/whole number of at least 1/)
    expect(addSeats).not.toHaveBeenCalled()
    await userEvent.clear(input)
    await userEvent.type(input, '20')
    await userEvent.click(screen.getByRole('button', { name: 'Add seats to Midnight Jazz' }))
    await waitFor(() => expect(addSeats).toHaveBeenCalledWith(1, 20))
  })

  it('asks for confirmation before deleting', async () => {
    remove.mockResolvedValue(undefined)
    renderWithProviders(<AdminEventsPage />, { user: anAdmin })
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Midnight Jazz' }))
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(remove).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete event' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith(1))
  })

  it('shows why a delete was refused', async () => {
    remove.mockRejectedValue(new Error('This event has confirmed bookings. Cancel them before deleting the event.'))
    renderWithProviders(<AdminEventsPage />, { user: anAdmin })
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Midnight Jazz' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete event' }))
    expect(await screen.findByText(/Cancel them before deleting the event/)).toBeInTheDocument()
expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    events.mockResolvedValue({ ...page, items: [], total: 0 })
    renderWithProviders(<AdminEventsPage />, { user: anAdmin })
    expect(await screen.findByText('No events yet')).toBeInTheDocument()
  })
})
