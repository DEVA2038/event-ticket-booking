import type {
  Booking, EventItem, EventPage, EventPayload, EventQuery, TokenResponse,
} from '../types'
import { fromLocalInput, hasActiveFilters } from '../utils/format'

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message)
  }
}

// The access token lives only in memory (never localStorage). The long-lived refresh token is an
// httpOnly cookie the browser sends to /api/auth/*, so JavaScript can't read it.
let accessToken: string | null = null
let onSessionExpired: () => void = () => {}
let refreshInFlight: Promise<TokenResponse | null> | null = null

export const setAccessToken = (token: string | null) => { accessToken = token }
export const setSessionExpiredHandler = (handler: () => void) => { onSessionExpired = handler }

/** Turns FastAPI's `detail` (string or validation-error list) into one readable line. */
export function messageFrom(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((e: { loc?: unknown[]; msg?: string }) => {
        const field = (e.loc ?? []).filter((p) => p !== 'body').join('.')
        return field ? `${field}: ${e.msg}` : String(e.msg)
      })
      .join('; ')
  }
  return fallback
}

interface RequestOptions {
  method?: string
  body?: unknown
  query?: Record<string, string | undefined>
  retryOn401?: boolean
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const params = new URLSearchParams()
  Object.entries(options.query ?? {}).forEach(([k, v]) => v !== undefined && v !== '' && params.set(k, v))
  const url = params.toString() ? `${path}?${params}` : path
  return fetch(url, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
}

/** Exchange the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<TokenResponse | null> {
  refreshInFlight ??= (async () => {
    try {
      const response = await send('/api/auth/refresh', { method: 'POST' })
      if (!response.ok) return null
      const session = (await response.json()) as TokenResponse
      accessToken = session.access_token
      return session
    } catch {
      return null
    } finally {
      refreshInFlight = null
    }
  })()
  return refreshInFlight
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response = await send(path, options)

  // Access tokens are short-lived: on 401 try one silent refresh, then replay the request.
  if (response.status === 401 && accessToken && options.retryOn401 !== false) {
    const session = await refreshSession()
    if (session) response = await send(path, options)
    else onSessionExpired()
  }

  if (response.status === 204) return undefined as T
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(messageFrom(body, `Request failed (${response.status})`), response.status, body?.code)
  }
  return body as T
}

/** Converts UI filter values into the API query string. Prices stay decimal strings. */
export function eventQueryParams(q: EventQuery): Record<string, string | undefined> {
  const price = (v: string) => (/^\d+(\.\d{1,2})?$/.test(v.trim()) ? v.trim() : undefined)
  return {
    q: q.q.trim() || undefined,
    venue: q.venue.trim() || undefined,
    category: q.category || undefined,
    date_from: q.dateFrom ? fromLocalInput(`${q.dateFrom}T00:00`) : undefined,
    date_to: q.dateTo ? fromLocalInput(`${q.dateTo}T23:59:59`) : undefined,
    price_min: price(q.priceMin),
    price_max: price(q.priceMax),
    include_past: q.includePast ? 'true' : undefined,
    page: String(q.page),
    page_size: String(q.pageSize),
  }
}

export const api = {
  register: (name: string, email: string, password: string) =>
    request<TokenResponse>('/api/auth/register', { method: 'POST', body: { name, email, password }, retryOn401: false }),
  login: (email: string, password: string) =>
    request<TokenResponse>('/api/auth/login', { method: 'POST', body: { email, password }, retryOn401: false }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST', retryOn401: false }),
  refresh: refreshSession,

  events: (q: EventQuery) =>
    hasActiveFilters(q) || q.includePast
      ? request<EventPage>('/api/events/search', { query: eventQueryParams(q) })
      : request<EventPage>('/api/events', { query: { page: String(q.page), page_size: String(q.pageSize) } }),
  event: (id: number) => request<EventItem>(`/api/events/${id}`),
  createEvent: (data: EventPayload) => request<EventItem>('/api/events', { method: 'POST', body: data }),
  updateEvent: (id: number, data: Partial<EventPayload>) =>
    request<EventItem>(`/api/events/${id}`, { method: 'PUT', body: data }),
  deleteEvent: (id: number) => request<void>(`/api/events/${id}`, { method: 'DELETE' }),
  addSeats: (id: number, seats: number) =>
    request<EventItem>(`/api/events/${id}/add-seats`, { method: 'POST', body: { seats } }),

  book: (id: number, tickets: number) =>
    request<Booking>(`/api/events/${id}/book`, { method: 'POST', body: { tickets } }),
  myBookings: () => request<Booking[]>('/api/bookings/me'),
  booking: (id: number) => request<Booking>(`/api/bookings/${id}`),
  cancelBooking: (id: number) => request<Booking>(`/api/bookings/${id}/cancel`, { method: 'POST' }),
}
