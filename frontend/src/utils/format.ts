import type { EventFilters, Money } from '../types'

const CURRENCY = import.meta.env.VITE_CURRENCY ?? 'USD'

export const EMPTY_FILTERS: EventFilters = {
  q: '', venue: '', category: '', dateFrom: '', dateTo: '', priceMin: '', priceMax: '',
}

const FILTER_KEYS = Object.keys(EMPTY_FILTERS) as (keyof EventFilters)[]

/** Looks only at the filter fields, so it is safe to pass a query that also carries page/pageSize. */
export const hasActiveFilters = (f: EventFilters) => FILTER_KEYS.some((key) => f[key].trim() !== '')

/** Display only. Values come from the server as exact decimal strings. */
export function formatMoney(amount: Money): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: CURRENCY }).format(Number(amount))
}

/**
 * Exact "price x quantity" without floats: works in integer cents.
 * Used only for the live preview in the booking panel; the server computes the real total.
 */
export function multiplyMoney(amount: Money, quantity: number): Money {
  const [whole, frac = ''] = amount.split('.')
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0').slice(0, 2))
  const total = cents * quantity
  return `${Math.floor(total / 100)}.${String(total % 100).padStart(2, '0')}`
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** ISO (UTC) -> value for <input type="datetime-local"> in the viewer's timezone. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** <input type="datetime-local"> value -> ISO UTC string. */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString()
}

/** "25" -> "25.00" so the form always sends a canonical decimal string. */
export function normalizePrice(value: string): Money {
  const [whole, frac = ''] = value.trim().split('.')
  return `${whole}.${frac.padEnd(2, '0')}`
}
