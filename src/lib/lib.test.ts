import { describe, expect, it } from 'vitest'
import { sumDecimals } from './decimal'
import { localizedName } from './localized'
import { pageItems } from './paging'

describe('sumDecimals', () => {
  it('adds exactly, where floating point would not', () => {
    expect(0.1 + 0.2).not.toBe(0.3)
    expect(sumDecimals(['0.10', '0.20'])).toBe('0.3000')
    expect(sumDecimals(['1219.42', '4820.0000', '0.58'])).toBe('6040.0000')
  })

  it('handles empty lists, whole numbers, negatives and the API\'s four decimal places', () => {
    expect(sumDecimals([])).toBe('0.0000')
    expect(sumDecimals(['12', '3.5'])).toBe('15.5000')
    expect(sumDecimals(['-5.25', '2'])).toBe('-3.2500')
    expect(sumDecimals(['4.0850', '0.0001'])).toBe('4.0851')
  })

  it('refuses values it cannot add exactly', () => {
    expect(() => sumDecimals(['1e3'])).toThrow(RangeError)
    expect(() => sumDecimals(['0.00001'])).toThrow(RangeError)
    expect(sumDecimals(['1.250000'])).toBe('1.2500')   // trailing zeros lose nothing
  })
})

describe('pageItems', () => {
  it('lists every page when there are few', () => {
    expect(pageItems(1, 1)).toEqual([1])
    expect(pageItems(2, 5)).toEqual([1, 2, 3, 4, 5])
    expect(pageItems(1, 0)).toEqual([])
  })

  it('keeps the first, last and neighbouring pages, with gaps between', () => {
    expect(pageItems(1, 23)).toEqual([1, 2, 3, 4, 'gap', 23])
    expect(pageItems(12, 23)).toEqual([1, 'gap', 11, 12, 13, 'gap', 23])
    expect(pageItems(23, 23)).toEqual([1, 'gap', 20, 21, 22, 23])
  })

  it('shows a lone page instead of a gap that would hide just one', () => {
    expect(pageItems(4, 23)).toEqual([1, 2, 3, 4, 5, 'gap', 23])
  })

  it('clamps a page outside the range', () => {
    expect(pageItems(99, 3)).toEqual([1, 2, 3])
  })
})

describe('localizedName', () => {
  it('uses the English name in English when there is one, and Georgian otherwise', () => {
    expect(localizedName('en', 'წყალი', 'Water')).toBe('Water')
    expect(localizedName('ka', 'წყალი', 'Water')).toBe('წყალი')
    expect(localizedName('en', 'წყალი', null)).toBe('წყალი')
    expect(localizedName('en', 'წყალი', '')).toBe('წყალი')
  })
})
