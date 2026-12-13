import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_FILTERS } from '../utils/format'
import { ApiError, api, eventQueryParams, messageFrom, setAccessToken, setSessionExpiredHandler } from './client'

describe('messageFrom', () => {
  it('uses a string detail as is', () => {
    expect(messageFrom({ detail: 'Only 2 seat(s) left' }, 'x')).toBe('Only 2 seat(s) left')
  })
  it('flattens FastAPI validation errors', () => {
    const body = { detail: [{ loc: ['body', 'tickets'], msg: 'Input should be a valid integer' }] }
    expect(messageFrom(body, 'x')).toBe('tickets: Input should be a valid integer')
  })
  it('falls back when there is no detail', () => {
    expect(messageFrom(null, 'fallback')).toBe('fallback')
  })
})

describe('eventQueryParams', () => {
  const base = { ...EMPTY_FILTERS, page: 1, pageSize: 12 }
  it('sends only filled values plus paging', () => {
    expect(eventQueryParams({ ...base, q: ' jazz ' })).toMatchObject({ q: 'jazz', page: '1', page_size: '12' })
    expect(eventQueryParams(base).venue).toBeUndefined()
  })
  it('keeps prices as decimal strings and drops invalid ones', () => {
    const query = eventQueryParams({ ...base, priceMin: '10', priceMax: '25.50' })
    expect(query).toMatchObject({ price_min: '10', price_max: '25.50' })
    expect(eventQueryParams({ ...base, priceMin: 'abc' }).price_min).toBeUndefined()
  })
  it('turns date filters into ISO datetimes covering whole days', () => {
    const query = eventQueryParams({ ...base, dateFrom: '2026-12-20', dateTo: '2026-12-21' })
    expect(new Date(query.date_from!).getTime()).toBeLessThan(new Date(query.date_to!).getTime())
  })
})

describe('request / silent refresh', () => {
  const fetchMock = vi.fn()
  const json = (status: number, body: unknown) =>
    Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

  beforeEach(() => { vi.stubGlobal('fetch', fetchMock); setAccessToken('old-token') })
  afterEach(() => { fetchMock.mockReset(); vi.unstubAllGlobals(); setAccessToken(null) })

  it('sends the in-memory token as a Bearer header and includes cookies', async () => {
    fetchMock.mockReturnValueOnce(json(200, []))
    await api.myBookings()
    const [, init] = fetchMock.mock.calls[0]
    expect(init.headers.Authorization).toBe('Bearer old-token')
    expect(init.credentials).toBe('include')
  })

  it('refreshes once on 401 and replays the request with the new token', async () => {
    fetchMock
      .mockReturnValueOnce(json(401, { detail: 'expired' }))
      .mockReturnValueOnce(json(200, { access_token: 'new-token', token_type: 'bearer', user: { id: 1 } }))
      .mockReturnValueOnce(json(200, []))
    await expect(api.myBookings()).resolves.toEqual([])
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh')
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer new-token')
  })

  it('signals session expiry when the refresh fails', async () => {
    const expired = vi.fn()
    setSessionExpiredHandler(expired)
    fetchMock
      .mockReturnValueOnce(json(401, { detail: 'expired' }))
      .mockReturnValueOnce(json(401, { detail: 'no refresh' }))
    await expect(api.myBookings()).rejects.toBeInstanceOf(ApiError)
    expect(expired).toHaveBeenCalled()
  })

  it('does not try to refresh when logging in with bad credentials', async () => {
    fetchMock.mockReturnValueOnce(json(401, { detail: 'Invalid email or password' }))
    await expect(api.login('a@b.co', 'wrongpass')).rejects.toThrow('Invalid email or password')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
