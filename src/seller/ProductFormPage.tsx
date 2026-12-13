import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { useCurrentUser } from '../auth/context'
import { useCatalogCategories, type CategoryNode } from '../catalog/queries'
import { FormError, LoadState, PageHeader, StatusBadge } from '../components/ui'
import { errorMessage, type Language } from '../i18n'
import { formatQuantity } from '../lib/format'
import { localizedName } from '../lib/localized'
import { fileBody } from '../lib/upload'
import { SelectValue } from '../components/SelectValue'

type Schemas = components['schemas']
type ProductDetail = Schemas['ProductDetail']
type Unit = Schemas['UnitOfMeasure']

const units: Unit[] = ['pcs', 'kg', 'g', 'l', 'ml', 'm', 'pack', 'case']

/** `/products/new` creates a product; `/products/:id` shows and edits one. */
export function ProductFormPage() {
  const { id } = useParams()
  const { t } = useTranslation()
  const product = useQuery({
    queryKey: ['products', 'detail', id],
    queryFn: async () => unwrap(await api.GET('/api/v1/products/{id}', { params: { path: { id: id! } } })),
    enabled: id !== undefined,
  })

  if (id !== undefined && product.isPending) return <LoadState />
  if (id !== undefined && product.isError) return <LoadState failed />
  // Keyed by the product, so the form starts over with its values when they are loaded or saved.
  return (
    <div>
      <Link to="/products" className="back-link">
        <ArrowLeft size={16} aria-hidden />
        {t('products.title')}
      </Link>
      <ProductForm key={product.data?.id ?? 'new'} product={product.data} />
    </div>
  )
}

/** Field values while editing: numbers are kept as typed text until they are sent. */
interface Draft {
  sku: string
  name: string
  nameEn: string
  description: string
  categoryId: string
  brand: string
  barcode: string
  unit: Unit
  unitsPerCase: string
  minOrderQty: string
  vatRate: string
}

function draftOf(product: ProductDetail | undefined): Draft {
  return {
    sku: product?.sku ?? '',
    name: product?.name ?? '',
    nameEn: product?.nameEn ?? '',
    description: product?.description ?? '',
    categoryId: product?.categoryId ?? '',
    brand: product?.brand ?? '',
    barcode: product?.barcode ?? '',
    unit: product?.unit ?? 'pcs',
    unitsPerCase: String(product?.unitsPerCase ?? 1),
    minOrderQty: product ? formatPlain(product.minOrderQty) : '1',
    vatRate: product ? formatPlain(product.vatRate) : '18',
  }
}

/** "12.000" → "12", for an input that is edited as text. */
const formatPlain = (value: string) => String(Number(value))

