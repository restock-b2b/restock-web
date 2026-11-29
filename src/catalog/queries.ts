import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components, paths } from '../api/schema'

type Schemas = components['schemas']

/** A product as the catalog shows it to a shop: priced for the shop, with stock. */
export type CatalogProduct = Schemas['CatalogProduct']
/** A distributor the shop is a partner of, with the shop's terms. */
export type CatalogDistributor = Schemas['CatalogDistributor']
/** A category with its subcategories. */
export type CategoryNode = Schemas['CategoryNode']

/** The query of `GET /catalog/products`: what the catalog page keeps in its URL. */
export type ProductQuery = NonNullable<paths['/api/v1/catalog/products']['get']['parameters']['query']>

/**
 * Catalog data changes rarely within a session, and the API caches it per company too, so the
 * reference lists (distributors, categories, brands) are kept for five minutes.
 */
const referenceStaleTime = 5 * 60_000

/** The distributors the shop may order from, with its discount, payment term and credit limit. */
export function useCatalogDistributors() {
  return useQuery({
    queryKey: ['catalog', 'distributors'],
    queryFn: async () => unwrap(await api.GET('/api/v1/catalog/distributors')),
    staleTime: referenceStaleTime,
  })
}

/** The active category tree. */
export function useCatalogCategories() {
  return useQuery({
    queryKey: ['catalog', 'categories'],
    queryFn: async () => unwrap(await api.GET('/api/v1/catalog/categories')),
    staleTime: referenceStaleTime,
  })
}

/** All brands (the API returns at most 200). */
export function useCatalogBrands() {
  return useQuery({
    queryKey: ['catalog', 'brands'],
    queryFn: async () => unwrap(await api.GET('/api/v1/catalog/brands')),
    staleTime: referenceStaleTime,
  })
}

/** One page of products matching `query`, keeping the previous page on screen while the next loads. */
export function useCatalogProducts(query: ProductQuery) {
  return useQuery({
    queryKey: ['catalog', 'products', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/catalog/products', { params: { query } })),
    placeholderData: keepPreviousData,
  })
}

/** The shop's open carts, one per distributor. */
export function useCarts(enabled = true) {
  return useQuery({
    queryKey: ['carts'],
    queryFn: async () => unwrap(await api.GET('/api/v1/carts')),
    enabled,
  })
}

/**
 * Adds a quantity of a product to the cart for its distributor. The API checks the minimum order,
 * the partnership and the price, and answers with the repriced cart; the cart list is refreshed.
 */
export function useAddToCart() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ product, quantity }: { product: CatalogProduct; quantity: number }) =>
      unwrap(
        await api.POST('/api/v1/carts/{distributorId}/items', {
          params: { path: { distributorId: product.distributor.id } },
          body: { productId: product.id, quantity: String(quantity) },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['carts'] }),
  })
}

/** Finds a category anywhere in the tree. */
export function findCategory(tree: readonly CategoryNode[], id: string): CategoryNode | undefined {
  for (const node of tree) {
    if (node.id === id) return node
    const child = findCategory(node.children, id)
    if (child) return child
  }
  return undefined
}

/** A distributor's cart, priced now, with its issues. */
export type Cart = Schemas['CartDto']
/** A line of a cart. */
export type CartLine = Schemas['CartLine']

/**
 * Changes the quantity of a cart line, or removes it (quantity 0). The API answers with the
 * repriced cart, which replaces that cart in the cached list, so the page updates without a refetch.
 */
export function useSetCartQuantity() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ distributorId, productId, quantity }: { distributorId: string; productId: string; quantity: number }) =>
      unwrap(
        await api.PUT('/api/v1/carts/{distributorId}/items/{productId}', {
          params: { path: { distributorId, productId } },
          body: { quantity: String(quantity) },
        }),
      ),
    onSuccess: (cart) => replaceCart(queryClient, cart),
  })
}

/** Empties a distributor's cart. */
export function useClearCart() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (distributorId: string) =>
      unwrap(await api.DELETE('/api/v1/carts/{distributorId}', { params: { path: { distributorId } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['carts'] }),
  })
}

/** The company's delivery addresses, the default one first. */
export function useAddresses() {
  return useQuery({
    queryKey: ['addresses'],
    queryFn: async () => unwrap(await api.GET('/api/v1/addresses')),
    staleTime: referenceStaleTime,
  })
}

/** What checkout needs besides the cart itself. */
export interface CheckoutInput {
  distributorId: string
  deliveryAddressId: string
  requestedDeliveryDate: string | null
  note: string | null
  /**
   * The same key for every retry of one attempt, so a retry after a lost response cannot place a
   * second order: the API answers a repeated key with the order it already placed.
   */
  idempotencyKey: string
}

/** Turns a distributor's cart into an order. Stock is reserved in the same transaction. */
export function useCheckout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ distributorId, idempotencyKey, ...body }: CheckoutInput) =>
      unwrap(
        await api.POST('/api/v1/carts/{distributorId}/checkout', {
          params: { path: { distributorId }, header: { 'Idempotency-Key': idempotencyKey } },
          body,
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['carts'] }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
        // Stock was reserved, so availability in the catalog changed.
        queryClient.invalidateQueries({ queryKey: ['catalog', 'products'] }),
      ]),
  })
}

function replaceCart(queryClient: ReturnType<typeof useQueryClient>, cart: Cart) {
  queryClient.setQueryData<Cart[]>(['carts'], (carts) =>
    carts
      ?.map((existing) => (existing.distributor.id === cart.distributor.id ? cart : existing))
      .filter((existing) => existing.lines.length > 0),
  )
}
