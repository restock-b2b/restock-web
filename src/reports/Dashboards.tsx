import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import { useCurrentUser } from '../auth/context'
import { PageHeader, StatusBadge } from '../components/ui'
import { sumDecimals } from '../lib/decimal'
import { addDays, formatDateTime, formatMoney, todayInTbilisi } from '../lib/format'
import { orderStatusTone } from '../orders/status'
import { Kpi } from './ReportsPage'
import { columnLabels } from '../lib/columnLabels'

/**
 * A distributor's home: what needs doing (orders to confirm, partnership requests, low stock) and
 * how business goes (turnover, money owed). Each figure links to the page where it is acted on;
 * figures the user's permissions do not cover are not fetched.
 */
export function SellerDashboard() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const can = (permission: string) => user.permissions.includes(permission)
  const today = todayInTbilisi()

  const sales = useQuery({
    queryKey: ['reports', 'sales', 'dashboard', today],
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/reports/sales-summary', { params: { query: { role: 'seller', from: addDays(today, -29), to: today } } })),
  })
  const toConfirm = useQuery({
    queryKey: ['orders', 'list', { status: 'placed', role: 'seller', pageSize: 1 }],
    queryFn: async () => unwrap(await api.GET('/api/v1/orders', { params: { query: { status: 'placed', role: 'seller', page: 1, pageSize: 1 } } })),
  })
  const recent = useQuery({
    queryKey: ['orders', 'list', { role: 'seller', pageSize: 5 }],
    queryFn: async () => unwrap(await api.GET('/api/v1/orders', { params: { query: { role: 'seller', page: 1, pageSize: 5 } } })),
  })
  const receivables = useQuery({
    queryKey: ['reports', 'receivables'],
    queryFn: async () => unwrap(await api.GET('/api/v1/reports/receivables')),
    enabled: can('payments.record'),
  })
  const lowStock = useQuery({
    queryKey: ['inventory', 'low', 'count'],
    queryFn: async () => unwrap(await api.GET('/api/v1/inventory/low-stock', { params: { query: { page: 1, pageSize: 1 } } })),
    enabled: can('inventory.read'),
  })
  const requests = useQuery({
    queryKey: ['partnerships', 'seller', 'pending'],
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/partnerships', { params: { query: { role: 'seller', status: 'pending', page: 1, pageSize: 1 } } })),
    enabled: can('partners.approve'),
  })

  // The API totals each age bucket; adding the overdue buckets up is exact (see sumDecimals).
  const total = receivables.data?.total
  const overdue = total ? sumDecimals([total.days1To30, total.days31To60, total.days61To90, total.over90]) : null

  return (
    <div className="stack">
      <PageHeader title={t('home.greeting', { name: user.firstName })} subtitle={user.company.name} />
      <div className="kpi-grid">
        {sales.data && <Kpi label={`${t('dashboard.turnover')} · ${t('dashboard.last30')}`} value={formatMoney(sales.data.gross)} hint={`${t('dashboard.orders')}: ${sales.data.orders}`} />}
        {toConfirm.data && (
          <Link to="/orders?status=placed" className="kpi-link">
            <Kpi label={t('dashboard.toConfirm')} value={String(toConfirm.data.total)} />
          </Link>
        )}
        {total && overdue !== null && (
          <Link to="/reports" className="kpi-link">
            <Kpi label={t('dashboard.outstanding')} value={formatMoney(total.outstanding)} hint={`${t('dashboard.overdue')}: ${formatMoney(overdue)}`} />
          </Link>
        )}
        {lowStock.data && (
          <Link to="/inventory?low=1" className="kpi-link">
            <Kpi label={t('dashboard.lowStock')} value={String(lowStock.data.total)} />
          </Link>
        )}
        {requests.data && (
          <Link to="/partners" className="kpi-link">
            <Kpi label={t('dashboard.requests')} value={String(requests.data.total)} />
          </Link>
        )}
      </div>

      {(recent.data?.items.length ?? 0) > 0 && (
        <section className="card table-card">
          <header className="cart-head">
            <h2>{t('dashboard.recentOrders')}</h2>
            <Link to="/orders" className="arrow-link">
              {t('dashboard.allOrders')}
              <ArrowRight size={16} aria-hidden />
            </Link>
          </header>
          <table className="table" ref={columnLabels}>
            <tbody>
              {recent.data?.items.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link className="row-link" to={`/orders/${order.id}`}>{order.orderNumber}</Link>
                    <small>{formatDateTime(order.placedAt)}</small>
                  </td>
                  <td>{order.retailer.name}</td>
                  <td>
                    <StatusBadge tone={orderStatusTone[order.status]}>{t(`orderStatus.${order.status}`)}</StatusBadge>
                  </td>
                  <td className="number">{formatMoney(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}

/** The platform administrator's home: the registrations waiting for a decision. */
export function AdminDashboard() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const pending = useQuery({
    queryKey: ['admin', 'companies', { status: 'pending', pageSize: 1 }],
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/admin/companies', { params: { query: { status: 'pending', page: 1, pageSize: 1 } } })),
  })
  return (
    <div className="stack">
      <PageHeader title={t('home.greeting', { name: user.firstName })} subtitle={user.company.name} />
      <div className="kpi-grid">
        {pending.data && (
          <Link to="/admin/companies?status=pending" className="kpi-link">
            <Kpi label={t('dashboard.pendingCompanies')} value={String(pending.data.total)} hint={t('dashboard.reviewCompanies')} />
          </Link>
        )}
      </div>
    </div>
  )
}
