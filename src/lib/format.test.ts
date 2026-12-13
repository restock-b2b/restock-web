import { describe, expect, it } from 'vitest'
import { addDays, formatDate, formatDateTime, formatMoney, formatQuantity, formatUnitPrice, todayInTbilisi } from './format'

// Intl output uses non-breaking spaces as group and currency separators; compare on plain spaces.
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('formatMoney', () => {
  it('formats the API decimal strings in Georgian style with two decimals', () => {
    // Georgian (CLDR) groups thousands only from five digits up.
    expect(plain(formatMoney('1219.42', 'ka-GE'))).toBe('1219,42 ₾')
    expect(plain(formatMoney('12345.5', 'ka-GE'))).toBe('12 345,50 ₾')
    expect(plain(formatMoney('5', 'ka-GE'))).toBe('5,00 ₾')
  })

  it('formats in English style when the language is English', () => {
    expect(plain(formatMoney('1219.42', 'en-GB'))).toBe('GEL 1,219.42')
  })

  it('returns an empty string for missing or invalid values', () => {
    expect(formatMoney(null)).toBe('')
    expect(formatMoney(undefined)).toBe('')
    expect(formatMoney('')).toBe('')
    expect(formatMoney('abc')).toBe('')
  })
})

describe('formatQuantity', () => {
  it('drops trailing zeros of the three-decimal quantities', () => {
    expect(formatQuantity('588.000', 'ka-GE')).toBe('588')
    expect(formatQuantity('12.500', 'ka-GE')).toBe('12,5')
    expect(formatQuantity('12.500', 'en-GB')).toBe('12.5')
  })
})

describe('formatDateTime', () => {
  it('shows the date day-first and the 24-hour time, in Georgian time (UTC+4)', () => {
    expect(formatDateTime('2026-03-05T10:07:00Z')).toBe('05.03.2026 14:07')
    // 20:30 UTC on 15 November is already the 16th in Tbilisi.
    expect(formatDateTime('2026-11-15T20:30:00Z')).toBe('16.11.2026 00:30')
    // And 22:00 UTC on 31 December is already the next year.
    expect(formatDateTime('2025-12-31T22:00:00Z')).toBe('01.01.2026 02:00')
  })

  it('returns an empty string for missing or invalid values', () => {
    expect(formatDateTime(null)).toBe('')
    expect(formatDateTime('not a date')).toBe('')
  })
})

describe('formatDate', () => {
  it('shows an API date day-first, like timestamps', () => {
    expect(formatDate('2026-12-19')).toBe('19.12.2026')
  })

  it('returns an empty string for missing or malformed values', () => {
    expect(formatDate(null)).toBe('')
    expect(formatDate('19.12.2026')).toBe('')
  })
})

describe('todayInTbilisi', () => {
  it('is the date in Georgia (UTC+4), not in the browser', () => {
    expect(todayInTbilisi(new Date('2026-11-29T19:59:00Z'))).toBe('2026-11-29')
    expect(todayInTbilisi(new Date('2026-11-29T20:00:00Z'))).toBe('2026-11-30')
  })
})

describe('formatUnitPrice', () => {
  it('keeps fractions of a tetri, and at least two decimals', () => {
    expect(plain(formatUnitPrice('4.0850', 'en-GB'))).toBe('GEL 4.085')
    expect(plain(formatUnitPrice('4.0851', 'en-GB'))).toBe('GEL 4.0851')
    expect(plain(formatUnitPrice('62.5000', 'en-GB'))).toBe('GEL 62.50')
  })
})

describe('addDays', () => {
  it('moves across months, years and leap days', () => {
    expect(addDays('2026-11-29', -29)).toBe('2026-10-31')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
  })
})
