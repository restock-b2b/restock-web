import { describe, expect, it } from 'vitest'
import { readFilters, toProductQuery, writeFilters } from './filters'

const read = (query: string) => readFilters(new URLSearchParams(query))

describe('catalog filters in the address', () => {
  it('default to the first page of everything, by name', () => {
    expect(read('')).toEqual({
      q: '', categoryId: null, distributorId: null, brandId: null, inStock: false, sort: 'name', page: 1, pageSize: 24,
    })
  })

  it('round-trip through the address', () => {
    const query = 'q=ყავა&category=c1&distributor=d1&brand=b1&stock=1&sort=newest&page=3&size=48'
    const filters = read(query)
    expect(filters).toEqual({
      q: 'ყავა', categoryId: 'c1', distributorId: 'd1', brandId: 'b1', inStock: true, sort: 'newest', page: 3, pageSize: 48,
    })
    expect(read(writeFilters(filters, { page: 3 }).toString())).toEqual(filters)
  })

  it('ignore values the page does not offer', () => {
    expect(read('sort=price&page=-2&size=1000&stock=yes')).toMatchObject({ sort: 'name', page: 1, pageSize: 24, inStock: false })
    expect(read('page=2.5').page).toBe(1)
  })

  it('go back to page 1 when anything but the page changes', () => {
    const onPage4 = read('page=4')
    expect(writeFilters(onPage4, { brandId: 'b1' }).get('page')).toBeNull()
    expect(writeFilters(onPage4, { page: 5 }).get('page')).toBe('5')
  })

  it('leave defaults out of the address', () => {
    expect(writeFilters(read('category=c1&sort=newest'), { categoryId: null, sort: 'name' }).toString()).toBe('')
  })

  it('become the API query, without empty values', () => {
    expect(toProductQuery(read('stock=1'))).toEqual({
      q: undefined, categoryId: undefined, distributorId: undefined, brandId: undefined,
      inStock: true, sort: 'name', page: 1, pageSize: 24,
    })
  })
})
