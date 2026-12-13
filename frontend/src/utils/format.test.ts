import { describe, expect, it } from 'vitest'
import { fromLocalInput, formatMoney, hasActiveFilters, multiplyMoney, normalizePrice, toLocalInput, EMPTY_FILTERS } from './format'

describe('multiplyMoney', () => {
  it('multiplies exactly without float drift', () => {
    expect(multiplyMoney('19.99', 3)).toBe('59.97')
    expect(multiplyMoney('0.29', 100)).toBe('29.00')
    expect(multiplyMoney('25.00', 3)).toBe('75.00')
    expect(multiplyMoney('0.05', 1)).toBe('0.05')
  })
  it('handles whole-number amounts', () => {
    expect(multiplyMoney('25', 2)).toBe('50.00')
  })
})

describe('normalizePrice', () => {
  it('pads to two decimals', () => {
    expect(normalizePrice('25')).toBe('25.00')
    expect(normalizePrice('19.9')).toBe('19.90')
    expect(normalizePrice(' 5.25 ')).toBe('5.25')
  })
})

describe('formatMoney', () => {
  it('formats a decimal string as currency', () => {
    expect(formatMoney('25.00')).toMatch(/25\.00/)
  })
})

describe('hasActiveFilters', () => {
  it('is false for empty filters and true once any is set', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, q: 'jazz' })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, q: '   ' })).toBe(false)
  })
})

describe('datetime-local helpers', () => {
  it('round-trips a local datetime through ISO UTC', () => {
    expect(toLocalInput(fromLocalInput('2026-12-20T18:30'))).toBe('2026-12-20T18:30')
  })
})
