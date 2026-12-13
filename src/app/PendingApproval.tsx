import { Clock } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { session } from '../api/client'
import { useAuth, useCurrentUser } from '../auth/context'
import { awaitingApproval } from './navigation'

/** How often the page asks whether the company has been approved meanwhile. */
const checkEveryMs = 60_000

/**
 * The home page of a company that awaits approval: what happens next, what the user can set up
 * meanwhile, and a status check.
 *
 * The company's status travels in the access token, so an approval only shows once the token is
 * renewed. Checking renews it through the refresh cookie (the same call that restores a session on
 * reload), which also returns the fresh profile: once the company is active, the menu and the real
 * home page appear without signing in again. A rejected company's session ends on that refresh,
 * which signs the user out.
 */
export function PendingApproval() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const { profileUpdated } = useAuth()
  const [checking, setChecking] = useState(false)
  const [checkedOnce, setCheckedOnce] = useState(false)

  const check = useCallback(async () => {
    setChecking(true)
    try {
      const renewed = await session.refresh()
      if (renewed !== null) profileUpdated(renewed.user)
    } finally {
      setChecking(false)
    }
  }, [profileUpdated])

  useEffect(() => {
    const timer = window.setInterval(() => void check(), checkEveryMs)
    return () => window.clearInterval(timer)
  }, [check])

  return (
    <section className="data-page pending-approval">
      <div className="card panel">
        <h1>
          <Clock size={22} aria-hidden /> {t('pending.title')}
        </h1>
        <p>{t('pending.text', { company: user.company.name })}</p>
        {!user.emailVerified && <p>{t('pending.verifyEmail', { email: user.email })}</p>}
        <p>{t('pending.meanwhile')}</p>
        <div className="pending-actions">
          <Link to="/company" className="button">
            {t('pending.companySettings')}
          </Link>
          <button
            type="button"
            className="button button-secondary"
            disabled={checking}
            onClick={() => {
              setCheckedOnce(true)
              void check()
            }}
          >
            {checking ? t('pending.checking') : t('pending.checkAgain')}
          </button>
        </div>
        {checkedOnce && !checking && awaitingApproval(user) && (
          <p className="muted" role="status">
            {t('pending.stillPending')}
          </p>
        )}
      </div>
    </section>
  )
}
