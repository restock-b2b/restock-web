import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plug, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { Dialog, FormError, LoadState, PageHeader, StatusBadge, type Tone } from '../components/ui'
import { errorMessage } from '../i18n'
import { formatDateTime } from '../lib/format'
import { SelectValue } from '../components/SelectValue'

type Schemas = components['schemas']
type Connection = Schemas['IntegrationDto']
type Provider = Schemas['IntegrationProvider']
type SyncEntity = Schemas['SyncEntity']

const providers: Provider[] = ['rs_ge', 'fina', 'optimo', 'other']
/** What an ERP sync can import (`IntegrationService.StartSyncAsync`); RS.ge has nothing to sync. */
const syncEntities: SyncEntity[] = ['products', 'stock', 'prices']
const runTone: Record<Schemas['SyncStatus'], Tone> = { running: 'blue', success: 'green', failed: 'red', partial: 'amber' }

/**
 * The credential fields each system needs: RS.ge issues waybills with a service user; the ERP
 * connectors sign in with a username and password. The API stores them encrypted and never sends
 * them back, only which fields are set.
 */
function credentialFields(provider: Provider): ('serviceUser' | 'servicePassword' | 'username' | 'password')[] {
  return provider === 'rs_ge' ? ['serviceUser', 'servicePassword'] : ['username', 'password']
}

type CredentialField = ReturnType<typeof credentialFields>[number]
const knownFields: readonly string[] = ['serviceUser', 'servicePassword', 'username', 'password'] satisfies CredentialField[]

/** A stored credential field's label; a field this page does not know is shown by its name. */
function useFieldLabel() {
  const { t } = useTranslation()
  return (field: string) => (knownFields.includes(field) ? t(`integrations.${field as CredentialField}`) : field)
}

