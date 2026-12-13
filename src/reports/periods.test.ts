import { describe, expect, it } from 'vitest'
import { formatPeriod, periodsBetween } from './periods'

describe('formatPeriod', () => {
  it('writes days and months with dots, day or month first', () => {
    expect(formatPeriod('2026-11-04')).toBe('04.11.2026')
    expect(formatPeriod('2026-11')).toBe('11.2026')
  })
})

describe('periodsBetween', () => {
  it('lists every day of the range, across a month end', () => {
    expect(periodsBetween('2026-10-30', '2026-11-02', 'day')).toEqual(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02'])
  })

  it('lists every month the range touches, across a year end', () => {
    expect(periodsBetween('2026-11-15', '2027-02-03', 'month')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
  })

  it('is empty when the range is reversed', () => {
    expect(periodsBetween('2026-11-02', '2026-11-01', 'day')).toEqual([])
  })
})
