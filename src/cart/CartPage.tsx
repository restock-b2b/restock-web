import { AlertTriangle, CheckCircle2, Package, ShoppingCart, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiError } from '../api/problem'
import {
  useAddresses,
  useCarts,
  useCheckout,
  useClearCart,
  useSetCartQuantity,
  type Cart,
  type CartLine,
} from '../catalog/queries'
import { errorMessage } from '../i18n'
import { ka, type Messages } from '../i18n/ka'
import { formatMoney, formatQuantity, formatUnitPrice, todayInTbilisi } from '../lib/format'
import { DateField } from '../components/DateField'
import { SelectValue } from '../components/SelectValue'

/**
 * The shop's carts, one per distributor, each checked out into its own order. Every amount is
 * the API's: a quantity change sends the new quantity and shows the repriced cart it returns.
 */
export function CartPage() {
  const { t } = useTranslation()
  const carts = useCarts()
  const [placed, setPlaced] = useState<string | null>(null)

  if (carts.isPending) return <p className="page-status">{t('common.loading')}</p>
  if (carts.isError) return <p className="page-status" role="alert">{t('cart.loadFailed')}</p>

  return (
    <div className="cart-page">
      <header className="cart-page-head">
        <h1>{t('cart.title')}</h1>
        {carts.data.length > 0 && <p>{t('cart.subtitle')}</p>}
      </header>

      {placed !== null && (
        <p className="card notice notice-success" role="status">
          <CheckCircle2 size={22} aria-hidden />
          <span>{t('cart.placed', { number: placed })}</span>
          <Link to="/orders" className="arrow-link">
            {t('cart.viewOrders')}
          </Link>
        </p>
      )}

      {carts.data.length === 0 ? (
        <div className="card empty-state">
          <ShoppingCart size={40} strokeWidth={1.5} aria-hidden />
          <p>{t('cart.empty')}</p>
          <Link to="/catalog" className="button button-primary">
            {t('cart.browse')}
          </Link>
        </div>
      ) : (
        carts.data.map((cart) => (
          <DistributorCart key={cart.distributor.id} cart={cart} onPlaced={(number) => setPlaced(number)} />
        ))
      )}
    </div>
  )
}

function DistributorCart({ cart, onPlaced }: { cart: Cart; onPlaced(orderNumber: string): void }) {
  const { t } = useTranslation()
  const clear = useClearCart()
  // Issues of the whole cart (an inactive partnership); line issues show on their line.
  const cartIssues = cart.issues.filter((issue) => !cart.lines.some((line) => line.issue?.code === issue.code))

  return (
    <section className="card cart" aria-labelledby={`cart-${cart.distributor.id}`}>
      <header className="cart-head">
        <h2 id={`cart-${cart.distributor.id}`}>{cart.distributor.name}</h2>
        <button
          type="button"
          className="link-button"
          disabled={clear.isPending}
          onClick={() => clear.mutate(cart.distributor.id)}
        >
          {t('cart.clear')}
        </button>
      </header>

      {cartIssues.map((issue) => (
        <p key={issue.code} className="cart-issue" role="alert">
          <AlertTriangle size={16} aria-hidden />
          {isKnownIssue(issue.code) ? t(`cart.issues.${issue.code}`, { min: '', available: '', unit: '' }) : issue.message}
        </p>
      ))}

      <table className="cart-lines">
        <thead>
          <tr>
            <th>{t('cart.columns.product')}</th>
            <th>{t('cart.columns.price')}</th>
            <th>{t('cart.columns.quantity')}</th>
            <th className="number">{t('cart.columns.total')}</th>
            <th>
              <span className="visually-hidden">{t('common.clear')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {cart.lines.map((line) => (
            <Line key={line.productId} distributorId={cart.distributor.id} line={line} />
          ))}
        </tbody>
      </table>

      <div className="cart-bottom">
        <CheckoutForm cart={cart} onPlaced={onPlaced} />
        <dl className="cart-totals">
          <dt>{t('cart.subtotal')}</dt>
          <dd>{formatMoney(cart.subtotal)}</dd>
          {Number(cart.discountTotal) > 0 && (
            <>
              <dt>{t('cart.discount')}</dt>
              <dd>−{formatMoney(cart.discountTotal)}</dd>
            </>
          )}
          <dt>{t('cart.vat')}</dt>
          <dd>{formatMoney(cart.vatTotal)}</dd>
          <dt className="cart-total">{t('cart.total')}</dt>
          <dd className="cart-total">{formatMoney(cart.total)}</dd>
        </dl>
      </div>
    </section>
  )
}

/** A cart line. The stepper saves at once; a typed quantity is saved on Enter or when leaving the field. */
function Line({ distributorId, line }: { distributorId: string; line: CartLine }) {
  const { t } = useTranslation()
  const setQuantity = useSetCartQuantity()
  const unit = t(`units.${line.unit}`)
  const quantity = Number(line.quantity)
  const step = line.unitsPerCase > 0 ? line.unitsPerCase : 1
  // A draft while typing. When the saved quantity changes (a step, or another tab), the draft follows.
  // The API sends "6.000"; the field shows "6".
  const shown = String(quantity)
  const [draft, setDraft] = useState(shown)
  const [saved, setSaved] = useState(shown)
  if (saved !== shown) {
    setSaved(shown)
    setDraft(shown)
  }

  const save = (next: number) => {
    if (Number.isFinite(next) && next !== quantity && next >= 0) {
      setQuantity.mutate({ distributorId, productId: line.productId, quantity: next })
    } else {
      setDraft(shown)
    }
  }

  return (
    <tr>
      <td>
        <div className="cart-product">
          <span className="cart-thumb">
            {line.imageUrl ? <img src={line.imageUrl} alt="" /> : <Package size={22} aria-hidden />}
          </span>
          <span>
            <strong>{line.name}</strong>
            <small>{t('product.sku', { sku: line.sku })}</small>
            {line.issue && (
              <small className={line.issue.blocking ? 'cart-line-issue' : 'cart-line-note'}>
                <AlertTriangle size={14} aria-hidden />
                {isKnownIssue(line.issue.code)
                  ? t(`cart.issues.${line.issue.code}`, {
                      min: formatQuantity(line.minOrderQty),
                      available: formatQuantity(line.availableQty),
                      unit,
                    })
                  : line.issue.message}
              </small>
            )}
            {setQuantity.isError && (
              <small className="cart-line-issue" role="alert">
                {errorMessage(setQuantity.error)}
              </small>
            )}
          </span>
        </div>
      </td>
      <td className="cart-price">
        {line.unitPrice == null ? '—' : `${formatUnitPrice(line.unitPrice)} ${t('product.perUnit', { unit })}`}
        {Number(line.discountPercent) > 0 && (
          <small className="badge badge-red">{t('product.discount', { percent: formatQuantity(line.discountPercent) })}</small>
        )}
      </td>
      <td>
        <div className="stepper cart-stepper">
          <button
            type="button"
            aria-label={t('product.decrease')}
            disabled={setQuantity.isPending || quantity - step < Number(line.minOrderQty)}
            onClick={() => save(quantity - step)}
          >
            −
          </button>
          <input
            type="number"
            inputMode="decimal"
            aria-label={`${t('product.quantity')}: ${line.name}`}
            min={0}
            step={step}
            value={draft}
            disabled={setQuantity.isPending}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => save(Number(draft))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') save(Number(draft))
            }}
          />
          <button type="button" aria-label={t('product.increase')} disabled={setQuantity.isPending} onClick={() => save(quantity + step)}>
            +
          </button>
        </div>
      </td>
      <td className="number">
        <strong>{formatMoney(line.lineTotal)}</strong>
        <small>{t('cart.lineVat', { amount: formatMoney(line.lineVat) })}</small>
      </td>
      <td>
        <button
          type="button"
          className="icon-button"
          aria-label={t('cart.remove', { name: line.name })}
          disabled={setQuantity.isPending}
          onClick={() => setQuantity.mutate({ distributorId, productId: line.productId, quantity: 0 })}
        >
          <Trash2 size={18} aria-hidden />
        </button>
      </td>
    </tr>
  )
}

