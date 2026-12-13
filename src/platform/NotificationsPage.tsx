import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CheckCheck, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import { LoadState, PageHeader, Pagination } from '../components/ui'
import { formatDateTime } from '../lib/format'
import { useListParams } from '../lib/listParams'
import { notificationLink } from './notificationLink'

/**
 * The user's notifications, newest first. A notification about something (an order, a partnership)
 * opens it when tapped anywhere, which also marks it read; the row's actions are icons, so they fit
 * beside the text on a phone.
 */
export function NotificationsPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { page, values, setFilters, hrefFor } = useListParams(['unread'] as const)
  const query = { page, pageSize: 25, unreadOnly: values.unread === '1' }
  const notifications = useQuery({
    queryKey: ['notifications', 'list', query],
    queryFn: async () => unwrap(await api.GET('/api/v1/notifications', { params: { query } })),
    placeholderData: keepPreviousData,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] })

  const markRead = useMutation({
    mutationFn: async (id: string) => unwrap(await api.POST('/api/v1/notifications/{id}/read', { params: { path: { id } } })),
    onSuccess: refresh,
  })
  const markAll = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/notifications/read-all')),
    onSuccess: refresh,
  })

  return (
    <section>
      <PageHeader
        title={t('notifications.title')}
        actions={
          <button type="button" className="button button-secondary" disabled={markAll.isPending} onClick={() => markAll.mutate()}>
            <CheckCheck size={18} aria-hidden />
            {t('notifications.markAllRead')}
          </button>
        }
      />
      <div className="toolbar">
        <label className="check">
          <input type="checkbox" checked={values.unread === '1'} onChange={(e) => setFilters({ unread: e.target.checked ? '1' : '' })} />
          {t('notifications.unreadOnly')}
        </label>
      </div>
      {notifications.isPending ? (
        <LoadState />
      ) : notifications.isError ? (
        <LoadState failed />
      ) : notifications.data.items.length === 0 ? (
        <p className="card empty-state">{t('notifications.empty')}</p>
      ) : (
        <>
          <ul className="card notification-list">
            {notifications.data.items.map((n) => {
              const link = notificationLink(n)
              return (
                <li key={n.id} className={n.isRead ? undefined : 'unread'}>
                  <div>
                    <strong>{n.title}</strong>
                    {n.body && <p>{n.body}</p>}
                    <small>{formatDateTime(n.createdAt)}</small>
                  </div>
                  <div className="notification-actions">
                    {!n.isRead && (
                      <button
                        type="button"
                        className="icon-button icon-button-plain"
                        aria-label={t('notifications.markRead')}
                        title={t('notifications.markRead')}
                        onClick={() => markRead.mutate(n.id)}
                      >
                        <Check size={18} aria-hidden />
                      </button>
                    )}
                    {link && (
                      <Link
                        to={link}
                        className="icon-button icon-button-plain notification-open"
                        aria-label={t('notifications.open')}
                        title={t('notifications.open')}
                        onClick={() => !n.isRead && markRead.mutate(n.id)}
                      >
                        <ChevronRight size={18} aria-hidden />
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="list-footer">
            <Pagination page={notifications.data.page} totalPages={notifications.data.totalPages} hrefFor={hrefFor} />
          </div>
        </>
      )}
    </section>
  )
}
