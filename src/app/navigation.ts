import type { components } from '../api/schema'
import type { UserProfile } from '../auth/context'
import type { Messages } from '../i18n/ka'

type CompanyType = components['schemas']['CompanyType']

/** A top-level page and who may see it. The menu and the route guards both read this list. */
export interface NavItem {
  path: string
  /** The page's name: a key under `nav` in the translations. */
  key: keyof Messages['nav']
  /**
   * The permission the page's main endpoint requires (see the `[HasPermission]` on its controller).
   * With several, any one of them is enough: the partners page serves both sides of a partnership.
   */
  permission?: string | readonly string[]
  /**
   * Company types the page is meant for. Needed where a permission alone is not enough: retailers
   * also hold `products.read` and `inventory.read`, which serve them the catalog, not stock management.
   */
  companyTypes?: CompanyType[]
  /**
   * Where the page is linked: the menu tabs (the default), the account menu under the user's
   * name (settings), or nowhere (notifications, reached from the bell).
   */
  place?: 'tabs' | 'account' | 'none'
}

const sellers: CompanyType[] = ['distributor', 'both']
const buyers: CompanyType[] = ['retailer', 'both']

export const navigation: NavItem[] = [
  { path: '/', key: 'home' },
  { path: '/catalog', key: 'catalog', permission: 'products.read', companyTypes: buyers },
  { path: '/cart', key: 'cart', permission: 'orders.create', companyTypes: buyers },
  { path: '/orders', key: 'orders', permission: 'orders.read.own', companyTypes: [...sellers, 'retailer'] },
  { path: '/products', key: 'products', permission: 'products.read', companyTypes: sellers },
  { path: '/inventory', key: 'inventory', permission: 'inventory.read', companyTypes: sellers },
  { path: '/price-lists', key: 'priceLists', permission: 'prices.read', companyTypes: sellers },
  { path: '/waybills', key: 'waybills', permission: 'waybills.create', companyTypes: sellers },
  { path: '/partners', key: 'partners', permission: ['partners.request', 'partners.approve'], companyTypes: [...sellers, 'retailer'] },
  { path: '/reports', key: 'reports', permission: 'orders.read.own', companyTypes: [...sellers, 'retailer'] },
  { path: '/admin/companies', key: 'companies', permission: 'companies.approve', companyTypes: ['platform'] },
  { path: '/notifications', key: 'notifications', place: 'none' },
  { path: '/account', key: 'account', place: 'account' },
  { path: '/company', key: 'company', place: 'account' },
  { path: '/staff', key: 'staff', permission: 'users.manage', place: 'account' },
  { path: '/integrations', key: 'integrations', permission: 'integrations.manage', companyTypes: sellers, place: 'account' },
  { path: '/audit', key: 'audit', permission: 'audit.read', place: 'account' },
]

/** The pages linked from `place` that `user` may open, in menu order. */
export function menu(user: UserProfile, place: NonNullable<NavItem['place']>): NavItem[] {
  return navigation.filter((item) => (item.place ?? 'tabs') === place && canOpen(user, item))
}

/**
 * Whether `user` buys through the catalog: a shop's staff who may place orders. The header then
 * shows the catalog search and the cart, and the home page is the shop's storefront.
 */
export function canShop(user: UserProfile): boolean {
  return navigation.filter((item) => item.key === 'catalog' || item.key === 'cart').every((item) => canOpen(user, item))
}

/** The menu entry a path belongs to, so detail pages (`/orders/123`) get the same access rule as their list. */
export function navItem(key: NavItem['key']): NavItem {
  const item = navigation.find((entry) => entry.key === key)
  if (item === undefined) throw new Error(`No menu entry "${key}".`)
  return item
}

/**
 * Whether the user's company still awaits a platform administrator's approval. Its users can sign
 * in and set up the account and company settings, but the API refuses trading (catalog, carts,
 * orders, partnerships) with 403 `company.not_active` until then.
 */
export function awaitingApproval(user: UserProfile): boolean {
  return user.company.status === 'pending'
}

/** Whether `user` may open the page. The API enforces the same rules; this only hides dead ends. */
export function canOpen(user: UserProfile, item: NavItem): boolean {
  const required = typeof item.permission === 'string' ? [item.permission] : item.permission
  const permitted = required === undefined || required.some((permission) => user.permissions.includes(permission))
  const typeMatches = item.companyTypes === undefined || item.companyTypes.includes(user.company.type)
  // The menu tabs are the trading pages; a company awaiting approval keeps only its settings and
  // the home page, which explains the wait instead (see PendingApproval).
  const companyMayUse = !awaitingApproval(user) || (item.place ?? 'tabs') !== 'tabs' || item.key === 'home'
  return permitted && typeMatches && companyMayUse
}
