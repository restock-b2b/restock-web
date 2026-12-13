import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Package, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import { useCurrentUser } from '../auth/context'
import { LoadState, PageHeader, Pagination, StatusBadge } from '../components/ui'
import { errorMessage, type Language } from '../i18n'
import { formatQuantity } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { localizedName } from '../lib/localized'
import { columnLabels } from '../lib/columnLabels'

const pageSize = 25

/** The distributor's own products, active and inactive, with their available stock. */
export function ProductsPage() {
  const { t, i18n } = useTranslation()
  const language = (i18n.resolvedLanguage ?? 'ka') as Language
  const canWrite = useCurrentUser().permissions.includes('products.write')
  const queryClient = useQueryClient()
  const { page, values, setFilters, hrefFor } = useListParams(['q', 'all'] as const)

  const query = { page, pageSize, q: values.q || undefined, isActive: values.all ? undefined : true }
  const products = useQuery({
    queryKey: ['products', 'list', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/products', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  const setActive = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      unwrap(await api.PATCH('/api/v1/products/{id}/status', { params: { path: { id } }, body: { isActive } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
  })

  return (
    <section>
      <PageHeader
        title={t('products.title')}
        actions={
          canWrite && (
            <Link to="/products/new" className="button button-primary">
              <Plus size={18} aria-hidden />
              {t('products.new')}
            </Link>
          )
        }
      />
      <div className="toolbar">
        <input
          className="input search-input"
          type="search"
          aria-label={t('common.search')}
          placeholder={t('products.searchPlaceholder')}
          defaultValue={values.q}
          onKeyDown={(e) => {
            if (e.key === 'Enter') setFilters({ q: e.currentTarget.value.trim() })
          }}
        />
        <label className="check">
          <input type="checkbox" checked={values.all === '1'} onChange={(e) => setFilters({ all: e.target.checked ? '1' : '' })} />
          {t('products.showInactive')}
        </label>
      </div>
      {setActive.isError && <p role="alert">{errorMessage(setActive.error)}</p>}

      {products.isPending ? (
        <LoadState />
      ) : products.isError ? (
        <LoadState failed />
      ) : products.data.items.length === 0 ? (
        <p className="card empty-state">{t('products.empty')}</p>
      ) : (
        <>
          <div className="card table-card">
            <table className="table" ref={columnLabels}>
              <thead>
                <tr>
                  <th>{t('products.columns.product')}</th>
                  <th>{t('products.columns.category')}</th>
                  <th className="number">{t('products.columns.minOrder')}</th>
                  <th className="number">{t('products.columns.stock')}</th>
                  <th>{t('common.status')}</th>
                  {canWrite && <th className="number">{t('common.actions')}</th>}
                </tr>
              </thead>
              <tbody>
                {products.data.items.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div className="cart-product">
                        <span className="cart-thumb">
                          {product.imageUrl ? <img src={product.imageUrl} alt="" /> : <Package size={20} aria-hidden />}
                        </span>
                        <span>
                          <Link to={`/products/${product.id}`}>{product.name}</Link>
                          <small>
                            {product.sku}
                            {product.brand && ` · ${product.brand}`}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>{localizedName(language, product.category, product.categoryEn)}</td>
                    <td className="number">
                      {formatQuantity(product.minOrderQty)} {t(`units.${product.unit}`)}
                    </td>
                    <td className="number">{formatQuantity(product.stockAvailable)}</td>
                    <td>
                      <StatusBadge tone={product.isActive ? 'green' : 'grey'}>
                        {product.isActive ? t('products.active') : t('products.inactive')}
                      </StatusBadge>
                    </td>
                    {canWrite && (
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="button button-secondary button-small"
                            disabled={setActive.isPending}
                            onClick={() => setActive.mutate({ id: product.id, isActive: !product.isActive })}
                          >
                            {product.isActive ? t('products.deactivate') : t('products.activate')}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="list-footer">
            <Pagination page={products.data.page} totalPages={products.data.totalPages} hrefFor={hrefFor} />
          </div>
        </>
      )}
    </section>
  )
}