function ProductForm({ product }: { product: ProductDetail | undefined }) {
  const { t, i18n } = useTranslation()
  const language = (i18n.resolvedLanguage ?? 'ka') as Language
  const canWrite = useCurrentUser().permissions.includes('products.write')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const categories = useCatalogCategories()
  const [draft, setDraft] = useState(() => draftOf(product))
  // Pictures chosen before a new product exists; uploaded right after it is created.
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([])
  const set = (key: keyof Draft) => (e: { target: { value: string } }) => setDraft({ ...draft, [key]: e.target.value })

  const save = useMutation({
    mutationFn: async () => {
      // Brands are shared and matched by name: POST returns the existing brand or creates it.
      const brandName = draft.brand.trim()
      const brandId = brandName ? unwrap(await api.POST('/api/v1/brands', { body: { name: brandName } })).id : null
      const body = {
        sku: draft.sku.trim(),
        name: draft.name.trim(),
        nameEn: draft.nameEn.trim() || null,
        description: draft.description.trim() || null,
        categoryId: draft.categoryId,
        brandId,
        barcode: draft.barcode.trim() || null,
        unit: draft.unit,
        unitsPerCase: Number(draft.unitsPerCase),
        minOrderQty: draft.minOrderQty,
        vatRate: draft.vatRate,
      }
      if (product) return unwrap(await api.PUT('/api/v1/products/{id}', { params: { path: { id: product.id } }, body }))

      const created = unwrap(await api.POST('/api/v1/products', { body }))
      // One at a time, so the first picture chosen becomes the primary one. The product exists
      // by now, so a picture the server refuses does not undo it: the product's page then shows
      // what was uploaded, and the rest can be added there.
      for (const { file } of pendingImages) {
        const { error } = await api.POST('/api/v1/products/{id}/images/upload', { params: { path: { id: created.id } }, ...fileBody(file) })
        if (error) break
      }
      return unwrap(await api.GET('/api/v1/products/{id}', { params: { path: { id: created.id } } }))
    },
    onSuccess: async (saved) => {
      queryClient.setQueryData(['products', 'detail', saved.id], saved)
      await queryClient.invalidateQueries({ queryKey: ['products', 'list'] })
      if (!product) await navigate(`/products/${saved.id}`, { replace: true })
    },
  })

  const labels: Record<string, string> = {
    sku: t('products.form.sku'),
    name: t('products.form.name'),
    nameEn: t('products.form.nameEn'),
    description: t('products.form.description'),
    categoryId: t('products.form.category'),
    barcode: t('products.form.barcode'),
    unit: t('products.form.unit'),
    unitsPerCase: t('products.form.unitsPerCase'),
    minOrderQty: t('products.form.minOrderQty'),
    vatRate: t('products.form.vatRate'),
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <>
      <PageHeader title={product ? product.name : t('products.form.titleNew')} subtitle={product?.sku} />
      <div className="two-columns">
        <form className="card panel" onSubmit={submit}>
          <fieldset className="form-grid plain-fieldset" disabled={!canWrite}>
            <label className="field">
              {labels.sku}
              <input className="input" required maxLength={64} value={draft.sku} onChange={set('sku')} />
            </label>
            <label className="field">
              <span>{labels.barcode} <small>{t('common.optional')}</small></span>
              <input className="input" inputMode="numeric" pattern="[0-9]{8,14}" value={draft.barcode} onChange={set('barcode')} />
            </label>
            <label className="field wide">
              {labels.name}
              <input className="input" required maxLength={255} value={draft.name} onChange={set('name')} />
            </label>
            <label className="field wide">
              <span>{labels.nameEn} <small>{t('common.optional')}</small></span>
              <input className="input" maxLength={255} value={draft.nameEn} onChange={set('nameEn')} />
            </label>
            <label className="field">
              {labels.categoryId}
              <select className="select" required value={draft.categoryId} onChange={set('categoryId')}><SelectValue />
                <option value="" disabled />
                {flatten(categories.data ?? []).map(({ node, depth }) => (
                  <option key={node.id} value={node.id}>
                    {'  '.repeat(depth)}
                    {localizedName(language, node.name, node.nameEn)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('products.form.brand')} <small>{t('common.optional')}</small></span>
              <input className="input" maxLength={100} value={draft.brand} onChange={set('brand')} />
              <small>{t('products.form.brandHint')}</small>
            </label>
            <label className="field">
              {labels.unit}
              <select className="select" value={draft.unit} onChange={set('unit')}><SelectValue />
                {units.map((unit) => (
                  <option key={unit} value={unit}>
                    {t(`units.${unit}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {labels.unitsPerCase}
              <input className="input" type="number" min={1} step={1} required value={draft.unitsPerCase} onChange={set('unitsPerCase')} />
            </label>
            <label className="field">
              {labels.minOrderQty}
              <input className="input" type="number" min="0.001" step="any" required value={draft.minOrderQty} onChange={set('minOrderQty')} />
            </label>
            <label className="field">
              {labels.vatRate}
              <input className="input" type="number" min={0} max={100} step="any" required value={draft.vatRate} onChange={set('vatRate')} />
            </label>
            <label className="field wide">
              <span>{labels.description} <small>{t('common.optional')}</small></span>
              <textarea className="input" rows={4} value={draft.description} onChange={set('description')} />
            </label>
            <div className="wide">
              <FormError error={save.error} labels={labels} />
              {save.isSuccess && !save.isPending && <p className="form-success">{t('common.saved')}</p>}
            </div>
            {canWrite && (
              <div className="wide">
                <button type="submit" className="button button-primary" disabled={save.isPending}>
                  {t('common.save')}
                </button>
              </div>
            )}
          </fieldset>
        </form>

        {!product && canWrite && <NewProductImages images={pendingImages} onChange={setPendingImages} />}
        {product && (
          <div className="stack">
          <ProductImages product={product} canWrite={canWrite} />
          <section className="card panel">
            <h2>{t('products.form.stock')}</h2>
            {product.stock.length === 0 ? (
              <p className="muted">{t('products.form.noStock')}</p>
            ) : (
              <table className="tier-table">
                <thead>
                  <tr>
                    <th>{t('inventory.columns.warehouse')}</th>
                    <th>{t('inventory.columns.onHand')}</th>
                    <th>{t('inventory.columns.reserved')}</th>
                    <th>{t('inventory.columns.available')}</th>
                  </tr>
                </thead>
                <tbody>
                  {product.stock.map((row) => (
                    <tr key={row.warehouseId}>
                      <td>{row.warehouse}</td>
                      <td>{formatQuantity(row.onHand)}</td>
                      <td>{formatQuantity(row.reserved)}</td>
                      <td>
                        <strong>{formatQuantity(row.available)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          </div>
        )}
      </div>
    </>
  )
}

/**
 * The product's images: upload (JPEG, PNG or WebP up to 5 MB, checked by the API from the file's
 * content) and remove. The first image is the primary one, shown in the catalog.
 */
/** The API's limits for product pictures, checked here too so a wrong file is caught on choosing. */
const imageTypes = ['image/jpeg', 'image/png', 'image/webp']
const maxImageBytes = 5 * 1024 * 1024

/** A picture chosen for a product that is not saved yet, with its on-screen preview. */
interface PendingImage {
  file: File
  /** An object URL for the preview; released when the picture is removed or the form is left. */
  preview: string
}

/**
 * Pictures for a product that is not saved yet: chosen and previewed here, uploaded when the
 * product is created. Previews are made when a picture is chosen and released when it is removed
 * or the form is left (the effect below runs its cleanup only then: its list starts empty).
 */
function NewProductImages({ images, onChange }: { images: PendingImage[]; onChange(images: PendingImage[]): void }) {
  const { t } = useTranslation()
  const [rejected, setRejected] = useState(false)
  const latest = useRef(images)
  useEffect(() => {
    latest.current = images
  }, [images])
  useEffect(() => () => latest.current.forEach((image) => URL.revokeObjectURL(image.preview)), [])

  function add(chosen: FileList | null) {
    const list = Array.from(chosen ?? [])
    const accepted = list.filter((file) => imageTypes.includes(file.type) && file.size <= maxImageBytes)
    setRejected(accepted.length < list.length)
    onChange([...images, ...accepted.map((file) => ({ file, preview: URL.createObjectURL(file) }))])
  }

  function remove(image: PendingImage) {
    URL.revokeObjectURL(image.preview)
    onChange(images.filter((other) => other !== image))
  }

  return (
    <section className="card panel">
      <h2>{t('images.title')}</h2>
      {images.length === 0 && <p className="muted">{t('images.none')}</p>}
      <ul className="image-grid">
        {images.map((image, index) => (
          <li key={image.preview}>
            <img src={image.preview} alt="" />
            {index === 0 && <StatusBadge tone="green">{t('images.primary')}</StatusBadge>}
            <button type="button" className="icon-button" aria-label={`${t('common.remove')}: ${image.file.name}`} onClick={() => remove(image)}>
              <Trash2 size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <label className="button button-secondary file-button">
        <Upload size={16} aria-hidden />
        {t('images.upload')}
        <input
          type="file"
          multiple
          accept={imageTypes.join(',')}
          className="visually-hidden"
          onChange={(e) => {
            add(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
      <p className="muted">
        {t('company.imageHint')} {t('images.uploadedOnSave')}
      </p>
      {rejected && <p role="alert">{t('errors.file.unsupported_image')}</p>}
    </section>
  )
}

function ProductImages({ product, canWrite }: { product: ProductDetail; canWrite: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['products'] })
  const upload = useMutation({
    mutationFn: async (file: File) =>
      unwrap(await api.POST('/api/v1/products/{id}/images/upload', { params: { path: { id: product.id } }, ...fileBody(file) })),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (imageId: string) =>
      unwrap(await api.DELETE('/api/v1/products/{id}/images/{imageId}', { params: { path: { id: product.id, imageId } } })),
    onSuccess: refresh,
  })

  return (
    <section className="card panel">
      <h2>{t('images.title')}</h2>
      {product.images.length === 0 && <p className="muted">{t('images.none')}</p>}
      <ul className="image-grid">
        {product.images.map((image) => (
          <li key={image.id}>
            <img src={image.url} alt={image.altText ?? ''} />
            {image.isPrimary && <StatusBadge tone="green">{t('images.primary')}</StatusBadge>}
            {canWrite && (
              <button
                type="button"
                className="icon-button"
                aria-label={t('common.remove')}
                disabled={remove.isPending}
                onClick={() => remove.mutate(image.id)}
              >
                <Trash2 size={16} aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canWrite && (
        <>
          <label className="button button-secondary file-button">
            <Upload size={16} aria-hidden />
            {t('images.upload')}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="visually-hidden"
              disabled={upload.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) upload.mutate(file)
                e.target.value = ''
              }}
            />
          </label>
          <p className="muted">{t('company.imageHint')}</p>
          {(upload.isError || remove.isError) && <p role="alert">{errorMessage(upload.error ?? remove.error)}</p>}
        </>
      )}
    </section>
  )
}

/** The category tree as a list, each with its depth, for an indented `<select>`. */
function flatten(nodes: readonly CategoryNode[], depth = 0): { node: CategoryNode; depth: number }[] {
  return nodes.flatMap((node) => [{ node, depth }, ...flatten(node.children, depth + 1)])
}
