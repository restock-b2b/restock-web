import { describe, expect, it } from 'vitest'
import { isWithin, isoDate, monthGrid, monthOf, shiftMonth } from './calendar'

describe('monthGrid', () => {
  it('starts weeks on Monday, with blanks before the 1st', () => {
    // 1 December 2026 is a Tuesday: one blank (Monday) first.
    const december = monthGrid({ year: 2026, month: 11 })
    expect(december.slice(0, 3)).toEqual([null, '2026-12-01', '2026-12-02'])
    expect(december.at(-1)).toBe('2026-12-31')
    expect(december).toHaveLength(1 + 31)
  })

  it('puts a month that begins on Sunday in the last column', () => {
    // 1 February 2026 is a Sunday: six blanks.
    expect(monthGrid({ year: 2026, month: 1 }).indexOf('2026-02-01')).toBe(6)
  })

  it('knows leap years', () => {
    expect(monthGrid({ year: 2028, month: 1 }).at(-1)).toBe('2028-02-29')
    expect(monthGrid({ year: 2026, month: 1 }).at(-1)).toBe('2026-02-28')
  })
})

describe('shiftMonth and monthOf', () => {
  it('crosses year boundaries both ways', () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 })
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 })
    expect(shiftMonth({ year: 2026, month: 5 }, -18)).toEqual({ year: 2024, month: 11 })
  })

  it('reads the month of a date', () => {
    expect(monthOf('2026-12-19')).toEqual({ year: 2026, month: 11 })
  })
})

describe('isoDate and isWithin', () => {
  it('rolls over out-of-range days like Date does', () => {
    expect(isoDate(2026, 11, 32)).toBe('2027-01-01')
    expect(isoDate(2026, 2, 0)).toBe('2026-02-28')
  })

  it('checks optional, inclusive bounds', () => {
    expect(isWithin('2026-12-13', '2026-12-13')).toBe(true)
    expect(isWithin('2026-12-12', '2026-12-13')).toBe(false)
    expect(isWithin('2026-12-20', undefined, '2026-12-19')).toBe(false)
    expect(isWithin('2026-12-20')).toBe(true)
  })
})
