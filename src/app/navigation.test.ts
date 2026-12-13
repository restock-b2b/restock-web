import { describe, expect, it } from 'vitest'
import type { UserProfile } from '../auth/context'
import { awaitingApproval, canOpen, canShop, menu, navItem } from './navigation'

function user(type: UserProfile['company']['type'], permissions: string[]): UserProfile {
  return { permissions, company: { type } } as UserProfile
}

const tabs = (u: UserProfile) => menu(u, 'tabs').map((item) => item.key)
const settings = (u: UserProfile) => menu(u, 'account').map((item) => item.key)

describe('the menu per role', () => {
  it('gives a shop its catalog, cart, orders and partners', () => {
    const shop = user('retailer', ['products.read', 'prices.read', 'inventory.read', 'orders.create', 'orders.read.own', 'partners.request'])
    expect(tabs(shop)).toEqual(['home', 'catalog', 'cart', 'orders', 'partners', 'reports'])
    expect(settings(shop)).toEqual(['account', 'company'])
    expect(canShop(shop)).toBe(true)
  })

  it('gives a distributor its stock pages, not the catalog, even with the same read permissions', () => {
    const distributor = user('distributor', [
      'products.read', 'prices.read', 'inventory.read', 'orders.read.own', 'waybills.create', 'partners.approve',
    ])
    expect(tabs(distributor)).toEqual(['home', 'orders', 'products', 'inventory', 'priceLists', 'waybills', 'partners', 'reports'])
    expect(canShop(distributor)).toBe(false)
  })

  it('opens a page that lists several permissions with any one of them', () => {
    const partners = navItem('partners')
    expect(canOpen(user('distributor', ['partners.approve']), partners)).toBe(true)
    expect(canOpen(user('retailer', ['partners.request']), partners)).toBe(true)
    expect(canOpen(user('retailer', []), partners)).toBe(false)
  })

  it('lists the settings pages a company administrator manages in the account menu', () => {
    const admin = user('distributor', ['users.manage', 'integrations.manage', 'audit.read', 'company.manage'])
    expect(settings(admin)).toEqual(['account', 'company', 'staff', 'integrations', 'audit'])
    expect(settings(user('retailer', ['users.manage', 'integrations.manage']))).toEqual(['account', 'company', 'staff'])
  })

  it('gives the platform administrator the companies page only', () => {
    expect(tabs(user('platform', ['companies.approve', 'products.read']))).toEqual(['home', 'companies'])
  })
})

describe('a company awaiting approval', () => {
  const pendingShop = {
    permissions: ['products.read', 'orders.create', 'orders.read.own', 'partners.request', 'users.manage', 'company.manage'],
    company: { type: 'retailer', status: 'pending' },
  } as UserProfile

  it('keeps its settings but none of the trading tabs, which the API refuses until approval', () => {
    expect(tabs(pendingShop)).toEqual(['home'])
    expect(settings(pendingShop)).toEqual(['account', 'company', 'staff'])
    expect(canShop(pendingShop)).toBe(false)
    expect(awaitingApproval(pendingShop)).toBe(true)
  })

  it('gets the tabs back once active', () => {
    const active = { ...pendingShop, company: { ...pendingShop.company, status: 'active' } } as UserProfile
    expect(tabs(active)).toEqual(['home', 'catalog', 'cart', 'orders', 'partners', 'reports'])
    expect(awaitingApproval(active)).toBe(false)
  })
})
