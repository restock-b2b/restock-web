import { ArrowRight, BadgeCheck, LayoutGrid, Info, Tag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { awaitingApproval, canShop } from '../app/navigation'
import { PendingApproval } from '../app/PendingApproval'
import { useCurrentUser } from '../auth/context'
import { ProductCard } from '../catalog/ProductCard'
import { useCatalogCategories, useCatalogDistributors, useCatalogProducts, type CatalogDistributor } from '../catalog/queries'
import type { Language } from '../i18n'
import { AdminDashboard, SellerDashboard } from '../reports/Dashboards'
import { formatQuantity } from '../lib/format'
import { localizedName } from '../lib/localized'

/**
 * The landing page after sign-in: a shop (or a company that both buys and sells) gets its
 * storefront, laid out after the design's home page; a distributor its dashboard; the platform
 * administrator the approval queue.
 */
export function HomePage() {
  const user = useCurrentUser()
  const { t } = useTranslation()
  if (awaitingApproval(user)) return <PendingApproval />
  if (canShop(user)) return <ShopHome />
  if (user.company.type === 'platform') return <AdminDashboard />
  if (user.company.type === 'distributor') return <SellerDashboard />
  return (
    <section className="data-page">
      <h1>{t('home.greeting', { name: user.firstName })}</h1>
      <p>{user.company.name}</p>
    </section>
  )
}

/**
 * The design's marketing claims (15,000+ SKUs, 0% commission…) are replaced with the shop's real
 * figures, and its sections with what the shop can act on: categories, new products, its distributors.
 */
function ShopHome() {
  const { t, i18n } = useTranslation()
  const language = (i18n.resolvedLanguage ?? 'ka') as Language
  const distributors = useCatalogDistributors()
  const categories = useCatalogCategories()
  const newest = useCatalogProducts({ sort: 'newest', page: 1, pageSize: 6 })

  const longestTerm = Math.max(0, ...(distributors.data ?? []).map((d) => d.paymentTermDays))
  const topCategories = categories.data ?? []

  return (
    <div className="home">
      <section className="hero">
        <div>
          <span className="badge badge-green badge-dot">{t('home.heroBadge')}</span>
          <h1>{t('home.heroTitle')}</h1>
          <p className="hero-text">{t('home.heroText')}</p>
          <div className="hero-actions">
            <Link to="/catalog" className="button button-primary">
              {t('home.browseCatalog')}
              <ArrowRight size={18} aria-hidden />
            </Link>
            {topCategories.slice(0, 4).map((category) => (
              <Link key={category.id} to={`/catalog?category=${category.id}`} className="pill">
                {localizedName(language, category.name, category.nameEn)}
              </Link>
            ))}
          </div>
        </div>

        <div className="hero-panel">
          <div className="hero-stats">
            <Stat value={distributors.data?.length} label={t('home.stats.distributors')} />
            <Stat value={newest.data?.total} label={t('home.stats.products')} />
            <Stat value={distributors.data ? longestTerm : undefined} label={t('home.stats.paymentDays')} />
          </div>
          <p className="hero-note">
            <span className="icon-box">
              <Tag size={22} aria-hidden />
            </span>
            {t('home.pricesNote')}
          </p>
        </div>
      </section>

      {distributors.data?.length === 0 && (
        <p className="card notice">
          <Info size={22} aria-hidden />
          {t('home.noPartners')}
        </p>
      )}

      {topCategories.length > 0 && (
        <section>
          <div className="section-head">
            <h2>{t('home.categoriesTitle')}</h2>
            <Link to="/catalog" className="arrow-link">
              {t('home.fullCatalog')}
              <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
          <div className="category-grid">
            {topCategories.map((category) => (
              <Link key={category.id} to={`/catalog?category=${category.id}`} className="card category-tile">
                <span className="icon-box">
                  <LayoutGrid size={22} aria-hidden />
                </span>
                <strong>{localizedName(language, category.name, category.nameEn)}</strong>
                {category.children.length > 0 && (
                  <span>{category.children.map((child) => localizedName(language, child.name, child.nameEn)).join(', ')}</span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      {(newest.data?.items.length ?? 0) > 0 && (
        <section>
          <div className="section-head">
            <h2>{t('home.newProductsTitle')}</h2>
            <Link to="/catalog?sort=newest" className="arrow-link">
              {t('home.fullCatalog')}
              <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
          <div className="product-grid">
            {newest.data?.items.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </section>
      )}

      {(distributors.data?.length ?? 0) > 0 && (
        <section>
          <div className="section-head">
            <div>
              <h2>{t('home.distributorsTitle')}</h2>
              <p>{t('home.distributorsSubtitle')}</p>
            </div>
          </div>
          <div className="distributor-grid">
            {distributors.data?.map((distributor) => <DistributorCard key={distributor.id} distributor={distributor} />)}
          </div>
        </section>
      )}
    </div>
  )
}

function Stat({ value, label }: { value: number | undefined; label: string }) {
  return (
    <div className="hero-stat">
      <strong>{value ?? '–'}</strong>
      <span>{label}</span>
    </div>
  )
}

function DistributorCard({ distributor }: { distributor: CatalogDistributor }) {
  const { t } = useTranslation()
  const discount = Number(distributor.discountPercent)
  return (
    <article className="card distributor-card">
      <span className="distributor-logo">
        {distributor.logoUrl ? <img src={distributor.logoUrl} alt="" /> : distributor.name.slice(0, 1)}
      </span>
      <span className="distributor-name">
        {distributor.name}
        <BadgeCheck size={16} aria-hidden />
      </span>
      <span className="distributor-terms">
        {discount > 0
          ? t('catalog.terms.discount', { percent: formatQuantity(distributor.discountPercent) })
          : t('catalog.terms.noDiscount')}
        {' · '}
        {distributor.paymentTermDays > 0
          ? t('catalog.terms.paymentDays', { days: distributor.paymentTermDays })
          : t('catalog.terms.paymentOnDelivery')}
      </span>
      <Link to={`/catalog?distributor=${distributor.id}`} className="button button-secondary">
        {t('home.viewProducts')}
        <ArrowRight size={16} aria-hidden />
      </Link>
    </article>
  )
}
