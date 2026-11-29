import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

/** Any address that matches no page, or a page the user's role does not open. */
export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <section className="card empty-state">
      <h1>{t('common.notFound')}</h1>
      <Link to="/" className="button button-secondary">
        {t('nav.home')}
      </Link>
    </section>
  )
}
