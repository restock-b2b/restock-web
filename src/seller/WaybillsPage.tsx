import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { LoadState, PageHeader, Pagination, StatusBadge, type Tone } from '../components/ui'
import { errorMessage } from '../i18n'
import { formatDateTime } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { columnLabels } from '../lib/columnLabels'
import { SelectValue } from '../components/SelectValue'

type Schemas = components['schemas']
type WaybillStatus = Schemas['WaybillStatus']

const statusTone: Record<WaybillStatus, Tone> = {
  draft: 'grey',
  created: 'amber',
  activated: 'blue',
  closed: 'green',
  cancelled: 'grey',
  failed: 'red',
}

/**
 * Which step each status allows, as `WaybillService` enforces it. A waybill is activated when the
 * goods leave (RS.ge then assigns its official number) and closed when they arrive. Until it is
 * closed it can be cancelled; a draft or failed one never reached RS.ge and is cancelled locally.
 */
const steps: Record<WaybillStatus, ('activate' | 'close' | 'cancel')[]> = {
  draft: ['cancel'],
  created: ['activate', 'cancel'],
  activated: ['close', 'cancel'],
  closed: [],
  cancelled: [],
  failed: ['cancel'],
}

/** The distributor's RS.ge waybills. Each step is sent to RS.ge (the simulator, until stage 5). */
export function WaybillsPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { page, values, setFilters, hrefFor } = useListParams(['status'] as const)
  const query = { page, pageSize: 25, status: (values.status || undefined) as WaybillStatus | undefined }
  const waybills = useQuery({
    queryKey: ['waybills', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/waybills', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  const step = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'activate' | 'close' | 'cancel' }) => {
      const options = { params: { path: { id } } }
      switch (action) {
        case 'activate':
          return unwrap(await api.POST('/api/v1/waybills/{id}/activate', options))
        case 'close':
          return unwrap(await api.POST('/api/v1/waybills/{id}/close', options))
        case 'cancel':
          return unwrap(await api.POST('/api/v1/waybills/{id}/cancel', options))
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['waybills'] })
      // Activating a waybill notifies the shop; the order page shows the change.
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
  })

  return (
    <section>
      <PageHeader title={t('waybills.title')} subtitle={t('waybills.subtitle')} />
      <div className="toolbar">
        <select className="select" aria-label={t('common.status')} value={values.status} onChange={(e) => setFilters({ status: e.target.value })}><SelectValue />
          <option value="">{t('common.all')}</option>
          {(Object.keys(statusTone) as WaybillStatus[]).map((s) => (
            <option key={s} value={s}>
              {t(`waybillStatus.${s}`)}
            </option>
          ))}
        </select>
      </div>
      {step.isError && (
        <p className="form-error" role="alert">
          {errorMessage(step.error)}
        </p>
      )}

      {waybills.isPending ? (
        <LoadState />
      ) : waybills.isError ? (
        <LoadState failed />
      ) : waybills.data.items.length === 0 ? (
        <p className="card empty-state">{t('waybills.empty')}</p>
      ) : (
        <>
          <div className="card table-card">
            <table className="table" ref={columnLabels}>
              <thead>
                <tr>
                  <th>{t('waybills.columns.number')}</th>
                  <th>{t('waybills.columns.order')}</th>
                  <th>{t('waybills.columns.driver')}</th>
                  <th>{t('common.status')}</th>
                  <th>{t('waybills.columns.created')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {waybills.data.items.map((w) => (
                  <tr key={w.id}>
                    <td>{w.waybillNumber ?? <span className="muted">{t('waybills.notYet')}</span>}</td>
                    <td>
                      <Link to={`/orders/${w.orderId}`}>{w.orderNumber}</Link>
                    </td>
                    <td>
                      {w.driverName}
                      <small>{w.carNumber}</small>
                    </td>
                    <td>
                      <StatusBadge tone={statusTone[w.status]}>{t(`waybillStatus.${w.status}`)}</StatusBadge>
                      {w.errorMessage && <small className="cart-line-issue">{w.errorMessage}</small>}
                    </td>
                    <td>{formatDateTime(w.createdAt)}</td>
                    <td>
                      <div className="row-actions">
                        {steps[w.status].map((action) => (
                          <button
                            key={action}
                            type="button"
                            className={action === 'cancel' ? 'button button-danger button-small' : 'button button-primary button-small'}
                            disabled={step.isPending}
                            onClick={() => step.mutate({ id: w.id, action })}
                          >
                            {t(`waybills.${action}`)}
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
            <Pagination page={waybills.data.page} totalPages={waybills.data.totalPages} hrefFor={hrefFor} />
          </div>
        </>
      )}
    </section>
  )
}
