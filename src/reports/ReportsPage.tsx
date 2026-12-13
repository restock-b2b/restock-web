import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { useCurrentUser } from '../auth/context'
import { LoadState, PageHeader } from '../components/ui'
import { addDays, formatMoney, formatQuantity, todayInTbilisi } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { formatPeriod, periodsBetween } from './periods'
import { columnLabels } from '../lib/columnLabels'
import { DateField } from '../components/DateField'
import { SelectValue } from '../components/SelectValue'

type SalesSummary = components['schemas']['SalesSummary']

/**
 * Sales (or, for a shop, purchases) over a period: totals, turnover per day or month, the best
 * products, and for a distributor who records payments, what customers owe by age. Every figure
 * is the API's; the chart only scales bars to the largest period.
 */
export function ReportsPage() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const sells = user.company.type === 'distributor' || user.company.type === 'both'
  const { values, setFilters } = useListParams(['role', 'from', 'to', 'by'] as const)

  const today = todayInTbilisi()
  const query = {
    role: values.role || (sells ? 'seller' : 'buyer'),
    from: values.from || addDays(today, -29),
    to: values.to || today,
    groupBy: values.by || 'day',
  }
  const summary = useQuery({
    queryKey: ['reports', 'sales', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/reports/sales-summary', { params: { query } })),
  })
  const top = useQuery({
    queryKey: ['reports', 'top', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/reports/top-products', { params: { query: { ...query, limit: 10 } } })),
  })
  const showReceivables = query.role === 'seller' && user.permissions.includes('payments.record')

  return (
    <section>
      <PageHeader title={t('reports.title')} />
      <div className="toolbar report-filters">
        {user.company.type === 'both' && (
          <select className="select" aria-label={t('reports.title')} value={query.role} onChange={(e) => setFilters({ role: e.target.value })}><SelectValue />
            <option value="seller">{t('reports.sales')}</option>
            <option value="buyer">{t('reports.purchases')}</option>
          </select>
        )}
        <label className="date-field">
          <span>{t('reports.from')}</span>
          <DateField max={query.to} value={query.from} onChange={(from) => setFilters({ from })} />
        </label>
        <label className="date-field">
          <span>{t('reports.to')}</span>
          <DateField min={query.from} max={today} value={query.to} onChange={(to) => setFilters({ to })} />
        </label>
        <select className="select" aria-label={t('reports.byDay')} value={query.groupBy} onChange={(e) => setFilters({ by: e.target.value })}><SelectValue />
          <option value="day">{t('reports.byDay')}</option>
          <option value="month">{t('reports.byMonth')}</option>
        </select>
      </div>

      {summary.isPending ? (
        <LoadState />
      ) : summary.isError ? (
        <LoadState failed />
      ) : (
        <div className="stack">
          <div className="kpi-grid">
            <Kpi label={t('reports.orders')} value={String(summary.data.orders)} />
            <Kpi label={t('reports.net')} value={formatMoney(summary.data.net)} />
            <Kpi label={t('reports.gross')} value={formatMoney(summary.data.gross)} />
          </div>
          <Chart summary={summary.data} groupBy={query.groupBy === 'month' ? 'month' : 'day'} />
          {(top.data?.length ?? 0) > 0 && (
            <section className="card table-card">
              <header className="cart-head">
                <h2>{t('reports.topProducts')}</h2>
              </header>
              <table className="table" ref={columnLabels}>
                <thead>
                  <tr>
                    <th>{t('cart.columns.product')}</th>
                    <th className="number">{t('reports.quantity')}</th>
                    <th className="number">{t('reports.orders')}</th>
                    <th className="number">{t('reports.net')}</th>
                  </tr>
                </thead>
                <tbody>
                  {top.data?.map((p) => (
                    <tr key={p.sku}>
                      <td>
                        {p.name}
                        <small>{p.sku}</small>
                      </td>
                      <td className="number">{formatQuantity(p.quantity)}</td>
                      <td className="number">{p.orders}</td>
                      <td className="number">{formatMoney(p.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          {showReceivables && <ReceivablesTable />}
        </div>
      )}
    </section>
  )
}

/** A headline figure. */
export function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card kpi">
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  )
}

/**
 * Turnover per period as bars. The bar heights are the only numbers computed here: each period's
 * share of the largest, for drawing. The amounts shown are the API's, also listed in a table for
 * screen readers.
 */
function Chart({ summary, groupBy }: { summary: SalesSummary; groupBy: 'day' | 'month' }) {
  const { t } = useTranslation()
  if (summary.points.length === 0 || summary.orders === 0) return <p className="card empty-state">{t('reports.noData')}</p>
  const byPeriod = new Map(summary.points.map((p) => [p.period, p]))
  const bars = periodsBetween(summary.from, summary.to, groupBy).map(
    (period) => byPeriod.get(period) ?? { period, orders: 0, net: '0', vat: '0', gross: '0' },
  )
  const max = Math.max(...bars.map((p) => Number(p.gross)), 0) || 1
  // At most twelve labels (every month of a year, every third day of a month), so they stay legible
  // when the bars are narrow on a phone. Counted from the end, so the latest period is always labelled.
  const labelEvery = Math.max(1, Math.ceil(bars.length / 12))
  return (
    <section className="card panel">
      <h2>{t('reports.chartLabel')}</h2>
      <div className="bar-chart" aria-hidden>
        {bars.map((p, i) => (
          <div key={p.period} className="bar-column" title={`${formatPeriod(p.period)}: ${formatMoney(p.gross)} · ${t('reports.orders')}: ${p.orders}`}>
            <span className="bar" style={{ height: `${(Number(p.gross) / max) * 100}%` }} />
            <small>{(bars.length - 1 - i) % labelEvery === 0 ? (groupBy === 'day' ? p.period.slice(8) : p.period.slice(2)) : ''}</small>
          </div>
        ))}
      </div>
      {/* The wrapper hides the table: a table ignores the 1px width of .visually-hidden itself and
          would widen the page on phones. */}
      <div className="visually-hidden">
        <table>
          <caption>{t('reports.chartLabel')}</caption>
          <tbody>
            {summary.points.map((p) => (
              <tr key={p.period}>
                <th>{formatPeriod(p.period)}</th>
                <td>{formatMoney(p.gross)}</td>
                <td>{p.orders}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** What each customer owes, by how long it is overdue. */
function ReceivablesTable() {
  const { t } = useTranslation()
  const receivables = useQuery({
    queryKey: ['reports', 'receivables'],
    queryFn: async () => unwrap(await api.GET('/api/v1/reports/receivables')),
  })
  if (!receivables.data) return null
  const columns = ['notDue', 'days1To30', 'days31To60', 'days61To90', 'over90'] as const
  return (
    <section className="card table-card">
      <header className="cart-head">
        <div>
          <h2>{t('reports.receivables')}</h2>
          <p className="muted">{t('reports.receivablesHint')}</p>
        </div>
      </header>
      <table className="table" ref={columnLabels}>
        <thead>
          <tr>
            <th>{t('reports.customer')}</th>
            {columns.map((c) => (
              <th key={c} className="number">
                {t(`reports.${c}`)}
              </th>
            ))}
            <th className="number">{t('reports.outstanding')}</th>
          </tr>
        </thead>
        <tbody>
          {receivables.data.rows.map((row) => (
            <tr key={row.retailer.id}>
              <td>{row.retailer.name}</td>
              {columns.map((c) => (
                <td key={c} className="number">
                  {formatMoney(row[c])}
                </td>
              ))}
              <td className="number">
                <strong>{formatMoney(row.outstanding)}</strong>
              </td>
            </tr>
          ))}
          <tr className="total-row">
            <td>{t('reports.total')}</td>
            {columns.map((c) => (
              <td key={c} className="number">
                {formatMoney(receivables.data.total[c])}
              </td>
            ))}
            <td className="number">
              <strong>{formatMoney(receivables.data.total.outstanding)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  )
}
