import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { api } from '../api/client'
import { ApiError, unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { useCurrentUser } from '../auth/context'
import { Dialog, FormError, LoadState, PageHeader, StatusBadge } from '../components/ui'
import { formatDate, formatDateTime, formatMoney, formatQuantity, formatUnitPrice } from '../lib/format'
import { orderStatusTone, paymentStatusTone } from './status'
import { columnLabels } from '../lib/columnLabels'
import { SelectValue } from '../components/SelectValue'

type Schemas = components['schemas']
type Order = Schemas['OrderDetail']
type OrderStatus = Schemas['OrderStatus']
/** The statuses an order can be moved to, and so the actions the page can offer. */
type Action = Exclude<OrderStatus, 'draft' | 'placed'>

const paymentMethods: Schemas['PaymentMethod'][] = ['bank_transfer', 'cash', 'card', 'credit']
/** Orders a waybill can be issued for: the goods are about to leave or have left. */
const waybillStatuses: OrderStatus[] = ['confirmed', 'preparing', 'shipped']
/** Orders that still represent money owed (the API's `OrderWorkflow.Open`). */
const payableStatuses: OrderStatus[] = ['placed', 'confirmed', 'preparing', 'shipped', 'delivered']

/**
 * One order, for either side. The buttons are exactly the API's `availableActions` for the
 * caller, so the page never offers a step the API would refuse; paying and waybills are offered
 * to the seller when its permissions and the order's status allow them.
 */
export function OrderPage() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const order = useQuery({
    queryKey: ['orders', 'detail', id],
    queryFn: async () => unwrap(await api.GET('/api/v1/orders/{id}', { params: { path: { id } } })),
  })

  if (order.isPending) return <LoadState />
  if (order.isError) {
    const missing = order.error instanceof ApiError && order.error.status === 404
    return <LoadState failed message={missing ? t('orderPage.notFound') : undefined} />
  }
  return <OrderView order={order.data} />
}

function OrderView({ order }: { order: Order }) {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const seller = order.side === 'seller'
  const canPay = seller && user.permissions.includes('payments.record') && payableStatuses.includes(order.status) && Number(order.balanceDue) > 0
  const canWaybill = seller && user.permissions.includes('waybills.create') && waybillStatuses.includes(order.status)

  return (
    <div>
      <Link to="/orders" className="back-link">
        <ArrowLeft size={16} aria-hidden />
        {t('orderPage.back')}
      </Link>
      <PageHeader
        title={t('orderPage.title', { number: order.orderNumber })}
        subtitle={order.placedAt ? t('orderPage.placedAt', { date: formatDateTime(order.placedAt) }) : undefined}
        actions={
          <>
            <StatusBadge tone={orderStatusTone[order.status]}>{t(`orderStatus.${order.status}`)}</StatusBadge>
            <StatusBadge tone={paymentStatusTone[order.paymentStatus]}>{t(`paymentStatus.${order.paymentStatus}`)}</StatusBadge>
          </>
        }
      />

      <div className="two-columns">
        <div className="stack">
          <Lines order={order} />
          <History orderId={order.id} />
        </div>
        <div className="stack">
          {(order.availableActions.length > 0 || canPay || canWaybill) && (
            <section className="card panel">
              <h2>{t('orderPage.actionsTitle')}</h2>
              <div className="page-header-actions">
                {order.availableActions
                  .filter((action): action is Action => action !== 'draft' && action !== 'placed')
                  .map((action) => (
                    <ActionButton key={action} order={order} action={action} />
                  ))}
                {canPay && <PaymentButton order={order} />}
                {canWaybill && <WaybillButton order={order} />}
              </div>
            </section>
          )}
          <Facts order={order} />
          <Payments orderId={order.id} />
        </div>
      </div>
    </div>
  )
}

