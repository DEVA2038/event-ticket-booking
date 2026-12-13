import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { aBooking, aUser, renderWithProviders } from '../test/utils'
import MyBookingsPage from './MyBookingsPage'

vi.mock('../api/client')
const list = vi.mocked(api.myBookings)
const cancel = vi.mocked(api.cancelBooking)

describe('MyBookingsPage', () => {
  beforeEach(() => { list.mockReset(); cancel.mockReset() })

  it('lists bookings with status and exact totals', async () => {
    list.mockResolvedValue([aBooking(), aBooking({ id: 8, status: 'cancelled', can_cancel: false, cancelled_at: '2026-12-02T10:00:00Z' })])
    renderWithProviders(<MyBookingsPage />, { user: aUser })
    const rows = await screen.findAllByRole('article')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('confirmed')).toBeInTheDocument()
    expect(within(rows[0]).getByText(/50\.00/)).toBeInTheDocument()
    expect(within(rows[1]).getByText('cancelled')).toBeInTheDocument()
  })

  it('only offers Cancel on bookings that can still be cancelled', async () => {
    list.mockResolvedValue([aBooking(), aBooking({ id: 8, status: 'cancelled', can_cancel: false })])
    renderWithProviders(<MyBookingsPage />, { user: aUser })
    await screen.findAllByRole('article')
    expect(screen.getAllByRole('button', { name: 'Cancel' })).toHaveLength(1)
  })

  it('shows an empty state with a link to events', async () => {
    list.mockResolvedValue([])
    renderWithProviders(<MyBookingsPage />, { user: aUser })
    expect(await screen.findByText('No bookings yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Find an event' })).toBeInTheDocument()
  })

  it('shows an error state', async () => {
    list.mockRejectedValue(new Error('Server unavailable'))
    renderWithProviders(<MyBookingsPage />, { user: aUser })
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable')
  })

  it('requires confirmation before cancelling and does nothing if the user keeps the booking', async () => {
    list.mockResolvedValue([aBooking()])
    renderWithProviders(<MyBookingsPage />, { user: aUser })
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(cancel).not.toHaveBeenCalled()
  })

  it('cancels after confirmation and refreshes the list', async () => {
    list.mockResolvedValueOnce([aBooking()])
      .mockResolvedValue([aBooking({ status: 'cancelled', can_cancel: false })])
    cancel.mockResolvedValue(aBooking({ status: 'cancelled', can_cancel: false }))
    renderWithProviders(<MyBookingsPage />, { user: aUser })
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel booking' }))
    await waitFor(() => expect(cancel).toHaveBeenCalledWith(7))
    expect(await screen.findByText('cancelled')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('keeps the dialog open and shows the error when cancelling fails', async () => {
    list.mockResolvedValue([aBooking()])
    cancel.mockRejectedValue(new Error('Bookings cannot be cancelled once the event has started'))
    renderWithProviders(<MyBookingsPage />, { user: aUser })
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel booking' }))
    expect(await screen.findByText(/cannot be cancelled once the event has started/)).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })
})
