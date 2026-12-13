import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { anEvent, renderWithProviders } from '../test/utils'
import EventCard from './EventCard'

describe('EventCard', () => {
  it('shows event details, the price and a Book link to the details page', () => {
    renderWithProviders(<EventCard event={anEvent()} />)
    expect(screen.getByRole('heading', { name: 'Midnight Jazz' })).toBeInTheDocument()
    expect(screen.getByText('Blue Note')).toBeInTheDocument()
    expect(screen.getByText(/25\.00/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /book midnight jazz/i })).toHaveAttribute('href', '/events/1')
  })

  it('disables booking when sold out', () => {
    renderWithProviders(<EventCard event={anEvent({ available_seats: 0, sold_out: true })} />)
    expect(screen.getByRole('button', { name: /sold out/i })).toBeDisabled()
    expect(screen.queryByRole('link', { name: /^book/i })).not.toBeInTheDocument()
  })

  it('disables booking when the event has started', () => {
    renderWithProviders(<EventCard event={anEvent({ has_started: true })} />)
    expect(screen.getByRole('button', { name: /started/i })).toBeDisabled()
  })

  it('warns when only a few seats remain', () => {
    renderWithProviders(<EventCard event={anEvent({ available_seats: 3 })} />)
    expect(screen.getByText('Only 3 left')).toBeInTheDocument()
  })
})
