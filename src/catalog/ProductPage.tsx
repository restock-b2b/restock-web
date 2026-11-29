import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, BadgeCheck, Package } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { api } from '../api/client'
import { ApiError, unwrap } from '../api/problem'
import { LoadState } from '../components/ui'
import { errorMessage, type Language } from '../i18n'
import { formatMoney, formatQuantity, formatUnitPrice } from '../lib/format'
import { localizedName } from '../lib/localized'
import { AddToCart } from './ProductCard'
import type { CatalogProduct } from './queries'

/**
 * A catalog product as the shop sees it: images, description, every price tier with the shop's
 * price, and an exact quote for any quantity, calculated by the API (tier, discount, VAT).
 */
export function ProductPage() {
  const { id = '' } = useParams()
  const { t, i18n } = useTranslation()
  const language = (i18n.resolvedLanguage ?? 'ka') as Language
  const detail = useQuery({
    queryKey: ['catalog', 'product', id],
    queryFn: async () => unwrap(await api.GET('/api/v1/catalog/products/{id}', { params: { path: { id } } })),
  })
  const [imageIndex, setImageIndex] = useState(0)

  if (detail.isPending) return <LoadState />
  if (detail.isError) {
    const missing = detail.error instanceof ApiError && detail.error.status === 404
    return <LoadState failed message={missing ? t('productPage.notFound') : undefined} />
  }

  const { product, description, images, tiers } = detail.data
  const unit = t(`units.${product.unit}`)
  const image = images[imageIndex] ?? images[0]

  return (
    <div>
      <Link to="/catalog" className="back-link">
        <ArrowLeft size={16} aria-hidden />
        {t('productPage.back')}
      </Link>

      <div className="product-detail">
        <div className="product-gallery">
          <div className="card product-media">
            {image ? <img src={image} alt="" /> : <Package size={96} strokeWidth={1} aria-hidden />}
          </div>
          {images.length > 1 && (
            <div className="product-thumbs">
              {images.map((url, index) => (
                <button key={url} type="button" aria-current={index === imageIndex} aria-label={`${index + 1}`} onClick={() => setImageIndex(index)}>
                  <img src={url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="product-info">
          <div>
            <span className="product-distributor">
              <BadgeCheck size={15} aria-hidden />
              {product.distributor.name}
            </span>
            <h1>{localizedName(language, product.name, product.nameEn)}</h1>
          </div>

          <dl className="facts">
            <dt>SKU</dt>
            <dd>{product.sku}</dd>
            {product.brand && (
              <>
                <dt>{t('productPage.brand')}</dt>
                <dd>{product.brand}</dd>
              </>
            )}
            <dt>{t('productPage.category')}</dt>
            <dd>{localizedName(language, product.category, product.categoryEn)}</dd>
            {product.barcode && (
              <>
                <dt>{t('productPage.barcode')}</dt>
                <dd>{product.barcode}</dd>
              </>
            )}
            <dt>{t('productPage.unitsPerCase')}</dt>
            <dd>
              {product.unitsPerCase} {unit}
            </dd>
            <dt>{t('productPage.vatRate')}</dt>
            <dd>{formatQuantity(product.vatRate)}%</dd>
          </dl>

          <div className="card panel">
            <div className="product-meta">
              <span>{t('product.minOrder', { quantity: formatQuantity(product.minOrderQty), unit })}</span>
              {product.inStock ? (
                <span className="product-stock">{t('product.available', { quantity: formatQuantity(product.availableQty), unit })}</span>
              ) : (
                <span className="product-stock out">{t('product.outOfStock')}</span>
              )}
            </div>
            {tiers.length > 0 && (
              <table className="tier-table">
                <caption className="visually-hidden">{t('productPage.tiers')}</caption>
                <thead>
                  <tr>
                    <th>{t('productPage.tiers')}</th>
                    <th>{t('productPage.listPrice')}</th>
                    <th>{t('productPage.yourPrice')}</th>
                  </tr>
                </thead>
                <tbody>
                  {tiers.map((tier) => (
                    <tr key={tier.minQuantity}>
                      <td>{t('productPage.tierFrom', { quantity: formatQuantity(tier.minQuantity), unit })}</td>
                      <td>{formatUnitPrice(tier.listPrice)}</td>
                      <td>
                        <strong>{formatUnitPrice(tier.yourPrice)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="vat-note">{t('catalog.vatNote')}</p>
          </div>

          <Quote product={product} />

          <AddToCart product={product} disabled={!product.inStock || product.yourPrice == null} />

          {description && (
            <section>
              <h2 className="caps">{t('productPage.description')}</h2>
              <p className="product-description">{description}</p>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

/** The exact price of a quantity, as the API will charge it. */
function Quote({ product }: { product: CatalogProduct }) {
  const { t } = useTranslation()
  const [quantity, setQuantity] = useState(product.minOrderQty.replace(/\.?0+$/, ''))
  // Typing "120" asks for 1, 12 and 120 one after another; deferring keeps only the latest.
  const deferred = useDeferredValue(quantity)
  const valid = Number(deferred) > 0
  const quote = useQuery({
    queryKey: ['catalog', 'quote', product.id, deferred],
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/catalog/products/{id}/price', { params: { path: { id: product.id }, query: { quantity: deferred } } })),
    enabled: valid && product.yourPrice != null,
  })

  return (
    <section className="card panel">
      <h2>{t('productPage.quote')}</h2>
      <div className="quote">
        <label className="field">
          {t('product.quantity')}
          <input className="input" type="number" min={0} inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          <small>{t('productPage.quoteHint')}</small>
        </label>
        {quote.data && (
          <dl className="facts">
            <dt>{t('productPage.net')}</dt>
            <dd>{formatMoney(quote.data.net)}</dd>
            <dt>{t('productPage.vat', { rate: formatQuantity(quote.data.vatRate) })}</dt>
            <dd>{formatMoney(quote.data.vat)}</dd>
            <dt>
              <strong>{t('productPage.total')}</strong>
            </dt>
            <dd>
              <strong>{formatMoney(quote.data.total)}</strong>
            </dd>
          </dl>
        )}
        {quote.isError && <p role="alert">{errorMessage(quote.error)}</p>}
      </div>
    </section>
  )
}
