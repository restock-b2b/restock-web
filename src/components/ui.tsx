import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiError } from '../api/problem'
import { errorMessage } from '../i18n'
import { pageItems } from '../lib/paging'

/** A page's title row: title, an optional line under it, and actions on the right. */
export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  )
}

/** The colors a status can take. Each page maps its own enum to one of these. */
export type Tone = 'green' | 'red' | 'amber' | 'grey' | 'blue'

/** A status label, such as an order's status. */
export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`status status-${tone}`}>{children}</span>
}

/**
 * A modal dialog on the native `<dialog>` element, which already traps focus, closes on Escape
 * and returns focus to the button that opened it.
 */
export function Dialog({ open, title, onClose, children }: { open: boolean; title: ReactNode; onClose(): void; children: ReactNode }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="dialog-title">
      {open && (
        <>
          <header className="dialog-head">
            <h2 id="dialog-title">{title}</h2>
            <button type="button" className="icon-button" aria-label={t('common.close')} onClick={onClose}>
              <X size={18} aria-hidden />
            </button>
          </header>
          {children}
        </>
      )}
    </dialog>
  )
}

/**
 * The error of a failed form submission: the translated message for the API's error code, and
 * for `validation_failed` the API's message per field (named with the form's own labels).
 */
export function FormError({ error, labels = {} }: { error: unknown; labels?: Record<string, string> }) {
  if (error == null) return null
  const fields = error instanceof ApiError ? Object.entries(error.problem.errors ?? {}) : []
  return (
    <div className="form-error" role="alert">
      <p>{errorMessage(error)}</p>
      {fields.length > 0 && (
        <ul>
          {fields.map(([field, messages]) => (
            <li key={field}>
              <strong>{labels[field] ?? field}:</strong> {messages.join(' ')}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Shown while a page's data loads, or when it failed. */
export function LoadState({ failed, message }: { failed?: boolean; message?: string }) {
  const { t } = useTranslation()
  return failed ? (
    <p className="page-status" role="alert">
      {message ?? t('errors.generic')}
    </p>
  ) : (
    <p className="page-status">{t('common.loading')}</p>
  )
}

/**
 * Page links: previous, numbered pages with gaps, next. Links rather than buttons, so a page can be
 * opened in a new tab and the browser's back button returns to the previous page.
 */
export function Pagination({ page, totalPages, hrefFor }: { page: number; totalPages: number; hrefFor(page: number): string }) {
  const { t } = useTranslation()
  if (totalPages <= 1) return null
  return (
    <nav className="pagination" aria-label={t('common.pages')}>
      <Link to={hrefFor(page - 1)} aria-disabled={page <= 1} aria-label={t('common.previous')} className="pagination-step">
        <ChevronLeft size={18} aria-hidden />
      </Link>
      {pageItems(page, totalPages).map((item, index) =>
        item === 'gap' ? (
          <span key={`gap-${index}`} aria-hidden>
            …
          </span>
        ) : (
          <Link key={item} to={hrefFor(item)} aria-current={item === page ? 'page' : undefined}>
            {item}
          </Link>
        ),
      )}
      <Link to={hrefFor(page + 1)} aria-disabled={page >= totalPages} aria-label={t('common.next')} className="pagination-step">
        <ChevronRight size={18} aria-hidden />
      </Link>
    </nav>
  )
}
