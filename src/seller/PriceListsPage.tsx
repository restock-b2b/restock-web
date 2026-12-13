import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { useCurrentUser } from '../auth/context'
import { Dialog, FormError, LoadState, PageHeader, StatusBadge } from '../components/ui'
import { formatQuantity, formatUnitPrice } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { columnLabels } from '../lib/columnLabels'
import { DateField } from '../components/DateField'
import { SelectValue } from '../components/SelectValue'

type PriceList = components['schemas']['PriceListDto']

/**
 * The distributor's price lists and their prices. A product can have several prices in a list, one
 * per minimum quantity (tiers). The default list prices every partner that has no list of its own.
 */
export function PriceListsPage() {
  const { t } = useTranslation()
  const canWrite = useCurrentUser().permissions.includes('prices.write')
  const { values, setFilters } = useListParams(['list'] as const)
  const [creating, setCreating] = useState(false)
  const lists = useQuery({
    queryKey: ['price-lists'],
    queryFn: async () => unwrap(await api.GET('/api/v1/price-lists')),
  })

  if (lists.isPending) return <LoadState />
  if (lists.isError) return <LoadState failed />

  const selected = lists.data.find((l) => l.id === values.list) ?? lists.data.find((l) => l.isDefault) ?? lists.data[0]

  return (
    <section>
      <PageHeader
        title={t('priceLists.title')}
        subtitle={t('priceLists.pricesHint')}
        actions={
          canWrite && (
            <button type="button" className="button button-primary" onClick={() => setCreating(true)}>
              <Plus size={18} aria-hidden />
              {t('priceLists.new')}
            </button>
          )
        }
      />
      {lists.data.length === 0 ? (
        <p className="card empty-state">{t('priceLists.empty')}</p>
      ) : (
        <div className="two-columns reverse">
          <nav className="card panel" aria-label={t('priceLists.choose')}>
            <ul className="choice-list">
              {lists.data.map((list) => (
                <li key={list.id}>
                  <button type="button" aria-current={list.id === selected?.id} onClick={() => setFilters({ list: list.id })}>
                    <strong>{list.name}</strong>
                    <span>
                      {list.isDefault && <StatusBadge tone="green">{t('priceLists.defaultBadge')}</StatusBadge>}
                      {!list.isActive && <StatusBadge tone="grey">{t('priceLists.inactiveBadge')}</StatusBadge>}
                    </span>
                    <small>{t('priceLists.summary', { items: list.itemCount, partners: list.partnershipCount })}</small>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          {selected && <Items key={selected.id} list={selected} canWrite={canWrite} />}
        </div>
      )}
      {creating && <NewListDialog first={lists.data.length === 0} onClose={() => setCreating(false)} onCreated={(id) => setFilters({ list: id })} />}
    </section>
  )
}

function Items({ list, canWrite }: { list: PriceList; canWrite: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const items = useQuery({
    queryKey: ['price-lists', list.id, 'items', page],
    queryFn: async () => unwrap(await api.GET('/api/v1/price-lists/{id}/items', { params: { path: { id: list.id }, query: { page, pageSize: 50 } } })),
    placeholderData: keepPreviousData,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['price-lists'] })

  const remove = useMutation({
    mutationFn: async ({ productId, minQuantity }: { productId: string; minQuantity: string }) =>
      unwrap(await api.DELETE('/api/v1/price-lists/{id}/items/{productId}', { params: { path: { id: list.id, productId }, query: { minQuantity } } })),
    onSuccess: refresh,
  })

  return (
    <div className="stack">
      <section className="card table-card">
        <header className="cart-head">
          <h2>
            {t('priceLists.itemsTitle')}: {list.name}
          </h2>
        </header>
        {items.data?.items.length === 0 ? (
          <p className="empty-state">{t('priceLists.noItems')}</p>
        ) : (
          <table className="table" ref={columnLabels}>
            <thead>
              <tr>
                <th>{t('priceLists.product')}</th>
                <th className="number">{t('priceLists.minQuantity')}</th>
                <th className="number">{t('priceLists.unitPrice')}</th>
                {canWrite && <th />}
              </tr>
            </thead>
            <tbody>
              {items.data?.items.map((item) => (
                <tr key={`${item.productId}-${item.minQuantity}`}>
                  <td>
                    {item.productName}
                    <small>{item.sku}</small>
                  </td>
                  <td className="number">{formatQuantity(item.minQuantity)}</td>
                  <td className="number">{formatUnitPrice(item.unitPrice)}</td>
                  {canWrite && (
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`${t('common.remove')}: ${item.productName}`}
                          disabled={remove.isPending}
                          onClick={() => remove.mutate({ productId: item.productId, minQuantity: item.minQuantity })}
                        >
                          <Trash2 size={17} aria-hidden />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {items.data && items.data.totalPages > 1 && (
        <div className="list-footer">
          <button type="button" className="button button-secondary button-small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {t('common.previous')}
          </button>
          <span className="muted">
            {page} / {items.data.totalPages}
          </span>
          <button type="button" className="button button-secondary button-small" disabled={page >= items.data.totalPages} onClick={() => setPage(page + 1)}>
            {t('common.next')}
          </button>
        </div>
      )}
      {canWrite && <AddPrice listId={list.id} onSaved={refresh} />}
    </div>
  )
}

/** Adds a price tier, or changes the price of an existing product and minimum quantity. */
function AddPrice({ listId, onSaved }: { listId: string; onSaved(): void }) {
  const { t } = useTranslation()
  const products = useQuery({
    queryKey: ['products', 'list', { pageSize: 200, isActive: true }],
    queryFn: async () => unwrap(await api.GET('/api/v1/products', { params: { query: { page: 1, pageSize: 200, isActive: true } } })),
  })
  const [form, setForm] = useState({ productId: '', minQuantity: '1', unitPrice: '' })
  const save = useMutation({
    mutationFn: async () => unwrap(await api.PUT('/api/v1/price-lists/{id}/items', { params: { path: { id: listId } }, body: [form] })),
    onSuccess: () => {
      setForm({ ...form, unitPrice: '' })
      onSaved()
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form className="card panel" onSubmit={submit}>
      <h2>{t('priceLists.addPrice')}</h2>
      <div className="form-grid">
        <label className="field wide">
          {t('priceLists.product')}
          <select className="select" required value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}><SelectValue />
            <option value="" disabled />
            {products.data?.items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('priceLists.minQuantity')}
          <input className="input" type="number" min="0.001" step="any" required value={form.minQuantity} onChange={(e) => setForm({ ...form, minQuantity: e.target.value })} />
        </label>
        <label className="field">
          {t('priceLists.unitPrice')}
          <input className="input" type="number" min="0" step="0.0001" required value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} />
        </label>
      </div>
      <FormError error={save.error} />
      {save.isSuccess && <p className="form-success">{t('common.saved')}</p>}
      <div className="dialog-actions">
        <button type="submit" className="button button-primary" disabled={save.isPending}>
          {t('common.save')}
        </button>
      </div>
    </form>
  )
}

function NewListDialog({ first, onClose, onCreated }: { first: boolean; onClose(): void; onCreated(id: string): void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ name: '', isDefault: first, validFrom: '', validTo: '' })
  const create = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/v1/price-lists', {
          body: { name: form.name.trim(), isDefault: form.isDefault, validFrom: form.validFrom || null, validTo: form.validTo || null },
        }),
      ),
    onSuccess: async (list) => {
      await queryClient.invalidateQueries({ queryKey: ['price-lists'] })
      onCreated(list.id)
      onClose()
    },
  })

  return (
    <Dialog open title={t('priceLists.new')} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          create.mutate()
        }}
      >
        <label className="field">
          {t('priceLists.name')}
          <input className="input" required maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} />
          {t('priceLists.isDefault')}
        </label>
        <div className="form-grid">
          <label className="field">
            <span>{t('priceLists.validFrom')} <small>{t('common.optional')}</small></span>
            <DateField max={form.validTo || undefined} value={form.validFrom} onChange={(validFrom) => setForm({ ...form, validFrom })} clearable />
          </label>
          <label className="field">
            <span>{t('priceLists.validTo')} <small>{t('common.optional')}</small></span>
            <DateField min={form.validFrom || undefined} value={form.validTo} onChange={(validTo) => setForm({ ...form, validTo })} clearable />
          </label>
        </div>
        <FormError error={create.error} labels={{ name: t('priceLists.name') }} />
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button-primary" disabled={create.isPending}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
