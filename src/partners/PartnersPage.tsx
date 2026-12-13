import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { useCurrentUser } from '../auth/context'
import { Dialog, FormError, LoadState, PageHeader, StatusBadge, type Tone } from '../components/ui'
import { formatDateTime, formatMoney, formatQuantity } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { columnLabels } from '../lib/columnLabels'
import { SelectValue } from '../components/SelectValue'

type Schemas = components['schemas']
type Partnership = Schemas['PartnershipDto']

const statusTone: Record<Schemas['PartnershipStatus'], Tone> = { pending: 'amber', approved: 'green', rejected: 'red', suspended: 'grey' }

/**
 * Partnerships, from whichever side the user is on. A shop finds distributors and asks to trade;
 * a distributor approves requests with commercial terms, changes them, or suspends a partner.
 * A company that is both sees both.
 */
export function PartnersPage() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const buyer = user.permissions.includes('partners.request')
  const seller = user.permissions.includes('partners.approve')

  return (
    <section>
      <PageHeader title={t('partners.title')} subtitle={seller ? t('partners.subtitleDistributor') : t('partners.subtitleShop')} />
      <div className="stack">
        {seller && <SellerView />}
        {buyer && <BuyerView />}
      </div>
    </section>
  )
}

function usePartnerships(role: 'buyer' | 'seller') {
  return useQuery({
    queryKey: ['partnerships', role],
    queryFn: async () => unwrap(await api.GET('/api/v1/partnerships', { params: { query: { role, page: 1, pageSize: 200 } } })),
  })
}

/**
 * "5% discount · Pay within 30 days of delivery · Credit limit: 10,000 ₾". The credit limit is
 * left out for payment on delivery, where the API does not check it.
 */
function useTermsText() {
  const { t } = useTranslation()
  return (p: Pick<Partnership, 'discountPercent' | 'paymentTermDays' | 'creditLimit'>) =>
    [
      Number(p.discountPercent) > 0 ? t('catalog.terms.discount', { percent: formatQuantity(p.discountPercent) }) : t('catalog.terms.noDiscount'),
      p.paymentTermDays > 0 ? t('catalog.terms.paymentDays', { days: p.paymentTermDays }) : t('catalog.terms.paymentOnDelivery'),
      p.paymentTermDays > 0 ? t('catalog.terms.creditLimit', { amount: formatMoney(p.creditLimit) }) : null,
    ]
      .filter(Boolean)
      .join(' · ')
}

// ------------------------------------------------------------------------------------------ shop

function BuyerView() {
  const { t } = useTranslation()
  const partnerships = usePartnerships('buyer')
  const terms = useTermsText()
  const { values, setFilters } = useListParams(['q'] as const)
  const directory = useQuery({
    queryKey: ['distributors', values.q],
    queryFn: async () => unwrap(await api.GET('/api/v1/distributors', { params: { query: { q: values.q || undefined, page: 1, pageSize: 60 } } })),
  })
  const [requesting, setRequesting] = useState<Schemas['DistributorCard'] | null>(null)

  return (
    <>
      <section className="card table-card">
        <header className="cart-head">
          <h2>{t('partners.yoursTitle')}</h2>
        </header>
        {partnerships.isPending ? (
          <LoadState />
        ) : partnerships.data?.items.length === 0 ? (
          <p className="empty-state">{t('partners.none')}</p>
        ) : (
          <table className="table" ref={columnLabels}>
            <tbody>
              {partnerships.data?.items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.distributor.name}</strong>
                    <small>{t('partners.requestedAt', { date: formatDateTime(p.requestedAt) })}</small>
                  </td>
                  <td>{p.status === 'approved' ? terms(p) : ''}</td>
                  <td className="number">
                    <StatusBadge tone={statusTone[p.status]}>{t(`partnershipStatus.${p.status}`)}</StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <div className="section-head">
          <h2>{t('partners.findTitle')}</h2>
        </div>
        <div className="toolbar">
          <input
            className="input search-input"
            type="search"
            aria-label={t('common.search')}
            placeholder={t('partners.searchPlaceholder')}
            defaultValue={values.q}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setFilters({ q: e.currentTarget.value.trim() })
            }}
          />
        </div>
        <div className="distributor-grid">
          {directory.data?.items.map((d) => (
            <article key={d.id} className="card distributor-card">
              <span className="distributor-logo">{d.logoUrl ? <img src={d.logoUrl} alt="" /> : d.name.slice(0, 1)}</span>
              <span className="distributor-name">
                {d.name}
                <BadgeCheck size={16} aria-hidden />
              </span>
              <span className="distributor-terms">{t('partners.productCount', { count: d.productCount })}</span>
              {d.partnershipStatus ? (
                <StatusBadge tone={statusTone[d.partnershipStatus]}>{t(`partnershipStatus.${d.partnershipStatus}`)}</StatusBadge>
              ) : (
                <button type="button" className="button button-primary" onClick={() => setRequesting(d)}>
                  {t('partners.request')}
                </button>
              )}
            </article>
          ))}
        </div>
      </section>
      {requesting && <RequestDialog distributor={requesting} onClose={() => setRequesting(null)} />}
    </>
  )
}

