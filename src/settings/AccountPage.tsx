import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Monitor } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import { LanguageSwitcher } from '../app/LanguageSwitcher'
import { useAuth, useCurrentUser } from '../auth/context'
import { FormError, PageHeader, StatusBadge } from '../components/ui'
import { formatDateTime } from '../lib/format'
import { deviceLabel } from './devices'
import { useRoleName } from './roles'

/** The signed-in user's own settings: profile, language, password and signed-in devices. */
export function AccountPage() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  return (
    <section>
      <PageHeader title={t('account.title')} />
      <div className="two-columns">
        <div className="stack">
          <ProfileForm key={user.id} />
          <Sessions />
        </div>
        <ChangePassword />
      </div>
    </section>
  )
}

/**
 * The user's own details. Name and phone are saved with `PUT /auth/me`; the email is shown but
 * not editable, because it is the sign-in name and a new one would first have to be confirmed.
 */
function ProfileForm() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const { profileUpdated } = useAuth()
  const roleName = useRoleName()
  const [form, setForm] = useState({ firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? '' })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })
  const save = useMutation({
    mutationFn: async () =>
      unwrap(await api.PUT('/api/v1/auth/me', { body: { firstName: form.firstName, lastName: form.lastName, phone: form.phone.trim() || null } })),
    onSuccess: profileUpdated,
  })
  const labels = { firstName: t('account.firstName'), lastName: t('account.lastName'), phone: t('account.phone') }
  const changed = form.firstName !== user.firstName || form.lastName !== user.lastName || form.phone !== (user.phone ?? '')

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form className="card panel" onSubmit={submit}>
      <h2>{t('account.profile')}</h2>
      <div className="form-grid">
        <label className="field">
          {labels.firstName}
          <input className="input" required maxLength={100} autoComplete="given-name" value={form.firstName} onChange={set('firstName')} />
        </label>
        <label className="field">
          {labels.lastName}
          <input className="input" required maxLength={100} autoComplete="family-name" value={form.lastName} onChange={set('lastName')} />
        </label>
        <label className="field">
          <span>
            {labels.phone} <small>{t('common.optional')}</small>
          </span>
          <input className="input" type="tel" maxLength={32} autoComplete="tel" value={form.phone} onChange={set('phone')} />
        </label>
        <label className="field">
          {t('account.email')}
          <input className="input" type="email" value={user.email} readOnly aria-describedby="email-hint" />
          <small id="email-hint">{t('account.emailHint')}</small>
        </label>
      </div>
      <FormError error={save.error} labels={labels} />
      {save.isSuccess && !changed && <p className="form-success">{t('common.saved')}</p>}
      <div>
        <button type="submit" className="button button-primary" disabled={save.isPending || !changed}>
          {t('common.save')}
        </button>
      </div>
      <dl className="facts profile-facts">
        <dt>{t('companies.columns.company')}</dt>
        <dd>
          {user.company.name} · {t(`companyType.${user.company.type}`)}
        </dd>
        <dt>{t('account.roles')}</dt>
        <dd>{user.roles.map((code) => roleName(code)).join(', ')}</dd>
        <dt>{t('account.language')}</dt>
        <dd>
          <LanguageSwitcher />
        </dd>
      </dl>
    </form>
  )
}

function ChangePassword() {
  const { t } = useTranslation()
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' })
  const change = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/auth/password/change', { body: form })),
    onSuccess: () => setForm({ currentPassword: '', newPassword: '' }),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    change.mutate()
  }

  return (
    <form className="card panel stack-tight" onSubmit={submit}>
      <h2>{t('account.passwordTitle')}</h2>
      <label className="field">
        {t('account.currentPassword')}
        <input className="input" type="password" required autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
      </label>
      <label className="field">
        {t('account.newPassword')}
        <input className="input" type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
      </label>
      <FormError error={change.error} labels={{ currentPassword: t('account.currentPassword'), newPassword: t('account.newPassword') }} />
      {change.isSuccess && <p className="form-success">{t('account.passwordChanged')}</p>}
      <div>
        <button type="submit" className="button button-primary" disabled={change.isPending}>
          {t('common.save')}
        </button>
      </div>
    </form>
  )
}

/** The devices the user is signed in on. Signing out everywhere includes this device. */
function Sessions() {
  const { t } = useTranslation()
  const { signOut } = useAuth()
  const queryClient = useQueryClient()
  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => unwrap(await api.GET('/api/v1/auth/sessions')),
  })
  const end = useMutation({
    mutationFn: async (sessionId: string) => unwrap(await api.DELETE('/api/v1/auth/sessions/{sessionId}', { params: { path: { sessionId } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  })
  const endAll = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/auth/logout-all')),
    // Every session ended, this one too: finish signing out locally.
    onSuccess: () => signOut(),
  })

  return (
    <section className="card panel">
      <h2>{t('account.sessionsTitle')}</h2>
      <ul className="plain-list">
        {sessions.data?.map((s) => (
          <li key={s.sessionId} className="session-row">
            <Monitor size={20} aria-hidden />
            <span>
              <strong>{s.deviceLabel ? deviceLabel(s.deviceLabel, t) : (s.ipAddress ?? '—')}</strong> {s.isCurrent && <StatusBadge tone="green">{t('account.thisDevice')}</StatusBadge>}
              <small>
                {t('account.lastUsed', { date: formatDateTime(s.lastUsedAt) })}
                {s.ipAddress && s.deviceLabel && ` · ${s.ipAddress}`}
              </small>
            </span>
            {!s.isCurrent && (
              <button type="button" className="button button-secondary button-small" disabled={end.isPending} onClick={() => end.mutate(s.sessionId)}>
                {t('account.signOutDevice')}
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="dialog-actions">
        <button type="button" className="button button-danger" disabled={endAll.isPending} onClick={() => endAll.mutate()}>
          {t('account.signOutEverywhere')}
        </button>
      </div>
    </section>
  )
}
