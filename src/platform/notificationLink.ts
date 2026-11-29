import type { components } from '../api/schema'

type Notification = components['schemas']['NotificationDto']

/**
 * The page a notification is about, from the ids the API puts in its payload. Titles and bodies
 * are already written in the user's language by the API; only the link is worked out here.
 */
export function notificationLink(notification: Pick<Notification, 'payload'>): string | null {
  const payload = (notification.payload ?? {}) as Record<string, unknown>
  if (typeof payload.orderId === 'string') return `/orders/${payload.orderId}`
  if (typeof payload.partnershipId === 'string') return '/partners'
  if (typeof payload.runId === 'string') return '/integrations'
  if (typeof payload.companyId === 'string') return '/company'
  return null
}
