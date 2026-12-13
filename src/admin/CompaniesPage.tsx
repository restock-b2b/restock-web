import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { Dialog, FormError, LoadState, PageHeader, Pagination, StatusBadge, type Tone } from '../components/ui'
import { errorMessage } from '../i18n'
import { formatDateTime } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { columnLabels } from '../lib/columnLabels'
import { SelectValue } from '../components/SelectValue'

type Schemas = components['schemas']
type Company = Schemas['CompanyAdminRow']
type CompanyStatus = Schemas['CompanyStatus']
type Action = 'approve' | 'reject' | 'suspend' | 'reactivate'

const statusTone: Record<CompanyStatus, Tone> = { pending: 'amber', active: 'green', suspended: 'grey', rejected: 'red' }
/** What each status allows, as `CompanyService` enforces it. */
const actionsFor: Record<CompanyStatus, Action[]> = {
  pending: ['approve', 'reject'],
  active: ['suspend'],
  suspended: ['reactivate'],
  rejected: [],
}
const companyTypes: Schemas['CompanyType'][] = ['retailer', 'distributor', 'both']

/**
 * The platform administrator's moderation page. Pending registrations come first: until one is
 * approved its users cannot sign in. Rejecting and suspending take a reason the company is told.
 */
export function CompaniesPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { page, values, setFilters, hrefFor } = useListParams(['status', 'type', 'q'] as const)
  const [asking, setAsking] = useState<{ company: Company; action: 'reject' | 'suspend' } | null>(null)

  const query = {
    page,
    pageSize: 25,
    status: (values.status || undefined) as CompanyStatus | undefined,
    type: (values.type || undefined) as Schemas['CompanyType'] | undefined,
    q: values.q || undefined,
  }
  const companies = useQuery({
    queryKey: ['admin', 'companies', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/admin/companies', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  const change = useMutation({
    mutationFn: async ({ id, action, reason }: { id: string; action: Action; reason?: string }) => {
      const path = { id }
      switch (action) {
        case 'approve':
          return unwrap(await api.POST('/api/v1/admin/companies/{id}/approve', { params: { path } }))
        case 'reactivate':
          return unwrap(await api.POST('/api/v1/admin/companies/{id}/reactivate', { params: { path } }))
        case 'reject':
          return unwrap(await api.POST('/api/v1/admin/companies/{id}/reject', { params: { path }, body: { reason: reason || null } }))
        case 'suspend':
          return unwrap(await api.POST('/api/v1/admin/companies/{id}/suspend', { params: { path }, body: { reason: reason || null } }))
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'companies'] })
      setAsking(null)
    },
  })

  return (
    <section>
      <PageHeader title={t('companies.title')} subtitle={t('companies.subtitle')} />
      <div className="toolbar">
        <input
          className="input search-input"
          type="search"
          aria-label={t('common.search')}
          placeholder={t('companies.searchPlaceholder')}
          defaultValue={values.q}
          onKeyDown={(e) => {
            if (e.key === 'Enter') setFilters({ q: e.currentTarget.value.trim() })
          }}
        />
        <select className="select" aria-label={t('common.status')} value={values.status} onChange={(e) => setFilters({ status: e.target.value })}><SelectValue />
          <option value="">{t('common.all')}</option>
          {(Object.keys(statusTone) as CompanyStatus[]).map((s) => (
            <option key={s} value={s}>
              {t(`companyStatus.${s}`)}
            </option>
          ))}
        </select>
        <select className="select" aria-label={t('companies.columns.type')} value={values.type} onChange={(e) => setFilters({ type: e.target.value })}><SelectValue />
          <option value="">{t('companies.allTypes')}</option>
          {companyTypes.map((type) => (
            <option key={type} value={type}>
              {t(`companyType.${type}`)}
            </option>
          ))}
        </select>
      </div>
      {change.isError && asking === null && (
        <p className="form-error" role="alert">
          {errorMessage(change.error)}
        </p>
      )}

      {companies.isPending ? (
        <LoadState />
      ) : companies.isError ? (
        <LoadState failed />
      ) : companies.data.items.length === 0 ? (
        <p className="card empty-state">{t('companies.empty')}</p>
      ) : (
        <>
          <div className="card table-card">
            <table className="table" ref={columnLabels}>
              <thead>
                <tr>
                  <th>{t('companies.columns.company')}</th>
                  <th>{t('companies.columns.taxId')}</th>
                  <th>{t('companies.columns.type')}</th>
                  <th>{t('common.status')}</th>
                  <th className="number">{t('companies.columns.users')}</th>
                  <th>{t('companies.columns.created')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {companies.data.items.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.brandName ?? c.legalName}</strong>
                      <small>{[c.brandName ? c.legalName : null, c.email, c.phone].filter(Boolean).join(' · ')}</small>
                    </td>
                    <td>{c.taxId}</td>
                    <td>{t(`companyType.${c.type}`)}</td>
                    <td>
                      <StatusBadge tone={statusTone[c.status]}>{t(`companyStatus.${c.status}`)}</StatusBadge>
                    </td>
                    <td className="number">{c.userCount}</td>
                    <td>{formatDateTime(c.createdAt)}</td>
                    <td>
                      <div className="row-actions">
                        {c.type !== 'platform' &&
                          actionsFor[c.status].map((action) => (
                            <button
                              key={action}
                              type="button"
                              className={action === 'reject' || action === 'suspend' ? 'button button-danger button-small' : 'button button-primary button-small'}
                              disabled={change.isPending}
                              onClick={() =>
                                action === 'reject' || action === 'suspend' ? setAsking({ company: c, action }) : change.mutate({ id: c.id, action })
                              }
                            >
                              {t(`companies.${action}`)}
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="list-footer">
            <Pagination page={companies.data.page} totalPages={companies.data.totalPages} hrefFor={hrefFor} />
          </div>
        </>
      )}

      {asking && (
        <ReasonDialog
          title={`${t(`companies.${asking.action}`)}: ${asking.company.brandName ?? asking.company.legalName}`}
          pending={change.isPending}
          error={change.error}
          onClose={() => setAsking(null)}
          onConfirm={(reason) => change.mutate({ id: asking.company.id, action: asking.action, reason })}
          confirmLabel={t(`companies.${asking.action}`)}
        />
      )}
    </section>
  )
}

function ReasonDialog(props: { title: string; confirmLabel: string; pending: boolean; error: unknown; onClose(): void; onConfirm(reason: string): void }) {
  const { t } = useTranslation()
  const [reason, setReason] = useState('')
  return (
    <Dialog open title={props.title} onClose={props.onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          props.onConfirm(reason.trim())
        }}
      >
        <label className="field">
          <span>{t('companies.reason')} <small>{t('common.optional')}</small></span>
          <textarea className="input" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <FormError error={props.error} />
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={props.onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button-danger" disabled={props.pending}>
            {props.confirmLabel}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
