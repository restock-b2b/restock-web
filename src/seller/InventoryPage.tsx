import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Warehouse } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { useCurrentUser } from '../auth/context'
import { Dialog, FormError, LoadState, PageHeader, Pagination, StatusBadge } from '../components/ui'
import { formatQuantity } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { columnLabels } from '../lib/columnLabels'
import { SelectValue } from '../components/SelectValue'

type StockRow = components['schemas']['StockRow']

const pageSize = 25

/**
 * Stock per product and warehouse. Quantities are set as counted ("there are 412 on the shelf"),
 * not as increments, so a recount always corrects the record; reserved stock belongs to orders.
 */
export function InventoryPage() {
  const { t } = useTranslation()
  const canWrite = useCurrentUser().permissions.includes('inventory.write')
  const { page, values, setFilters, hrefFor } = useListParams(['q', 'warehouse', 'low'] as const)
  const [counting, setCounting] = useState<StockRow | 'new' | null>(null)

  const warehouses = useWarehouses()
  const query = {
    page,
    pageSize,
    q: values.q || undefined,
    warehouseId: values.warehouse || undefined,
    lowStock: values.low === '1' || undefined,
  }
  const stock = useQuery({
    queryKey: ['inventory', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/inventory', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  const noWarehouses = warehouses.data?.length === 0

  return (
    <section>
      <PageHeader
        title={t('inventory.title')}
        actions={
          canWrite &&
          !noWarehouses && (
            <button type="button" className="button button-primary" onClick={() => setCounting('new')}>
              <Plus size={18} aria-hidden />
              {t('inventory.setStock')}
            </button>
          )
        }
      />

      <div className="two-columns main-wide">
        <div>
          <div className="toolbar">
            <input
              className="input search-input"
              type="search"
              aria-label={t('common.search')}
              placeholder={t('inventory.searchPlaceholder')}
              defaultValue={values.q}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setFilters({ q: e.currentTarget.value.trim() })
              }}
            />
            {(warehouses.data?.length ?? 0) > 1 && (
              <select className="select" aria-label={t('inventory.warehouse')} value={values.warehouse} onChange={(e) => setFilters({ warehouse: e.target.value })}><SelectValue />
                <option value="">{t('inventory.allWarehouses')}</option>
                {warehouses.data?.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            )}
            <label className="check">
              <input type="checkbox" checked={values.low === '1'} onChange={(e) => setFilters({ low: e.target.checked ? '1' : '' })} />
              {t('inventory.lowOnly')}
            </label>
          </div>

          {stock.isPending ? (
            <LoadState />
          ) : stock.isError ? (
            <LoadState failed />
          ) : stock.data.items.length === 0 ? (
            <p className="card empty-state">{noWarehouses ? t('inventory.noWarehouses') : t('inventory.empty')}</p>
          ) : (
            <>
              <div className="card table-card">
                <table className="table" ref={columnLabels}>
                  <thead>
                    <tr>
                      <th>{t('inventory.columns.product')}</th>
                      <th>{t('inventory.columns.warehouse')}</th>
                      <th className="number">{t('inventory.columns.onHand')}</th>
                      <th className="number">{t('inventory.columns.reserved')}</th>
                      <th className="number">{t('inventory.columns.available')}</th>
                      <th className="number">{t('inventory.columns.reorderLevel')}</th>
                      {canWrite && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {stock.data.items.map((row) => (
                      <tr key={`${row.warehouseId}-${row.productId}`}>
                        <td>
                          {row.product}
                          <small>{row.sku}</small>
                        </td>
                        <td>{row.warehouse}</td>
                        <td className="number">{formatQuantity(row.onHand)}</td>
                        <td className="number">{formatQuantity(row.reserved)}</td>
                        <td className="number">
                          <strong>{formatQuantity(row.available)}</strong> {row.isLow && <StatusBadge tone="red">{t('inventory.low')}</StatusBadge>}
                        </td>
                        <td className="number">{formatQuantity(row.reorderLevel)}</td>
                        {canWrite && (
                          <td>
                            <div className="row-actions">
                              <button type="button" className="button button-secondary button-small" onClick={() => setCounting(row)}>
                                {t('inventory.adjust')}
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
                <Pagination page={stock.data.page} totalPages={stock.data.totalPages} hrefFor={hrefFor} />
              </div>
            </>
          )}
        </div>

        <Warehouses canWrite={canWrite} />
      </div>

      {counting !== null && <CountDialog row={counting === 'new' ? null : counting} onClose={() => setCounting(null)} />}
    </section>
  )
}

function useWarehouses() {
  return useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => unwrap(await api.GET('/api/v1/warehouses')),
  })
}

/** Sets the counted quantity of one product in one warehouse; with no row, the product and warehouse are chosen. */
function CountDialog({ row, onClose }: { row: StockRow | null; onClose(): void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const warehouses = useWarehouses()
  const products = useQuery({
    queryKey: ['products', 'list', { pageSize: 200, isActive: true }],
    queryFn: async () => unwrap(await api.GET('/api/v1/products', { params: { query: { page: 1, pageSize: 200, isActive: true } } })),
    enabled: row === null,
  })
  const [productId, setProductId] = useState(row?.productId ?? '')
  const [warehouseId, setWarehouseId] = useState(row?.warehouseId ?? '')
  const [quantity, setQuantity] = useState(row ? String(Number(row.onHand)) : '')
  const [reorderLevel, setReorderLevel] = useState(row?.reorderLevel ? String(Number(row.reorderLevel)) : '')
  const [reason, setReason] = useState('')

  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PUT('/api/v1/inventory/{warehouseId}/{productId}', {
          params: { path: { warehouseId: warehouseId || warehouses.data?.[0]?.id || '', productId } },
          body: { quantityOnHand: quantity, reorderLevel: reorderLevel || null, reason: reason.trim() || null },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      onClose()
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <Dialog open title={row ? `${t('inventory.adjust')}: ${row.product}` : t('inventory.setStock')} onClose={onClose}>
      <form onSubmit={submit}>
        {row === null && (
          <>
            <label className="field">
              {t('inventory.product')}
              <select className="select" required value={productId} onChange={(e) => setProductId(e.target.value)}><SelectValue />
                <option value="" disabled />
                {products.data?.items.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('inventory.warehouse')}
              <select className="select" required value={warehouseId || warehouses.data?.[0]?.id || ''} onChange={(e) => setWarehouseId(e.target.value)}><SelectValue />
                {warehouses.data?.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <div className="form-grid">
          <label className="field">
            {t('inventory.counted')}
            <input className="input" type="number" min={0} step="any" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </label>
          <label className="field">
            <span>{t('inventory.reorderLevel')} <small>{t('common.optional')}</small></span>
            <input className="input" type="number" min={0} step="any" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>{t('inventory.reason')} <small>{t('common.optional')}</small></span>
          <input className="input" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <FormError error={save.error} labels={{ quantityOnHand: t('inventory.counted'), reorderLevel: t('inventory.reorderLevel') }} />
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/** The distributor's warehouses, and a form to add one. */
function Warehouses({ canWrite }: { canWrite: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const warehouses = useWarehouses()
  const [form, setForm] = useState({ name: '', address: '', city: '' })
  const add = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/api/v1/warehouses', { body: { name: form.name.trim(), address: form.address.trim() || null, city: form.city.trim() || null } })),
    onSuccess: async () => {
      setForm({ name: '', address: '', city: '' })
      await queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    },
  })

  return (
    <aside className="card panel">
      <h2>{t('inventory.warehouses')}</h2>
      {warehouses.data?.length === 0 && <p className="muted">{t('inventory.noWarehouses')}</p>}
      <ul className="plain-list">
        {warehouses.data?.map((w) => (
          <li key={w.id}>
            <strong>
              <Warehouse size={15} aria-hidden /> {w.name}
            </strong>
            {(w.address || w.city) && <small>{[w.address, w.city].filter(Boolean).join(', ')}</small>}
          </li>
        ))}
      </ul>
      {canWrite && (
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault()
            add.mutate()
          }}
        >
          <h3 className="caps">{t('inventory.addWarehouse')}</h3>
          <input className="input" required maxLength={150} aria-label={t('inventory.warehouseName')} placeholder={t('inventory.warehouseName')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="input" maxLength={255} aria-label={t('inventory.address')} placeholder={t('inventory.address')} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <input className="input" maxLength={100} aria-label={t('inventory.city')} placeholder={t('inventory.city')} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          <FormError error={add.error} />
          <button type="submit" className="button button-secondary" disabled={add.isPending}>
            <Plus size={16} aria-hidden />
            {t('common.add')}
          </button>
        </form>
      )}
    </aside>
  )
}