function RequestDialog({ distributor, onClose }: { distributor: Schemas['DistributorCard']; onClose(): void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [note, setNote] = useState('')
  const request = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/partnerships', { body: { distributorId: distributor.id, note: note.trim() || null } })),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['partnerships'] }),
        queryClient.invalidateQueries({ queryKey: ['distributors'] }),
      ])
      onClose()
    },
  })
  return (
    <Dialog open title={`${t('partners.request')}: ${distributor.name}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          request.mutate()
        }}
      >
        <label className="field">
          <span>{t('partners.requestNote')} <small>{t('common.optional')}</small></span>
          <textarea className="input" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <FormError error={request.error} />
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button-primary" disabled={request.isPending}>
            {t('partners.request')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

// ----------------------------------------------------------------------------------- distributor

type Pending = { partnership: Partnership; action: 'approve' | 'terms' | 'reject' | 'suspend' }

function SellerView() {
  const { t } = useTranslation()
  const partnerships = usePartnerships('seller')
  const terms = useTermsText()
  const [pending, setPending] = useState<Pending | null>(null)

  if (partnerships.isPending) return <LoadState />
  if (partnerships.isError) return <LoadState failed />

  const requests = partnerships.data.items.filter((p) => p.status === 'pending')
  const partners = partnerships.data.items.filter((p) => p.status === 'approved' || p.status === 'suspended')

  return (
    <>
      <section className="card table-card">
        <header className="cart-head">
          <h2>{t('partners.requestsTitle')}</h2>
        </header>
        {requests.length === 0 ? (
          <p className="empty-state">{t('partners.noRequests')}</p>
        ) : (
          <table className="table" ref={columnLabels}>
            <tbody>
              {requests.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.retailer.name}</strong>
                    <small>{t('partners.requestedAt', { date: formatDateTime(p.requestedAt) })}</small>
                  </td>
                  <td>{p.note}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="button button-primary button-small" onClick={() => setPending({ partnership: p, action: 'approve' })}>
                        {t('partners.approve')}
                      </button>
                      <button type="button" className="button button-danger button-small" onClick={() => setPending({ partnership: p, action: 'reject' })}>
                        {t('partners.reject')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card table-card">
        <header className="cart-head">
          <h2>{t('partners.partnersTitle')}</h2>
        </header>
        {partners.length === 0 ? (
          <p className="empty-state">{t('partners.none')}</p>
        ) : (
          <table className="table" ref={columnLabels}>
            <tbody>
              {partners.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.retailer.name}</strong>
                    {p.priceList && <small>{p.priceList.name}</small>}
                  </td>
                  <td>{terms(p)}</td>
                  <td>
                    <StatusBadge tone={statusTone[p.status]}>{t(`partnershipStatus.${p.status}`)}</StatusBadge>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="button button-secondary button-small" onClick={() => setPending({ partnership: p, action: 'terms' })}>
                        {t('partners.editTerms')}
                      </button>
                      {p.status === 'approved' && (
                        <button type="button" className="button button-danger button-small" onClick={() => setPending({ partnership: p, action: 'suspend' })}>
                          {t('partners.suspend')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {pending && (pending.action === 'approve' || pending.action === 'terms') && (
        <TermsDialog partnership={pending.partnership} approving={pending.action === 'approve'} onClose={() => setPending(null)} />
      )}
      {pending && (pending.action === 'reject' || pending.action === 'suspend') && (
        <ReasonDialog partnership={pending.partnership} action={pending.action} onClose={() => setPending(null)} />
      )}
    </>
  )
}

/** Approves a request with terms, or changes the terms of a partner (the same fields). */
function TermsDialog({ partnership, approving, onClose }: { partnership: Partnership; approving: boolean; onClose(): void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const priceLists = useQuery({ queryKey: ['price-lists'], queryFn: async () => unwrap(await api.GET('/api/v1/price-lists')) })
  const [form, setForm] = useState({
    discountPercent: String(Number(partnership.discountPercent)),
    paymentTermDays: String(partnership.paymentTermDays),
    creditLimit: String(Number(partnership.creditLimit)),
    priceListId: partnership.priceList?.id ?? '',
  })
  const save = useMutation({
    mutationFn: async () => {
      const body = {
        discountPercent: form.discountPercent,
        paymentTermDays: Number(form.paymentTermDays),
        creditLimit: form.creditLimit,
        priceListId: form.priceListId || null,
      }
      const path = { id: partnership.id }
      return approving
        ? unwrap(await api.POST('/api/v1/partnerships/{id}/approve', { params: { path }, body }))
        : unwrap(await api.PUT('/api/v1/partnerships/{id}/terms', { params: { path }, body }))
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['partnerships'] })
      onClose()
    },
  })
  const labels = {
    discountPercent: t('partners.discount'),
    paymentTermDays: t('partners.paymentDays'),
    creditLimit: t('partners.creditLimit'),
    priceListId: t('partners.priceList'),
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <Dialog open title={`${approving ? t('partners.approve') : t('partners.editTerms')}: ${partnership.retailer.name}`} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="field">
            {labels.discountPercent}
            <input className="input" type="number" min={0} max={100} step="0.01" required value={form.discountPercent} onChange={(e) => setForm({ ...form, discountPercent: e.target.value })} />
          </label>
          <label className="field">
            {labels.paymentTermDays}
            <input className="input" type="number" min={0} max={365} step={1} required value={form.paymentTermDays} onChange={(e) => setForm({ ...form, paymentTermDays: e.target.value })} />
          </label>
          <label className="field">
            {labels.creditLimit}
            <input className="input" type="number" min={0} step="0.01" required value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} />
          </label>
          <label className="field">
            {labels.priceListId}
            <select className="select" value={form.priceListId} onChange={(e) => setForm({ ...form, priceListId: e.target.value })}><SelectValue />
              <option value="">{t('partners.defaultPriceList')}</option>
              {priceLists.data
                ?.filter((l) => !l.isDefault)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <FormError error={save.error} labels={labels} />
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending}>
            {approving ? t('partners.approve') : t('common.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function ReasonDialog({ partnership, action, onClose }: { partnership: Partnership; action: 'reject' | 'suspend'; onClose(): void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const change = useMutation({
    mutationFn: async () => {
      const options = { params: { path: { id: partnership.id } }, body: { reason: reason.trim() || null } }
      return action === 'reject'
        ? unwrap(await api.POST('/api/v1/partnerships/{id}/reject', options))
        : unwrap(await api.POST('/api/v1/partnerships/{id}/suspend', options))
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['partnerships'] })
      onClose()
    },
  })
  return (
    <Dialog open title={`${t(`partners.${action}`)}: ${partnership.retailer.name}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          change.mutate()
        }}
      >
        <label className="field">
          <span>{t('partners.reason')} <small>{t('common.optional')}</small></span>
          <textarea className="input" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <FormError error={change.error} />
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button-danger" disabled={change.isPending}>
            {t(`partners.${action}`)}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
