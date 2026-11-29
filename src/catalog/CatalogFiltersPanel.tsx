import { BadgeCheck, SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Language } from '../i18n'
import { localizedName } from '../lib/localized'
import type { CatalogFilters } from './filters'
import { useCatalogBrands, useCatalogCategories, type CatalogDistributor, type CategoryNode } from './queries'

interface Props {
  /** The element id, for the button that shows and hides the panel on narrow screens. */
  id: string
  /** Whether the panel is shown on narrow screens; on wide screens it always is. */
  open: boolean
  filters: CatalogFilters
  distributors: readonly CatalogDistributor[]
  onChange(change: Partial<CatalogFilters>): void
}

/**
 * The filter sidebar: stock, category, distributor, brand.
 *
 * The API filters on one category, distributor and brand at a time, so each group is a radio
 * group with "all" first, not the design's checkboxes. Filters the API does not offer (price
 * range, minimum order) are left out rather than faked on one page of results.
 */
export function CatalogFiltersPanel({ id, open, filters, distributors, onChange }: Props) {
  const { t } = useTranslation()
  const categories = useCatalogCategories()
  const brands = useCatalogBrands()
  const anyFilter = filters.inStock || filters.categoryId || filters.distributorId || filters.brandId

  return (
    <aside id={id} className={open ? 'card filters open' : 'card filters'} aria-label={t('catalog.filters.title')}>
      <div className="filters-head">
        <h2 className="caps">
          <SlidersHorizontal size={18} aria-hidden />
          {t('catalog.filters.title')}
        </h2>
        {anyFilter && (
          <button
            type="button"
            className="link-button"
            onClick={() => onChange({ inStock: false, categoryId: null, distributorId: null, brandId: null })}
          >
            {t('common.clear')}
          </button>
        )}
      </div>

      <label className="filter-toggle">
        {t('catalog.filters.inStock')}
        <input type="checkbox" checked={filters.inStock} onChange={(event) => onChange({ inStock: event.target.checked })} />
      </label>

      <fieldset>
        <legend className="caps">{t('catalog.filters.category')}</legend>
        <Option group="category" checked={filters.categoryId === null} onSelect={() => onChange({ categoryId: null })}>
          {t('catalog.filters.all')}
        </Option>
        {(categories.data ?? []).map((category) => (
          <CategoryOptions key={category.id} node={category} selected={filters.categoryId} onSelect={(id) => onChange({ categoryId: id })} />
        ))}
      </fieldset>

      {distributors.length > 0 && (
        <fieldset>
          <legend className="caps">{t('catalog.filters.distributor')}</legend>
          <Option group="distributor" checked={filters.distributorId === null} onSelect={() => onChange({ distributorId: null })}>
            {t('catalog.filters.all')}
          </Option>
          {distributors.map((distributor) => (
            <Option
              key={distributor.id}
              group="distributor"
              checked={filters.distributorId === distributor.id}
              onSelect={() => onChange({ distributorId: distributor.id })}
            >
              <span>{distributor.name}</span>
              <BadgeCheck size={15} className="verified" aria-hidden />
            </Option>
          ))}
        </fieldset>
      )}

      {(brands.data?.length ?? 0) > 0 && (
        <fieldset>
          <legend className="caps">{t('catalog.filters.brand')}</legend>
          <div className="filter-list">
            <Option group="brand" checked={filters.brandId === null} onSelect={() => onChange({ brandId: null })}>
              {t('catalog.filters.all')}
            </Option>
            {brands.data?.map((brand) => (
              <Option key={brand.id} group="brand" checked={filters.brandId === brand.id} onSelect={() => onChange({ brandId: brand.id })}>
                {brand.name}
              </Option>
            ))}
          </div>
        </fieldset>
      )}
    </aside>
  )
}

/** A category and, indented below it, its subcategories. */
function CategoryOptions({ node, selected, onSelect, depth = 0 }: {
  node: CategoryNode
  selected: string | null
  onSelect(id: string): void
  depth?: number
}) {
  const { i18n } = useTranslation()
  const language = (i18n.resolvedLanguage ?? 'ka') as Language
  return (
    <>
      <Option group="category" checked={selected === node.id} onSelect={() => onSelect(node.id)} child={depth > 0}>
        {localizedName(language, node.name, node.nameEn)}
      </Option>
      {node.children.map((child) => (
        <CategoryOptions key={child.id} node={child} selected={selected} onSelect={onSelect} depth={depth + 1} />
      ))}
    </>
  )
}

function Option({ group, checked, onSelect, child = false, children }: {
  group: string
  checked: boolean
  onSelect(): void
  child?: boolean
  children: ReactNode
}) {
  return (
    <label className={child ? 'filter-option child' : 'filter-option'}>
      <input type="radio" name={group} checked={checked} onChange={onSelect} />
      {children}
    </label>
  )
}
