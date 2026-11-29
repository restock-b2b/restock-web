import type { ReactNode } from 'react'
import { useCurrentUser } from '../auth/context'
import { NotFoundPage } from '../pages/NotFoundPage'
import { canOpen, type NavItem } from './navigation'

/**
 * Renders a page only for users its menu entry is meant for; others get "page not found", as for
 * an address that does not exist. The API enforces the same rules, so this only avoids a page
 * that would load nothing but errors.
 */
export function RequirePage({ item, children }: { item: NavItem; children: ReactNode }) {
  const user = useCurrentUser()
  return canOpen(user, item) ? children : <NotFoundPage />
}
