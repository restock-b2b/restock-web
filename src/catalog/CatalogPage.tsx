import { Filter, Percent, ShieldCheck, SlidersHorizontal, Wallet, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Pagination } from '../components/ui'
import type { Language } from '../i18n'
import { formatMoney, formatQuantity } from '../lib/format'
import { localizedName } from '../lib/localized'
import { CatalogFiltersPanel } from './CatalogFiltersPanel'
import { pageSizes, readFilters, sortOrders, toProductQuery, writeFilters, type CatalogFilters, type SortOrder } from './filters'
import { ProductCard } from './ProductCard'
import {
  findCategory,
  useCatalogBrands,
  useCatalogCategories,
  useCatalogDistributors,
  useCatalogProducts,
  type CatalogDistributor,
} from './queries'
import { SelectValue } from '../components/SelectValue'

/**
 * The wholesale catalog: the products of the shop's partner distributors, priced for the shop.
 * Every filter lives in the address (see `filters.ts`), so the browser's back button undoes a
 * filter and a filtered view can be shared.
 */
export function CatalogPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const products = useCatalogProducts(toProductQuery(filters))
  const distributors = useCatalogDistributors()

  const update = (change: Partial<CatalogFilters>) => setParams(writeFilters(filters, change))
  const hrefFor = (change: Partial<CatalogFilters>) => `?${writeFilters(filters, change).toString()}`
  const selectedDistributor = distributors.data?.find((d) => d.id === filters.distributorId)
  // On phones the filters fold away behind a button, so the products come first.
  const [filtersOpen, setFiltersOpen] = useState(false)

  return (
    <div className="catalog">
      <section className="card catalog-head">
        <div>
          <h1>
            {t('catalog.title')}
            <span className="badge badge-green">B2B</span>
          </h1>
          <p>
            {products.data ? `${t('catalog.resultCount', { count: products.data.total })} · ` : ''}
            {t('catalog.subtitle')}
          </p>
        </div>
        <button
          type="button"
          className="button button-secondary filters-toggle"
          aria-expanded={filtersOpen}
          aria-controls="catalog-filters"
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          <SlidersHorizontal size={18} aria-hidden />
          {t('catalog.filters.title')}
        </button>
        <label className="catalog-sort">
          {t('catalog.sort.label')}
          <select className="select" value={filters.sort} onChange={(event) => update({ sort: event.target.value as SortOrder })}><SelectValue />
            {sortOrders.map((order) => (
              <option key={order} value={order}>
                {t(`catalog.sort.${order}`)}
              </option>
            ))}
          </select>
        </label>
      </section>

      <ActiveFilters filters={filters} onChange={update} />

      <div className="catalog-layout">
        <CatalogFiltersPanel id="catalog-filters" open={filtersOpen} filters={filters} distributors={distributors.data ?? []} onChange={update} />

        <section aria-live="polite" aria-busy={products.isFetching}>
          {selectedDistributor && <TermsBanner distributor={selectedDistributor} />}

          {products.isPending ? (
            <p className="page-status">{t('common.loading')}</p>
          ) : products.isError ? (
            <p className="page-status" role="alert">
              {t('catalog.loadFailed')}
            </p>
          ) : products.data.items.length === 0 ? (
            <div className="card empty-state">
              <p>{distributors.data?.length === 0 ? t('home.noPartners') : t('catalog.empty')}</p>
              {params.size > 0 && (
                <Link className="button button-secondary" to="/catalog">
                  {t('common.clearAll')}
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="product-grid">
                {products.data.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              <p className="vat-note">{t('catalog.vatNote')}</p>
              <div className="card catalog-footer">
                <span>
                  {t('catalog.showing', {
                    from: (products.data.page - 1) * products.data.pageSize + 1,
                    to: (products.data.page - 1) * products.data.pageSize + products.data.items.length,
                    total: products.data.total,
                  })}
                </span>
                <Pagination page={products.data.page} totalPages={products.data.totalPages} hrefFor={(page) => hrefFor({ page })} />
                <span className="page-size">
                  {t('catalog.pageSize')}
                  <span className="segmented">
                    {pageSizes.map((size) => (
                      <Link key={size} to={hrefFor({ pageSize: size })} aria-current={size === filters.pageSize}>
                        {size}
                      </Link>
                    ))}
                  </span>
                </span>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

/** One removable chip per active filter, and "clear all". */
function ActiveFilters({ filters, onChange }: { filters: CatalogFilters; onChange(change: Partial<CatalogFilters>): void }) {
  const { t, i18n } = useTranslation()
  const language = (i18n.resolvedLanguage ?? 'ka') as Language
  const categories = useCatalogCategories()
  const distributors = useCatalogDistributors()
  const brands = useCatalogBrands()

  const chips: { key: string; label: string; clear: Partial<CatalogFilters> }[] = []
  if (filters.q) chips.push({ key: 'q', label: t('catalog.filters.search', { q: filters.q }), clear: { q: '' } })
  if (filters.inStock) chips.push({ key: 'stock', label: t('catalog.filters.inStock'), clear: { inStock: false } })
  if (filters.categoryId) {
    const category = findCategory(categories.data ?? [], filters.categoryId)
    if (category) chips.push({ key: 'category', label: localizedName(language, category.name, category.nameEn), clear: { categoryId: null } })
  }
  if (filters.distributorId) {
    const distributor = distributors.data?.find((d) => d.id === filters.distributorId)
    if (distributor) chips.push({ key: 'distributor', label: distributor.name, clear: { distributorId: null } })
  }
  if (filters.brandId) {
    const brand = brands.data?.find((b) => b.id === filters.brandId)
    if (brand) chips.push({ key: 'brand', label: brand.name, clear: { brandId: null } })
  }
  if (chips.length === 0) return null

  return (
    <div className="active-filters">
      <Filter size={16} aria-hidden />
      <span>{t('catalog.filters.active')}</span>
      {chips.map((chip) => (
        <span key={chip.key} className="chip">
          {chip.label}
          <button type="button" aria-label={t('catalog.filters.remove', { name: chip.label })} onClick={() => onChange(chip.clear)}>
            <X size={14} aria-hidden />
          </button>
        </span>
      ))}
      <button
        type="button"
        className="link-button"
        onClick={() => onChange({ q: '', inStock: false, categoryId: null, distributorId: null, brandId: null })}
      >
        {t('common.clearAll')}
      </button>
    </div>
  )
}

/** The shop's agreed terms with the distributor it filtered on: the design's promotion banner, with real data. */
function TermsBanner({ distributor }: { distributor: CatalogDistributor }) {
  const { t } = useTranslation()
  const discount = Number(distributor.discountPercent)
  return (
    <section className="terms-banner">
      <div>
        <h2>{t('catalog.terms.title', { name: distributor.name })}</h2>
        <ul>
          <li>
            <Percent size={16} aria-hidden />
            {discount > 0 ? t('catalog.terms.discount', { percent: formatQuantity(distributor.discountPercent) }) : t('catalog.terms.noDiscount')}
          </li>
          <li>
            <ShieldCheck size={16} aria-hidden />
            {distributor.paymentTermDays > 0
              ? t('catalog.terms.paymentDays', { days: distributor.paymentTermDays })
              : t('catalog.terms.paymentOnDelivery')}
          </li>
          {distributor.paymentTermDays > 0 && (
            <li>
              <Wallet size={16} aria-hidden />
              {t('catalog.terms.creditLimit', { amount: formatMoney(distributor.creditLimit) })}
            </li>
          )}
        </ul>
      </div>
    </section>
  )
}
