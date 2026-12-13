import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { anEvent, renderWithProviders } from '../test/utils'
import EventsPage from './EventsPage'

vi.mock('../api/client')
const events = vi.mocked(api.events)

const pageOf = (items = [anEvent()], extra = {}) => ({ items, total: items.length, page: 1, page_size: 6, pages: 1, ...extra })

describe('EventsPage', () => {
  beforeEach(() => events.mockReset())

  it('shows a loading state, then the events with a count', async () => {
    events.mockResolvedValue(pageOf([anEvent(), anEvent({ id: 2, name: 'Cloud Summit' })]))
    renderWithProviders(<EventsPage />)
    expect(screen.getByRole('status')).toHaveTextContent(/loading events/i)
    expect(await screen.findByText('Midnight Jazz')).toBeInTheDocument()
    expect(screen.getByText('Cloud Summit')).toBeInTheDocument()
    expect(screen.getByText('2 upcoming events')).toBeInTheDocument()
  })

  it('shows an empty state when nothing matches', async () => {
    events.mockResolvedValue(pageOf([]))
    renderWithProviders(<EventsPage />)
    expect(await screen.findByText('No events found')).toBeInTheDocument()
  })

  it('shows an error state with a retry button', async () => {
    events.mockRejectedValueOnce(new Error('Network down')).mockResolvedValue(pageOf())
    renderWithProviders(<EventsPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Network down')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Midnight Jazz')).toBeInTheDocument()
  })

  it('searches as the user types and starts again from page one', async () => {
    events.mockResolvedValue(pageOf())
    renderWithProviders(<EventsPage />)
    await screen.findByText('Midnight Jazz')
    await userEvent.type(screen.getByLabelText('Search events'), 'jazz')
    await waitFor(() => expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'jazz', page: 1 })))
  })

  it('filters by category', async () => {
    events.mockResolvedValue(pageOf())
    renderWithProviders(<EventsPage />)
    await screen.findByText('Midnight Jazz')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'sports')
    await waitFor(() => expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'sports' })))
  })

    it('paginates with Next and Previous', async () => {
    events.mockImplementation(async (q) => {
      const page = q?.page ?? 1
      return pageOf([anEvent({ id: page })], { page, pages: 3, total: 18 })
    })
    renderWithProviders(<EventsPage />)
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument()
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument()
  })
})