type IssueCode = keyof Messages['cart']['issues']

/** Whether the API's issue code has a translation; a code added later shows the API's English message. */
function isKnownIssue(code: string): code is IssueCode {
  return Object.hasOwn(ka.cart.issues, code)
}

/** Address, preferred date and note, and the button that places the order. */
function CheckoutForm({ cart, onPlaced }: { cart: Cart; onPlaced(orderNumber: string): void }) {
  const { t } = useTranslation()
  const addresses = useAddresses()
  const checkout = useCheckout()
  const fallbackAddress = addresses.data?.find((a) => a.isDefault)?.id ?? addresses.data?.[0]?.id ?? ''
  const [addressId, setAddressId] = useState<string | null>(null)
  const [date, setDate] = useState('')
  const [note, setNote] = useState('')
  // One key per attempt. Kept when the request may not have reached the API (a network error), so
  // pressing the button again retries the same attempt; replaced once the API has answered.
  const [attemptKey, setAttemptKey] = useState(() => crypto.randomUUID())

  const deliveryAddressId = addressId ?? fallbackAddress

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    checkout.mutate(
      {
        distributorId: cart.distributor.id,
        deliveryAddressId,
        requestedDeliveryDate: date || null,
        note: note.trim() || null,
        idempotencyKey: attemptKey,
      },
      {
        onSuccess: (order) => {
          setAttemptKey(crypto.randomUUID())
          onPlaced(order.orderNumber)
        },
        onError: (error) => {
          if (error instanceof ApiError) setAttemptKey(crypto.randomUUID())
        },
      },
    )
  }

  if (addresses.data?.length === 0) {
    return <p className="cart-checkout">{t('cart.noAddress')}</p>
  }

  return (
    <form className="cart-checkout" onSubmit={submit}>
      <label className="field">
        {t('cart.address')}
        <select className="select" value={deliveryAddressId} required onChange={(event) => setAddressId(event.target.value)}><SelectValue />
          {addresses.data?.map((address) => (
            <option key={address.id} value={address.id}>
              {address.label} — {address.line1}, {address.city}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {t('cart.deliveryDate')}
        <DateField min={todayInTbilisi()} value={date} onChange={setDate} clearable />
      </label>
      <label className="field cart-note">
        {t('cart.note')}
        <textarea className="input" maxLength={2000} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      {checkout.isError && (
        <p className="cart-note" role="alert">
          {errorMessage(checkout.error)}
        </p>
      )}
      <button type="submit" className="button button-primary" disabled={!cart.canCheckout || !deliveryAddressId || checkout.isPending}>
        {t('cart.checkout')}
      </button>
    </form>
  )
}
