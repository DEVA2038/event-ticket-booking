import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext, type AuthContextValue } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import type { Booking, EventItem, User } from '../types'

export const aUser: User = { id: 1, email: 'ann@example.com', name: 'Ann', role: 'user' }
export const anAdmin: User = { id: 2, email: 'admin@example.com', name: 'Admin', role: 'admin' }

export const anEvent = (overrides: Partial<EventItem> = {}): EventItem => ({
  id: 1, event_code: 'JAZZ-1', name: 'Midnight Jazz', description: 'Late-night live jazz.', venue: 'Blue Note',
  category: 'concert', event_datetime: '2030-12-20T18:00:00Z', ticket_price: '25.00', total_seats: 50,
  available_seats: 40, has_started: false, sold_out: false, created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z', ...overrides,
})

export const aBooking = (overrides: Partial<Booking> = {}): Booking => ({
  id: 7, event_id: 1, ticket_quantity: 2, price_per_ticket: '25.00', total_price: '50.00', status: 'confirmed',
  booked_at: '2026-12-01T10:00:00Z', cancelled_at: null, can_cancel: true,
  event: { id: 1, event_code: 'JAZZ-1', name: 'Midnight Jazz', venue: 'Blue Note', category: 'concert', event_datetime: '2030-12-20T18:00:00Z' },
  ...overrides,
})

interface Options {
  user?: User | null
  route?: string
  /** Route pattern when the component reads URL params, e.g. "/events/:id". */
  path?: string
  auth?: Partial<AuthContextValue>
}

export function renderWithProviders(ui: React.ReactElement, { user = null, route = '/', path, auth }: Options = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const value: AuthContextValue = {
    user, status: 'ready', login: vi.fn(), register: vi.fn(), logout: vi.fn(), ...auth,
  }
  return render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={value}>
        <ToastProvider>
          <MemoryRouter initialEntries={[route]}>
            {path ? <Routes><Route path={path} element={ui} /></Routes> : ui}
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
}
