import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/context'

/**
 * Renders the nested routes for a signed-in user. Otherwise sends the visitor to the sign-in page,
 * remembering where they were going so they land there after signing in.
 */
export function RequireAuth() {
  const { state } = useAuth()
  const location = useLocation()
  const { t } = useTranslation()

  if (state.status === 'loading') {
    return <p className="page-status">{t('common.loading')}</p>
  }
  if (state.status === 'signedOut') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}
