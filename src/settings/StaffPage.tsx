import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { useCurrentUser } from '../auth/context'
import { Dialog, FormError, LoadState, PageHeader, StatusBadge, type Tone } from '../components/ui'
import { errorMessage } from '../i18n'
import { ka } from '../i18n/ka'
import { useRoleName } from './roles'
import { formatDateTime } from '../lib/format'
import { columnLabels } from '../lib/columnLabels'

type Staff = components['schemas']['StaffMember']
type Role = components['schemas']['RoleInfo']

const statusTone: Record<string, Tone> = { active: 'green', invited: 'amber', disabled: 'grey' }

/**
 * The company's staff: invite colleagues, change their roles, switch accounts off and on. The API
 * refuses changes that would leave the company without an administrator, or that touch one's own
 * account, so those buttons are not offered for the signed-in user.
 */
export function StaffPage() {
  const { t } = useTranslation()
  const me = useCurrentUser()
  const roleName = useRoleName()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<{ kind: 'invite' } | { kind: 'roles'; member: Staff } | null>(null)
  const staff = useQuery({ queryKey: ['staff'], queryFn: async () => unwrap(await api.GET('/api/v1/users')) })
  const roles = useQuery({ queryKey: ['roles'], queryFn: async () => unwrap(await api.GET('/api/v1/roles')) })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['staff'] })
  const setActive = useMutation({
    mutationFn: async ({ member, isActive }: { member: Staff; isActive: boolean }) =>
      unwrap(
        await api.PUT('/api/v1/users/{id}', {
          params: { path: { id: member.id } },
          body: { firstName: member.firstName, lastName: member.lastName, phone: member.phone ?? null, isActive },
        }),
      ),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await api.DELETE('/api/v1/users/{id}', { params: { path: { id } } })),
    onSuccess: refresh,
  })

  return (
    <section>
      <PageHeader
        title={t('staff.title')}
        subtitle={t('staff.subtitle')}
        actions={
          <button type="button" className="button button-primary" onClick={() => setDialog({ kind: 'invite' })}>
            <UserPlus size={18} aria-hidden />
            {t('staff.invite')}
          </button>
        }
      />
      {(setActive.isError || remove.isError) && (
        <p className="form-error" role="alert">
          {errorMessage(setActive.error ?? remove.error)}
        </p>
      )}
      {staff.isPending ? (
        <LoadState />
      ) : staff.isError ? (
        <LoadState failed />
      ) : (
        <div className="card table-card">
          <table className="table" ref={columnLabels}>
            <thead>
              <tr>
                <th>{t('staff.columns.person')}</th>
                <th>{t('staff.columns.roles')}</th>
                <th>{t('common.status')}</th>
                <th>{t('staff.columns.lastLogin')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {staff.data.map((member) => {
                const self = member.id === me.id
                return (
                  <tr key={member.id}>
                    <td>
                      <strong>
                        {member.firstName} {member.lastName}
                      </strong>{' '}
                      {self && <StatusBadge tone="blue">{t('staff.you')}</StatusBadge>}
                      <small>
                        {member.email}
                        {member.phone && ` · ${member.phone}`}
                      </small>
                    </td>
                    <td>{member.roles.map((code) => roleName(code, roles.data?.find((r) => r.code === code)?.name)).join(', ')}</td>
                    <td>
                      <StatusBadge tone={statusTone[member.status] ?? 'grey'}>
                        {member.status in ka.staffStatus ? t(`staffStatus.${member.status as keyof typeof ka.staffStatus}`) : member.status}
                      </StatusBadge>
                    </td>
                    <td>{member.lastLoginAt ? formatDateTime(member.lastLoginAt) : <span className="muted">{t('staff.never')}</span>}</td>
                    <td>
                      {!self && (
                        <div className="row-actions">
                          <button type="button" className="button button-secondary button-small" onClick={() => setDialog({ kind: 'roles', member })}>
                            {t('staff.editRoles')}
                          </button>
                          {member.status !== 'invited' && (
                            <button
                              type="button"
                              className="button button-secondary button-small"
                              disabled={setActive.isPending}
                              onClick={() => setActive.mutate({ member, isActive: member.status !== 'active' })}
                            >
                              {member.status === 'active' ? t('staff.deactivate') : t('staff.activate')}
                            </button>
                          )}
                          <button type="button" className="button button-danger button-small" disabled={remove.isPending} onClick={() => remove.mutate(member.id)}>
                            {t('staff.remove')}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {dialog?.kind === 'invite' && <InviteDialog roles={roles.data ?? []} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'roles' && <RolesDialog member={dialog.member} roles={roles.data ?? []} onClose={() => setDialog(null)} />}
    </section>
  )
}

/** Role checkboxes, for the roles the API says the caller may grant. */
function RolePicker({ roles, selected, onChange }: { roles: readonly Role[]; selected: string[]; onChange(next: string[]): void }) {
  const { t } = useTranslation()
  const roleName = useRoleName()
  return (
    <fieldset className="plain-fieldset stack-tight">
      <legend className="caps">{t('staff.roles')}</legend>
      {roles.map((role) => (
        <label key={role.code} className="check role-option">
          <input
            type="checkbox"
            checked={selected.includes(role.code)}
            onChange={(e) => onChange(e.target.checked ? [...selected, role.code] : selected.filter((c) => c !== role.code))}
          />
          {/* The API's descriptions are English only; the translated name says enough. */}
          {roleName(role.code, role.name)}
        </label>
      ))}
    </fieldset>
  )
}

function InviteDialog({ roles, onClose }: { roles: readonly Role[]; onClose(): void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ email: '', firstName: '', lastName: '', phone: '' })
  const [selected, setSelected] = useState<string[]>([])
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })
  const invite = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/api/v1/users', { body: { ...form, phone: form.phone.trim() || null, roles: selected } })),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      onClose()
    },
  })
  const labels = { email: t('staff.email'), firstName: t('staff.firstName'), lastName: t('staff.lastName'), phone: t('staff.phone'), roles: t('staff.roles') }

  function submit(event: FormEvent) {
    event.preventDefault()
    invite.mutate()
  }

  return (
    <Dialog open title={t('staff.invite')} onClose={onClose}>
      <form onSubmit={submit}>
        <p className="muted">{t('staff.inviteHint')}</p>
        <div className="form-grid">
          <label className="field">
            {labels.firstName}
            <input className="input" required maxLength={100} value={form.firstName} onChange={set('firstName')} />
          </label>
          <label className="field">
            {labels.lastName}
            <input className="input" required maxLength={100} value={form.lastName} onChange={set('lastName')} />
          </label>
          <label className="field">
            {labels.email}
            <input className="input" type="email" required maxLength={254} value={form.email} onChange={set('email')} />
          </label>
          <label className="field">
            <span>
              {labels.phone} <small>{t('common.optional')}</small>
            </span>
            <input className="input" type="tel" maxLength={32} value={form.phone} onChange={set('phone')} />
          </label>
        </div>
        <RolePicker roles={roles} selected={selected} onChange={setSelected} />
        <FormError error={invite.error} labels={labels} />
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button-primary" disabled={invite.isPending || selected.length === 0}>
            {t('staff.invite')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function RolesDialog({ member, roles, onClose }: { member: Staff; roles: readonly Role[]; onClose(): void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState(member.roles)
  const save = useMutation({
    mutationFn: async () => unwrap(await api.PUT('/api/v1/users/{id}/roles', { params: { path: { id: member.id } }, body: { roles: selected } })),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      onClose()
    },
  })
  return (
    <Dialog open title={`${t('staff.editRoles')}: ${member.firstName} ${member.lastName}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate()
        }}
      >
        <RolePicker roles={roles} selected={selected} onChange={setSelected} />
        <FormError error={save.error} />
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending || selected.length === 0}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
