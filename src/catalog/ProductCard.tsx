import { BadgeCheck, Check, Package, ShoppingCart } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { errorMessage, type Language } from '../i18n'
import { formatQuantity, formatUnitPrice } from '../lib/format'
import { localizedName } from '../lib/localized'
import { useAddToCart, type CatalogProduct } from './queries'

/**
 * A product tile: image, stock, name, distributor, the shop's price next to the list price, the
 * minimum order, and a quantity stepper with "add to cart".
 *
 * Every figure comes from the API as computed for this shop; the card formats, never calculates.
 */
export function ProductCard({ product }: { product: CatalogProduct }) {
  const { t, i18n } = useTranslation()
  const language = (i18n.resolvedLanguage ?? 'ka') as Language
  const unit = t(`units.${product.unit}`)
  const discounted = Number(product.discountPercent) > 0 && product.listPrice !== product.yourPrice
  const orderable = product.inStock && product.yourPrice != null

  return (
    <article className="card product-card">
      <div className="product-media">
        {product.imageUrl ? (
          <img src={product.imageUrl} alt="" loading="lazy" />
        ) : (
          <Package size={56} strokeWidth={1.2} aria-hidden />
        )}
        {discounted && (
          <span className="badge badge-red">{t('product.discount', { percent: formatQuantity(product.discountPercent) })}</span>
        )}
      </div>

      <div className="product-meta">
        <span>{t('product.sku', { sku: product.sku })}</span>
        {product.inStock ? (
          <span className="product-stock">{t('product.available', { quantity: formatQuantity(product.availableQty), unit })}</span>
        ) : (
          <span className="product-stock out">{t('product.outOfStock')}</span>
        )}
      </div>

      <h3 className="product-name">
        <Link to={`/catalog/${product.id}`}>{localizedName(language, product.name, product.nameEn)}</Link>
      </h3>
      <span className="product-distributor">
        <BadgeCheck size={15} aria-hidden />
        {product.distributor.name}
      </span>

      <div className="product-price">
        {product.yourPrice == null ? (
          <span className="product-price-line">{t('product.noPrice')}</span>
        ) : (
          <div className="product-price-line">
            <strong>{formatUnitPrice(product.yourPrice)}</strong>
            {discounted && <s>{formatUnitPrice(product.listPrice)}</s>}
            <small>{t('product.perUnit', { unit })}</small>
          </div>
        )}
        <p className="product-moq">{t('product.minOrder', { quantity: formatQuantity(product.minOrderQty), unit })}</p>
      </div>

      <AddToCart product={product} disabled={!orderable} />
    </article>
  )
}

/** The stepper and "add to cart" button. Starts at the minimum order and steps by whole cases. */
export function AddToCart({ product, disabled }: { product: CatalogProduct; disabled: boolean }) {
  const { t } = useTranslation()
  const minimum = Number(product.minOrderQty)
  const step = product.unitsPerCase > 0 ? product.unitsPerCase : 1
  const [quantity, setQuantity] = useState(minimum)
  const add = useAddToCart()
  const [added, setAdded] = useState(false)

  const valid = Number.isFinite(quantity) && quantity >= minimum
  const name = `qty-${product.id}`

  function submit() {
    setAdded(false)
    add.mutate(
      { product, quantity },
      {
        onSuccess: () => {
          setAdded(true)
          window.setTimeout(() => setAdded(false), 2000)
        },
      },
    )
  }

  return (
    <div className="product-actions">
      <div className="stepper">
        <button
          type="button"
          aria-label={t('product.decrease')}
          aria-controls={name}
          disabled={disabled || quantity - step < minimum}
          onClick={() => setQuantity(quantity - step)}
        >
          −
        </button>
        <input
          id={name}
          type="number"
          inputMode="decimal"
          aria-label={t('product.quantity')}
          min={minimum}
          step={step}
          value={Number.isFinite(quantity) ? quantity : ''}
          disabled={disabled}
          onChange={(event) => setQuantity(event.target.valueAsNumber)}
        />
        <button
          type="button"
          aria-label={t('product.increase')}
          aria-controls={name}
          disabled={disabled}
          onClick={() => setQuantity((Number.isFinite(quantity) ? quantity : minimum) + step)}
        >
          +
        </button>
      </div>
      <button type="button" className="button button-primary" disabled={disabled || !valid || add.isPending} onClick={submit}>
        {added ? <Check size={18} aria-hidden /> : <ShoppingCart size={18} aria-hidden />}
        {added ? t('product.added') : t('product.addToCart')}
      </button>
      {add.isError && (
        <p className="product-error" role="alert">
          {errorMessage(add.error)}
        </p>
      )}
    </div>
  )
}