function Lines({ order }: { order: Order }) {
  const { t } = useTranslation()
  return (
    <section className="card table-card">
      <table className="table" ref={columnLabels}>
        <caption className="visually-hidden">{t('orderPage.lines')}</caption>
        <thead>
          <tr>
            <th>{t('cart.columns.product')}</th>
            <th className="number">{t('cart.columns.quantity')}</th>
            <th className="number">{t('cart.columns.price')}</th>
            <th className="number">{t('cart.columns.total')}</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((line) => (
            <tr key={`${line.sku}-${line.productId}`}>
              <td>
                {line.productName}
                <small>{t('product.sku', { sku: line.sku })}</small>
              </td>
              <td className="number">
                {formatQuantity(line.quantity)} {t(`units.${line.unit}`)}
              </td>
              <td className="number">
                {formatUnitPrice(line.unitPrice)}
                {Number(line.discountPercent) > 0 && <small>{t('product.discount', { percent: formatQuantity(line.discountPercent) })}</small>}
              </td>
              <td className="number">
                {formatMoney(line.lineTotal)}
                <small>{t('cart.lineVat', { amount: formatMoney(line.lineVat) })}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="cart-bottom order-totals">
        <span />
        <dl className="cart-totals">
          <dt>{t('cart.subtotal')}</dt>
          <dd>{formatMoney(order.subtotal)}</dd>
          {Number(order.discountTotal) > 0 && (
            <>
              <dt>{t('cart.discount')}</dt>
              <dd>−{formatMoney(order.discountTotal)}</dd>
            </>
          )}
          <dt>{t('cart.vat')}</dt>
          <dd>{formatMoney(order.vatTotal)}</dd>
          <dt className="cart-total">{t('cart.total')}</dt>
          <dd className="cart-total">{formatMoney(order.total)}</dd>
          <dt>{t('orderPage.paid')}</dt>
          <dd>{formatMoney(order.amountPaid)}</dd>
          <dt>{t('orderPage.balance')}</dt>
          <dd>{formatMoney(order.balanceDue)}</dd>
        </dl>
      </div>
    </section>
  )
}

function Facts({ order }: { order: Order }) {
  const { t } = useTranslation()
  const address = order.deliveryAddress
  return (
    <section className="card panel">
      <dl className="facts">
        <dt>{t('orderPage.retailer')}</dt>
        <dd>{order.retailer.name}</dd>
        <dt>{t('orderPage.distributor')}</dt>
        <dd>{order.distributor.name}</dd>
        {address && (
          <>
            <dt>{t('orderPage.deliveryAddress')}</dt>
            <dd>
              {address.label}: {address.line1}, {address.city}
              {address.contactName && <small> · {address.contactName}</small>}
            </dd>
          </>
        )}
        {order.requestedDeliveryDate && (
          <>
            <dt>{t('orderPage.requestedDate')}</dt>
            <dd>{formatDate(order.requestedDeliveryDate)}</dd>
          </>
        )}
        {order.warehouse && (
          <>
            <dt>{t('orderPage.warehouse')}</dt>
            <dd>{order.warehouse}</dd>
          </>
        )}
        <dt>{t('orderPage.paymentTerm')}</dt>
        <dd>{order.paymentTermDays > 0 ? t('orderPage.paymentDays', { days: order.paymentTermDays }) : t('orderPage.onDelivery')}</dd>
        {order.dueDate && (
          <>
            <dt>{t('orderPage.dueDate')}</dt>
            <dd>
              {formatDate(order.dueDate)} {order.isOverdue && <StatusBadge tone="red">{t('orderPage.overdue')}</StatusBadge>}
            </dd>
          </>
        )}
        {order.customerNote && (
          <>
            <dt>{t('orderPage.customerNote')}</dt>
            <dd>{order.customerNote}</dd>
          </>
        )}
        {order.cancelReason && (
          <>
            <dt>{t('orderPage.cancelReason')}</dt>
            <dd>{order.cancelReason}</dd>
          </>
        )}
      </dl>
    </section>
  )
}

function History({ orderId }: { orderId: string }) {
  const { t } = useTranslation()
  const history = useQuery({
    queryKey: ['orders', 'history', orderId],
    queryFn: async () => unwrap(await api.GET('/api/v1/orders/{id}/history', { params: { path: { id: orderId } } })),
  })
  if (!history.data?.length) return null
  return (
    <section className="card panel">
      <h2>{t('orderPage.history')}</h2>
      <ol className="timeline">
        {history.data.map((entry) => (
          <li key={`${entry.at}-${entry.to}`}>
            <StatusBadge tone={orderStatusTone[entry.to]}>{t(`orderStatus.${entry.to}`)}</StatusBadge>
            <span>
              {formatDateTime(entry.at)}
              {entry.changedBy && ` · ${entry.changedBy}`}
            </span>
            {entry.note && <p>{entry.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  )
}

function Payments({ orderId }: { orderId: string }) {
  const { t } = useTranslation()
  const payments = useQuery({
    queryKey: ['orders', 'payments', orderId],
    queryFn: async () => unwrap(await api.GET('/api/v1/orders/{id}/payments', { params: { path: { id: orderId } } })),
  })
  if (!payments.data) return null
  return (
    <section className="card panel">
      <h2>{t('orderPage.payments')}</h2>
      {payments.data.length === 0 ? (
        <p className="muted">{t('orderPage.noPayments')}</p>
      ) : (
        <ul className="plain-list">
          {payments.data.map((payment) => (
            <li key={payment.id}>
              <strong>{formatMoney(payment.amount)}</strong> · {t(`paymentMethod.${payment.method}`)}
              <small>
                {formatDateTime(payment.paidAt)}
                {payment.reference && ` · ${payment.reference}`}
                {payment.recordedBy && ` · ${payment.recordedBy}`}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Puts the order the API returned into the cache, and refreshes what the change affects. */
function useOrderUpdated() {
  const queryClient = useQueryClient()
  return (order: Order) => {
    queryClient.setQueryData(['orders', 'detail', order.id], order)
    void queryClient.invalidateQueries({ queryKey: ['orders'], predicate: (query) => query.queryKey[1] !== 'detail' })
  }
}

/** A status change with an optional note (a reason, when rejecting or cancelling). */
function ActionButton({ order, action }: { order: Order; action: Action }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const updated = useOrderUpdated()
  const stopping = action === 'rejected' || action === 'cancelled'

  const change = useMutation({
    mutationFn: async () => {
      const path = { id: order.id }
      const body = { note: note.trim() || null }
      switch (action) {
        case 'confirmed':
          return unwrap(await api.POST('/api/v1/orders/{id}/confirm', { params: { path }, body }))
        case 'rejected':
          return unwrap(await api.POST('/api/v1/orders/{id}/reject', { params: { path }, body }))
        case 'cancelled':
          return unwrap(await api.POST('/api/v1/orders/{id}/cancel', { params: { path }, body }))
        case 'preparing':
        case 'shipped':
        case 'delivered':
          return unwrap(await api.POST('/api/v1/orders/{id}/status', { params: { path }, body: { status: action, note: body.note } }))
      }
    },
    onSuccess: (result) => {
      updated(result)
      setOpen(false)
      setNote('')
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    change.mutate()
  }

  return (
    <>
      <button type="button" className={stopping ? 'button button-danger' : 'button button-primary'} onClick={() => setOpen(true)}>
        {t(`orderPage.actions.${action}`)}
      </button>
      <Dialog open={open} title={t(`orderPage.actions.${action}`)} onClose={() => setOpen(false)}>
        <form onSubmit={submit}>
          <label className="field">
            <span>{stopping ? t('orderPage.reason') : t('orderPage.note')} <small>{t('common.optional')}</small></span>
            <textarea className="input" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <FormError error={change.error} />
          <div className="dialog-actions">
            <button type="button" className="button button-secondary" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="submit" className={stopping ? 'button button-danger' : 'button button-primary'} disabled={change.isPending}>
              {t(`orderPage.actions.${action}`)}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  )
}

function PaymentButton({ order }: { order: Order }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const updated = useOrderUpdated()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(order.balanceDue)
  const [method, setMethod] = useState<Schemas['PaymentMethod']>('bank_transfer')
  const [reference, setReference] = useState('')

  const record = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/v1/orders/{id}/payments', {
          params: { path: { id: order.id } },
          body: { amount, method, reference: reference.trim() || null },
        }),
      ),
    onSuccess: (result) => {
      updated(result)
      void queryClient.invalidateQueries({ queryKey: ['orders', 'payments', order.id] })
      setOpen(false)
    },
  })

  return (
    <>
      <button type="button" className="button button-secondary" onClick={() => setOpen(true)}>
        {t('orderPage.recordPayment')}
      </button>
      <Dialog open={open} title={t('orderPage.recordPayment')} onClose={() => setOpen(false)}>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            record.mutate()
          }}
        >
          <label className="field">
            {t('orderPage.amount')}
            <input className="input" type="number" min="0.01" step="0.01" max={order.balanceDue} required value={amount} onChange={(e) => setAmount(e.target.value)} />
            <small>
              {t('orderPage.balance')}: {formatMoney(order.balanceDue)}
            </small>
          </label>
          <label className="field">
            {t('orderPage.method')}
            <select className="select" value={method} onChange={(e) => setMethod(e.target.value as Schemas['PaymentMethod'])}><SelectValue />
              {paymentMethods.map((m) => (
                <option key={m} value={m}>
                  {t(`paymentMethod.${m}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('orderPage.reference')} <small>{t('common.optional')}</small></span>
            <input className="input" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
          </label>
          <FormError error={record.error} labels={{ amount: t('orderPage.amount') }} />
          <div className="dialog-actions">
            <button type="button" className="button button-secondary" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="button button-primary" disabled={record.isPending}>
              {t('common.save')}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  )
}

function WaybillButton({ order }: { order: Order }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ driverName: '', driverTaxId: '', carNumber: '', transportCost: '0' })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })

  const create = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/api/v1/orders/{orderId}/waybill', { params: { path: { orderId: order.id } }, body: form })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['waybills'] }),
  })

  const labels = {
    driverName: t('orderPage.driverName'),
    driverTaxId: t('orderPage.driverTaxId'),
    carNumber: t('orderPage.carNumber'),
    transportCost: t('orderPage.transportCost'),
  }

  return (
    <>
      <button type="button" className="button button-secondary" onClick={() => setOpen(true)}>
        {t('orderPage.createWaybill')}
      </button>
      <Dialog open={open} title={t('orderPage.waybill')} onClose={() => setOpen(false)}>
        {create.isSuccess ? (
          <div className="dialog-body">
            <p className="form-success">{t('orderPage.waybillCreated')}</p>
            <div className="dialog-actions">
              <Link to="/waybills" className="button button-primary">
                {t('orderPage.openWaybills')}
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              create.mutate()
            }}
          >
            <div className="form-grid">
              <label className="field">
                {labels.driverName}
                <input className="input" required value={form.driverName} onChange={set('driverName')} />
              </label>
              <label className="field">
                {labels.driverTaxId}
                <input className="input" required inputMode="numeric" value={form.driverTaxId} onChange={set('driverTaxId')} />
              </label>
              <label className="field">
                {labels.carNumber}
                <input className="input" required value={form.carNumber} onChange={set('carNumber')} />
              </label>
              <label className="field">
                {labels.transportCost}
                <input className="input" type="number" min="0" step="0.01" required value={form.transportCost} onChange={set('transportCost')} />
              </label>
            </div>
            <FormError error={create.error} labels={labels} />
            <div className="dialog-actions">
              <button type="button" className="button button-secondary" onClick={() => setOpen(false)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="button button-primary" disabled={create.isPending}>
                {t('orderPage.createWaybill')}
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  )
}
