import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { aBooking, aUser, anEvent, renderWithProviders } from '../test/utils'
import EventDetailsPage from './EventDetailsPage'

vi.mock('../api/client')
const getEvent = vi.mocked(api.event)
const book = vi.mocked(api.book)

const renderPage = (user: typeof aUser | null = aUser) =>
  renderWithProviders(<EventDetailsPage />, { user, route: '/events/1', path: '/events/:id' })

describe('EventDetailsPage booking', () => {
  beforeEach(() => { getEvent.mockReset(); book.mockReset() })

  it('shows the event details, price and availability', async () => {
    getEvent.mockResolvedValue(anEvent())
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Midnight Jazz' })).toBeInTheDocument()
    expect(screen.getByText('Late-night live jazz.')).toBeInTheDocument()
    expect(screen.getByText('40 of 50 seats left')).toBeInTheDocument()
  })

  it('shows an error state when the event does not exist', async () => {
    getEvent.mockRejectedValue(new Error('Event not found'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Event not found')
  })

  it('updates the total as the quantity changes', async () => {
    getEvent.mockResolvedValue(anEvent())
    renderPage()
    await screen.findByLabelText('Number of tickets')
    expect(screen.getByTestId('total')).toHaveTextContent('25.00')
    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }))
    expect(screen.getByTestId('total')).toHaveTextContent('50.00')
  })

  it.each([['0'], ['abc'], ['41'], ['']])('rejects the quantity %j without calling the API', async (value) => {
    getEvent.mockResolvedValue(anEvent())
    renderPage()
    const input = await screen.findByLabelText('Number of tickets')
    await userEvent.clear(input)
    if (value) await userEvent.type(input, value)
    await userEvent.click(screen.getByRole('button', { name: 'Book tickets' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(book).not.toHaveBeenCalled()
  })

  it('books the chosen quantity and shows a confirmation', async () => {
    getEvent.mockResolvedValue(anEvent())
    book.mockResolvedValue(aBooking({ ticket_quantity: 2, total_price: '50.00' }))
    renderPage()
    await screen.findByLabelText('Number of tickets')
    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }))
    await userEvent.click(screen.getByRole('button', { name: 'Book tickets' }))
    await waitFor(() => expect(book).toHaveBeenCalledWith(1, 2))
    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View booking' })).toHaveAttribute('href', '/bookings/7')
  })

  it('shows server errors such as insufficient seats', async () => {
    getEvent.mockResolvedValue(anEvent())
    book.mockRejectedValue(new Error('Only 1 seat(s) left; you asked for 2'))
    renderPage()
    await screen.findByLabelText('Number of tickets')
    await userEvent.click(screen.getByRole('button', { name: 'Book tickets' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 seat(s) left')
  })

  it('disables booking when sold out', async () => {
    getEvent.mockResolvedValue(anEvent({ available_seats: 0, sold_out: true }))
    renderPage()
    expect(await screen.findByRole('button', { name: 'Sold out' })).toBeDisabled()
  })

  it('disables booking when the event has started', async () => {
    getEvent.mockResolvedValue(anEvent({ has_started: true }))
    renderPage()
    expect(await screen.findByRole('button', { name: 'Event has started' })).toBeDisabled()
  })

  it('asks visitors to log in instead of showing the booking form', async () => {
    getEvent.mockResolvedValue(anEvent())
    renderPage(null)
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
    expect(screen.queryByLabelText('Number of tickets')).not.toBeInTheDocument()
  })
})
