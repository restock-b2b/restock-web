import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { useCurrentUser } from '../auth/context'
import { LoadState, PageHeader, Pagination, StatusBadge } from '../components/ui'
import { formatDateTime, formatMoney } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { orderStatusTone, paymentStatusTone } from '../orders/status'
import { columnLabels } from '../lib/columnLabels'
import { SelectValue } from '../components/SelectValue'

type OrderStatus = components['schemas']['OrderStatus']

const pageSize = 20
const statuses: OrderStatus[] = ['placed', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled', 'rejected']

/**
 * Orders of the user's company, newest first: placed (as a shop) and received (as a distributor).
 * Filters and page live in the address; each row opens the order.
 */
export function OrdersPage() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const { page, values, setFilters, hrefFor } = useListParams(['status', 'role', 'q'] as const)
  // A company that both buys and sells can look at one side at a time.
  const bothSides = user.company.type === 'both'
  // The column that would name the user's own company on every row is left out: a shop sees who
  // it bought from, a distributor whom it sold to. That also keeps each row's card short on phones.
  const type = user.company.type
  const showRetailer = !(type === 'retailer' || (type === 'both' && values.role === 'buyer'))
  const showDistributor = !(type === 'distributor' || (type === 'both' && values.role === 'seller'))

  const query = {
    page,
    pageSize,
    status: (values.status || undefined) as OrderStatus | undefined,
    role: values.role || undefined,
    q: values.q || undefined,
  }
  const orders = useQuery({
    queryKey: ['orders', 'list', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/orders', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  return (
    <section>
      <PageHeader title={t('orders.title')} />
      <div className="toolbar">
        <input
          className="input search-input"
          type="search"
          aria-label={t('common.search')}
          placeholder={t('orders.searchPlaceholder')}
          defaultValue={values.q}
          onKeyDown={(e) => {
            if (e.key === 'Enter') setFilters({ q: e.currentTarget.value.trim() })
          }}
        />
        <select className="select" aria-label={t('common.status')} value={values.status} onChange={(e) => setFilters({ status: e.target.value })}><SelectValue />
          <option value="">{t('orders.allStatuses')}</option>
          {statuses.map((status) => (
            <option key={status} value={status}>
              {t(`orderStatus.${status}`)}
            </option>
          ))}
        </select>
        {bothSides && (
          <select className="select" aria-label={t('orders.bothSides')} value={values.role} onChange={(e) => setFilters({ role: e.target.value })}><SelectValue />
            <option value="">{t('orders.bothSides')}</option>
            <option value="buyer">{t('orders.placedByUs')}</option>
            <option value="seller">{t('orders.receivedByUs')}</option>
          </select>
        )}
      </div>

      {orders.isPending ? (
        <LoadState />
      ) : orders.isError ? (
        <LoadState failed message={t('orders.loadFailed')} />
      ) : orders.data.items.length === 0 ? (
        <p className="card empty-state">{t('orders.empty')}</p>
      ) : (
        <>
          <div className="card table-card">
            <table className="table" ref={columnLabels}>
              <thead>
                <tr>
                  <th>{t('orders.columns.number')}</th>
                  {showRetailer && <th>{t('orders.columns.retailer')}</th>}
                  {showDistributor && <th>{t('orders.columns.distributor')}</th>}
                  <th>{t('orders.columns.status')}</th>
                  <th>{t('orders.columns.payment')}</th>
                  <th className="number">{t('orders.columns.total')}</th>
                  <th>{t('orders.columns.date')}</th>
                </tr>
              </thead>
              <tbody>
                {orders.data.items.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link className="row-link" to={`/orders/${order.id}`}>{order.orderNumber}</Link>
                    </td>
                    {showRetailer && <td>{order.retailer.name}</td>}
                    {showDistributor && <td>{order.distributor.name}</td>}
                    <td>
                      <StatusBadge tone={orderStatusTone[order.status]}>{t(`orderStatus.${order.status}`)}</StatusBadge>
                    </td>
                    <td>
                      <StatusBadge tone={order.isOverdue ? 'red' : paymentStatusTone[order.paymentStatus]}>
                        {order.isOverdue ? t('orders.overdue') : t(`paymentStatus.${order.paymentStatus}`)}
                      </StatusBadge>
                    </td>
                    <td className="number">{formatMoney(order.total)}</td>
                    <td>{formatDateTime(order.placedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="list-footer">
            <Pagination page={orders.data.page} totalPages={orders.data.totalPages} hrefFor={hrefFor} />
          </div>
        </>
      )}
    </section>
  )
}
