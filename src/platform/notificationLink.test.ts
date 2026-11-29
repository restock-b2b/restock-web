import { describe, expect, it } from 'vitest'
import { notificationLink } from './notificationLink'

describe('notificationLink', () => {
  it('opens the order, partnership, sync run or company the notification is about', () => {
    expect(notificationLink({ payload: { orderId: 'o1', status: 'confirmed' } })).toBe('/orders/o1')
    expect(notificationLink({ payload: { partnershipId: 'p1', distributorId: 'd1' } })).toBe('/partners')
    expect(notificationLink({ payload: { runId: 'r1' } })).toBe('/integrations')
    expect(notificationLink({ payload: { companyId: 'c1' } })).toBe('/company')
  })

  it('has no link without a known id', () => {
    expect(notificationLink({ payload: null })).toBeNull()
    expect(notificationLink({ payload: { orderId: 42 } })).toBeNull()
  })
})
