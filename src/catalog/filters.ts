import type { ProductQuery } from './queries'

/** The sort orders `GET /catalog/products` accepts. */
export const sortOrders = ['name', 'name_desc', 'newest'] as const
export type SortOrder = (typeof sortOrders)[number]

/** The page sizes offered under the grid; they divide evenly into rows of 2, 3, 4 and 6. */
export const pageSizes = [24, 48, 96] as const

/**
 * The catalog's filters as kept in the page address, so that a filtered view can be bookmarked,
 * shared and restored with back/forward. Short parameter names keep the address readable:
 * `/catalog?category=…&brand=…&stock=1&sort=newest&page=2`.
 */
export interface CatalogFilters {
  q: string
  categoryId: string | null
  distributorId: string | null
  brandId: string | null
  inStock: boolean
  sort: SortOrder
  page: number
  pageSize: number
}

const param = {
  q: 'q',
  categoryId: 'category',
  distributorId: 'distributor',
  brandId: 'brand',
  inStock: 'stock',
  sort: 'sort',
  page: 'page',
  pageSize: 'size',
} as const satisfies Record<keyof CatalogFilters, string>

/** Reads the filters from the address, ignoring values the page would not offer. */
export function readFilters(params: URLSearchParams): CatalogFilters {
  const sort = params.get(param.sort)
  const page = Number(params.get(param.page))
  const size = Number(params.get(param.pageSize))
  return {
    q: params.get(param.q)?.trim() ?? '',
    categoryId: params.get(param.categoryId) || null,
    distributorId: params.get(param.distributorId) || null,
    brandId: params.get(param.brandId) || null,
    inStock: params.get(param.inStock) === '1',
    sort: sortOrders.includes(sort as SortOrder) ? (sort as SortOrder) : 'name',
    page: Number.isInteger(page) && page > 1 ? page : 1,
    pageSize: (pageSizes as readonly number[]).includes(size) ? size : pageSizes[0],
  }
}

/**
 * The address for `filters` with `change` applied. Defaults are left out of the address. Any
 * change other than the page itself goes back to page 1, since the old page may no longer exist.
 */
export function writeFilters(filters: CatalogFilters, change: Partial<CatalogFilters>): URLSearchParams {
  const next: CatalogFilters = { ...filters, ...change }
  if (!('page' in change)) next.page = 1

  const params = new URLSearchParams()
  if (next.q) params.set(param.q, next.q)
  if (next.categoryId) params.set(param.categoryId, next.categoryId)
  if (next.distributorId) params.set(param.distributorId, next.distributorId)
  if (next.brandId) params.set(param.brandId, next.brandId)
  if (next.inStock) params.set(param.inStock, '1')
  if (next.sort !== 'name') params.set(param.sort, next.sort)
  if (next.page > 1) params.set(param.page, String(next.page))
  if (next.pageSize !== pageSizes[0]) params.set(param.pageSize, String(next.pageSize))
  return params
}

/** The API query for `filters`. */
export function toProductQuery(filters: CatalogFilters): ProductQuery {
  return {
    q: filters.q || undefined,
    categoryId: filters.categoryId ?? undefined,
    distributorId: filters.distributorId ?? undefined,
    brandId: filters.brandId ?? undefined,
    inStock: filters.inStock || undefined,
    sort: filters.sort,
    page: filters.page,
    pageSize: filters.pageSize,
  }
}