/** Connections to RS.ge and the distributor's ERP: test them, sync from the ERP, see the runs. */
export function IntegrationsPage() {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<Connection | 'new' | null>(null)
  const connections = useQuery({
    queryKey: ['integrations'],
    queryFn: async () => unwrap(await api.GET('/api/v1/integrations')),
  })

  return (
    <section>
      <PageHeader
        title={t('integrations.title')}
        subtitle={t('integrations.subtitle')}
        actions={
          <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
            <Plus size={18} aria-hidden />
            {t('integrations.add')}
          </button>
        }
      />
      <p className="card notice">{t('integrations.simulatorNote')}</p>
      {connections.isPending ? (
        <LoadState />
      ) : connections.isError ? (
        <LoadState failed />
      ) : connections.data.length === 0 ? (
        <p className="card empty-state">{t('integrations.none')}</p>
      ) : (
        <div className="stack">
          {connections.data.map((c) => (
            <ConnectionCard key={c.id} connection={c} onEdit={() => setEditing(c)} />
          ))}
        </div>
      )}
      {editing && (
        <ConnectionDialog
          connection={editing === 'new' ? null : editing}
          taken={connections.data?.map((c) => c.provider) ?? []}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

function ConnectionCard({ connection, onEdit }: { connection: Connection; onEdit(): void }) {
  const { t } = useTranslation()
  const fieldLabel = useFieldLabel()
  const queryClient = useQueryClient()
  const [entity, setEntity] = useState<SyncEntity>('products')
  const erp = connection.provider !== 'rs_ge'

  const test = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/integrations/{id}/test', { params: { path: { id: connection.id } } })),
  })
  const sync = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/api/v1/integrations/{id}/sync', { params: { path: { id: connection.id } }, body: { entity } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['integrations'] }),
  })
  const remove = useMutation({
    mutationFn: async () => unwrap(await api.DELETE('/api/v1/integrations/{id}', { params: { path: { id: connection.id } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['integrations'] }),
  })

  return (
    <article className="card panel">
      <div className="panel-head">
        <h2>
          <Plug size={18} aria-hidden /> {t(`integrationProvider.${connection.provider}`)}
        </h2>
        <StatusBadge tone={connection.isActive ? 'green' : 'grey'}>
          {connection.isActive ? t('integrations.active') : t('products.inactive')}
        </StatusBadge>
      </div>
      <dl className="facts">
        {connection.baseUrl && (
          <>
            <dt>{t('integrations.baseUrl')}</dt>
            <dd>{connection.baseUrl}</dd>
          </>
        )}
        <dt>{t('integrations.lastSyncLabel')}</dt>
        <dd>{connection.lastSyncAt ? formatDateTime(connection.lastSyncAt) : t('integrations.never')}</dd>
      </dl>
      <p className="muted">
        {t('integrations.credentialsSaved', { fields: connection.credentialFields.map(fieldLabel).join(', ') })}
      </p>

      <div className="page-header-actions integration-actions">
        <button type="button" className="button button-secondary" disabled={test.isPending} onClick={() => test.mutate()}>
          {t('integrations.test')}
        </button>
        {erp && (
          <span className="sync-control">
            <select className="select" aria-label={t('integrations.sync')} value={entity} onChange={(e) => setEntity(e.target.value as SyncEntity)}><SelectValue />
              {syncEntities.map((e) => (
                <option key={e} value={e}>
                  {t(`syncEntity.${e}`)}
                </option>
              ))}
            </select>
            <button type="button" className="button button-primary" disabled={sync.isPending || !connection.isActive} onClick={() => sync.mutate()}>
              {t('integrations.sync')}
            </button>
          </span>
        )}
        <button type="button" className="button button-secondary" onClick={onEdit}>
          {t('common.edit')}
        </button>
        <button type="button" className="button button-danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
          {t('integrations.remove')}
        </button>
      </div>
      {test.data && <p className={test.data.ok ? 'form-success' : 'form-error'}>{test.data.message}</p>}
      {(test.isError || sync.isError || remove.isError) && (
        <p className="form-error" role="alert">
          {errorMessage(test.error ?? sync.error ?? remove.error)}
        </p>
      )}
      {erp && <Runs connectionId={connection.id} />}
    </article>
  )
}

/** Recent sync runs. Polled while one is running, since syncs run in the background. */
function Runs({ connectionId }: { connectionId: string }) {
  const { t } = useTranslation()
  const runs = useQuery({
    queryKey: ['integrations', connectionId, 'runs'],
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/integrations/{id}/runs', { params: { path: { id: connectionId }, query: { page: 1, pageSize: 5 } } })),
    refetchInterval: (query) => (query.state.data?.items.some((r) => r.status === 'running') ? 2000 : false),
  })
  return (
    <section className="runs">
      <h3 className="caps">{t('integrations.runs')}</h3>
      {runs.data?.items.length === 0 ? (
        <p className="muted">{t('integrations.noRuns')}</p>
      ) : (
        <ul className="plain-list">
          {runs.data?.items.map((run) => (
            <li key={run.id}>
              <span>
                <StatusBadge tone={runTone[run.status]}>{t(`syncStatus.${run.status}`)}</StatusBadge> {t(`syncEntity.${run.entity}`)} ·{' '}
                {t('integrations.processed', { count: run.recordsProcessed })}
                {run.recordsFailed > 0 && ` · ${t('integrations.failed', { count: run.recordsFailed })}`}
              </span>
              <small>
                {formatDateTime(run.startedAt)}
                {run.errorMessage && ` · ${run.errorMessage}`}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Adds a connection, or changes one. Blank credential fields keep the stored ones. */
function ConnectionDialog({ connection, taken, onClose }: { connection: Connection | null; taken: Provider[]; onClose(): void }) {
  const { t } = useTranslation()
  const fieldLabel = useFieldLabel()
  const queryClient = useQueryClient()
  const available = providers.filter((p) => p === connection?.provider || !taken.includes(p))
  const [provider, setProvider] = useState<Provider>(connection?.provider ?? available[0] ?? 'rs_ge')
  const [baseUrl, setBaseUrl] = useState(connection?.baseUrl ?? '')
  const [isActive, setIsActive] = useState(connection?.isActive ?? true)
  const [credentials, setCredentials] = useState<Record<string, string>>({})

  const fields = credentialFields(provider)
  const save = useMutation({
    mutationFn: async () => {
      const entered = Object.fromEntries(fields.map((f) => [f, credentials[f]?.trim() ?? '']).filter(([, v]) => v))
      const body = {
        provider,
        baseUrl: baseUrl.trim() || null,
        isActive,
        // Omitted when nothing was typed, so an edit does not wipe the stored credentials.
        credentials: Object.keys(entered).length > 0 ? entered : null,
      }
      return connection
        ? unwrap(await api.PUT('/api/v1/integrations/{id}', { params: { path: { id: connection.id } }, body }))
        : unwrap(await api.POST('/api/v1/integrations', { body }))
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['integrations'] })
      onClose()
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <Dialog open title={connection ? t(`integrationProvider.${connection.provider}`) : t('integrations.add')} onClose={onClose}>
      <form onSubmit={submit}>
        <label className="field">
          {t('integrations.provider')}
          <select className="select" value={provider} disabled={connection !== null} onChange={(e) => setProvider(e.target.value as Provider)}><SelectValue />
            {available.map((p) => (
              <option key={p} value={p}>
                {t(`integrationProvider.${p}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>
            {t('integrations.baseUrl')} <small>{t('common.optional')}</small>
          </span>
          <input className="input" type="url" maxLength={500} value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
        </label>
        <div className="form-grid">
          {fields.map((field) => (
            <label key={field} className="field">
              {t(`integrations.${field}`)}
              <input
                className="input"
                type={field.toLowerCase().includes('password') ? 'password' : 'text'}
                autoComplete="off"
                required={connection === null}
                maxLength={500}
                value={credentials[field] ?? ''}
                onChange={(e) => setCredentials({ ...credentials, [field]: e.target.value })}
              />
            </label>
          ))}
        </div>
        {connection && connection.credentialFields.length > 0 && (
          <p className="muted">{t('integrations.credentialsSaved', { fields: connection.credentialFields.map(fieldLabel).join(', ') })}</p>
        )}
        <label className="check">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          {t('integrations.active')}
        </label>
        <FormError error={save.error} />
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
