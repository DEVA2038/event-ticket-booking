export type Role = 'user' | 'admin'
export interface User { id: number; email: string; name: string; role: Role }
export interface TokenResponse { access_token: string; token_type: string; user: User }

/** Money is a Decimal string from the API, e.g. "25.00". Never parse it into a float for arithmetic. */
export type Money = string

export interface EventItem {
  id: number
  event_code: string
  name: string
  description: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: Money
  total_seats: number
  available_seats: number
  has_started: boolean
  sold_out: boolean
  created_at: string
  updated_at: string
}

export interface EventPage {
  items: EventItem[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface EventPayload {
  event_code: string
  name: string
  description: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: Money
  total_seats?: number
}

export interface Booking {
  id: number
  event_id: number
  ticket_quantity: number
  price_per_ticket: Money
  total_price: Money
  status: 'confirmed' | 'cancelled'
  booked_at: string
  cancelled_at: string | null
  can_cancel: boolean
  event: Pick<EventItem, 'id' | 'event_code' | 'name' | 'venue' | 'category' | 'event_datetime'>
}

/** Filters as the user types them (prices as decimal text, dates as YYYY-MM-DD). */
export interface EventFilters {
  q: string
  venue: string
  category: string
  dateFrom: string
  dateTo: string
  priceMin: string
  priceMax: string
}

export interface EventQuery extends EventFilters {
  page: number
  pageSize: number
  includePast?: boolean
}
