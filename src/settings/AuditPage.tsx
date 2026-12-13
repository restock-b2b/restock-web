import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import { LoadState, PageHeader, Pagination } from '../components/ui'
import { formatDateTime } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { ka } from '../i18n/ka'
import { columnLabels } from '../lib/columnLabels'
import { SelectValue } from '../components/SelectValue'

/**
 * Record types the API audits (the second argument of every `db.Audit(...)` call), offered as a
 * filter with translated names. A type added to the API later is shown by its code.
 */
const entityTypes = [
  'order', 'product', 'inventory', 'price_list', 'warehouse', 'partnership', 'waybill', 'company', 'user',
  'address', 'brand', 'category', 'integration',
] as const satisfies readonly (keyof typeof ka.auditEntity)[]

/**
 * The audit log: who changed what, when and from where. A company administrator sees their own
 * company's entries; the platform administrator sees every company's. The recorded changes are
 * shown as stored (field names and values), since they describe the data, not the interface.
 */
export function AuditPage() {
  const { t } = useTranslation()
  const { page, values, setFilters, hrefFor } = useListParams(['type'] as const)
  const query = { page, pageSize: 50, entityType: values.type || undefined }
  const entries = useQuery({
    queryKey: ['audit', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/audit-logs', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  return (
    <section>
      <PageHeader title={t('audit.title')} subtitle={t('audit.subtitle')} />
      <div className="toolbar">
        <select className="select" aria-label={t('audit.entityType')} value={values.type} onChange={(e) => setFilters({ type: e.target.value })}><SelectValue />
          <option value="">{t('audit.allTypes')}</option>
          {entityTypes.map((type) => (
            <option key={type} value={type}>
              {t(`auditEntity.${type}`)}
            </option>
          ))}
        </select>
      </div>
      {entries.isPending ? (
        <LoadState />
      ) : entries.isError ? (
        <LoadState failed />
      ) : entries.data.items.length === 0 ? (
        <p className="card empty-state">{t('audit.empty')}</p>
      ) : (
        <>
          <div className="card table-card">
            <table className="table" ref={columnLabels}>
              <thead>
                <tr>
                  <th>{t('audit.columns.when')}</th>
                  <th>{t('audit.columns.who')}</th>
                  <th>{t('audit.columns.action')}</th>
                  <th>{t('audit.columns.entity')}</th>
                  <th>{t('audit.columns.changes')}</th>
                </tr>
              </thead>
              <tbody>
                {entries.data.items.map((entry) => (
                  <tr key={entry.id}>
                    <td>{formatDateTime(entry.at)}</td>
                    <td>
                      {entry.actor ?? '—'}
                      <small>{[entry.company, entry.ipAddress].filter(Boolean).join(' · ')}</small>
                    </td>
                    <td>
                      {Object.hasOwn(ka.auditAction, entry.action) ? (
                        <span title={entry.action}>{t(`auditAction.${entry.action as keyof typeof ka.auditAction}`)}</span>
                      ) : (
                        <code>{entry.action}</code>
                      )}
                    </td>
                    <td>
                      {Object.hasOwn(ka.auditEntity, entry.entityType) ? t(`auditEntity.${entry.entityType as keyof typeof ka.auditEntity}`) : entry.entityType}
                      {entry.entityId && <small className="mono">{entry.entityId}</small>}
                    </td>
                    <td>
                      {entry.changes != null && (
                        <details>
                          <summary>{t('audit.show')}</summary>
                          <pre className="json">{JSON.stringify(entry.changes, null, 2)}</pre>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="list-footer">
            <Pagination page={entries.data.page} totalPages={entries.data.totalPages} hrefFor={hrefFor} />
          </div>
        </>
      )}
    </section>
  )
}
