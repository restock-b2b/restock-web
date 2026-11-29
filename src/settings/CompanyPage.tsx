import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Upload } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { useCurrentUser } from '../auth/context'
import { Dialog, FormError, LoadState, PageHeader, StatusBadge } from '../components/ui'
import { errorMessage } from '../i18n'
import { fileBody } from '../lib/upload'

type Schemas = components['schemas']
type Company = Schemas['CompanyProfile']
type Address = Schemas['AddressDto']

/**
 * The company's profile, logo and delivery addresses. Everyone in the company can see them;
 * changing them takes `company.manage` (the company administrator).
 */
export function CompanyPage() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const canManage = user.permissions.includes('company.manage')
  const buyer = user.company.type === 'retailer' || user.company.type === 'both'
  const company = useQuery({
    queryKey: ['company'],
    queryFn: async () => unwrap(await api.GET('/api/v1/companies/me')),
  })

  if (company.isPending) return <LoadState />
  if (company.isError) return <LoadState failed />

  return (
    <section>
      <PageHeader title={company.data.brandName ?? company.data.legalName} subtitle={`${t('company.taxId')}: ${company.data.taxId}`} />
      <div className="two-columns">
        <div className="stack">
          <ProfileForm key={company.data.id} company={company.data} canManage={canManage} />
          {buyer && <Addresses canManage={canManage} />}
        </div>
        <Logo company={company.data} canManage={canManage} />
      </div>
    </section>
  )
}

function ProfileForm({ company, canManage }: { company: Company; canManage: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    legalName: company.legalName,
    brandName: company.brandName ?? '',
    email: company.email ?? '',
    phone: company.phone ?? '',
    legalAddress: company.legalAddress ?? '',
    bankAccount: company.bankAccount ?? '',
    vatPayer: company.vatPayer,
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })
  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PUT('/api/v1/companies/me', {
          body: {
            legalName: form.legalName.trim(),
            brandName: form.brandName.trim() || null,
            email: form.email.trim() || null,
            phone: form.phone.trim() || null,
            legalAddress: form.legalAddress.trim() || null,
            bankAccount: form.bankAccount.replace(/\s/g, '') || null,
            logoUrl: company.logoUrl ?? null,
            vatPayer: form.vatPayer,
          },
        }),
      ),
    onSuccess: (saved) => queryClient.setQueryData(['company'], saved),
  })
  const labels = {
    legalName: t('company.legalName'),
    brandName: t('company.brandName'),
    email: t('company.email'),
    phone: t('company.phone'),
    legalAddress: t('company.legalAddress'),
    bankAccount: t('company.bankAccount'),
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form className="card panel" onSubmit={submit}>
      <h2>{t('company.profile')}</h2>
      <fieldset className="form-grid plain-fieldset" disabled={!canManage}>
        <label className="field wide">
          {labels.legalName}
          <input className="input" required maxLength={255} value={form.legalName} onChange={set('legalName')} />
        </label>
        <label className="field">
          <span>
            {labels.brandName} <small>{t('common.optional')}</small>
          </span>
          <input className="input" maxLength={255} value={form.brandName} onChange={set('brandName')} />
        </label>
        <label className="field">
          <span>
            {labels.phone} <small>{t('common.optional')}</small>
          </span>
          <input className="input" type="tel" maxLength={32} value={form.phone} onChange={set('phone')} />
        </label>
        <label className="field wide">
          <span>
            {labels.email} <small>{t('common.optional')}</small>
          </span>
          <input className="input" type="email" maxLength={254} value={form.email} onChange={set('email')} />
        </label>
        <label className="field wide">
          <span>
            {labels.legalAddress} <small>{t('common.optional')}</small>
          </span>
          <input className="input" maxLength={500} value={form.legalAddress} onChange={set('legalAddress')} />
        </label>
        <label className="field">
          <span>
            {labels.bankAccount} <small>{t('common.optional')}</small>
          </span>
          <input className="input" maxLength={40} placeholder="GE29NB0000000101904917" value={form.bankAccount} onChange={set('bankAccount')} />
        </label>
        <label className="check">
          <input type="checkbox" checked={form.vatPayer} onChange={(e) => setForm({ ...form, vatPayer: e.target.checked })} />
          {t('company.vatPayer')}
        </label>
        <div className="wide">
          <FormError error={save.error} labels={labels} />
          {save.isSuccess && <p className="form-success">{t('common.saved')}</p>}
        </div>
        {canManage && (
          <div className="wide">
            <button type="submit" className="button button-primary" disabled={save.isPending}>
              {t('common.save')}
            </button>
          </div>
        )}
      </fieldset>
    </form>
  )
}

function Logo({ company, canManage }: { company: Company; canManage: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const upload = useMutation({
    mutationFn: async (file: File) => unwrap(await api.PUT('/api/v1/companies/me/logo', fileBody(file))),
    onSuccess: (saved) => queryClient.setQueryData(['company'], saved),
  })
  return (
    <section className="card panel">
      <h2>{t('company.logo')}</h2>
      <div className="distributor-logo logo-preview">
        {company.logoUrl ? <img src={company.logoUrl} alt="" /> : (company.brandName ?? company.legalName).slice(0, 1)}
      </div>
      {canManage && (
        <>
          <label className="button button-secondary file-button">
            <Upload size={16} aria-hidden />
            {t('company.uploadLogo')}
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
          {upload.isError && <p role="alert">{errorMessage(upload.error)}</p>}
        </>
      )}
    </section>
  )
}

function Addresses({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Address | 'new' | null>(null)
  const addresses = useQuery({
    queryKey: ['addresses'],
    queryFn: async () => unwrap(await api.GET('/api/v1/addresses')),
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['addresses'] })
  const makeDefault = useMutation({
    mutationFn: async (id: string) => unwrap(await api.PUT('/api/v1/addresses/{id}/default', { params: { path: { id } } })),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await api.DELETE('/api/v1/addresses/{id}', { params: { path: { id } } })),
    onSuccess: refresh,
  })

  return (
    <section className="card panel">
      <div className="panel-head">
        <h2>{t('company.addresses')}</h2>
        {canManage && (
          <button type="button" className="button button-secondary button-small" onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden />
            {t('company.addAddress')}
          </button>
        )}
      </div>
      {addresses.data?.length === 0 && <p className="muted">{t('company.noAddresses')}</p>}
      <ul className="plain-list">
        {addresses.data?.map((a) => (
          <li key={a.id} className="address-row">
            <span>
              <strong>{a.label}</strong> {a.isDefault && <StatusBadge tone="green">{t('company.defaultBadge')}</StatusBadge>}
              <small>
                {[a.line1, a.line2, a.city, a.region].filter(Boolean).join(', ')}
                {a.contactName && ` · ${a.contactName}`}
                {a.contactPhone && ` · ${a.contactPhone}`}
              </small>
            </span>
            {canManage && (
              <span className="row-actions">
                {!a.isDefault && (
                  <button type="button" className="button button-secondary button-small" onClick={() => makeDefault.mutate(a.id)}>
                    {t('company.makeDefault')}
                  </button>
                )}
                <button type="button" className="button button-secondary button-small" onClick={() => setEditing(a)}>
                  {t('common.edit')}
                </button>
                {!a.isDefault && (
                  <button type="button" className="button button-danger button-small" onClick={() => remove.mutate(a.id)}>
                    {t('common.remove')}
                  </button>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {(makeDefault.isError || remove.isError) && <p role="alert">{errorMessage(makeDefault.error ?? remove.error)}</p>}
      {editing && <AddressDialog address={editing === 'new' ? null : editing} first={addresses.data?.length === 0} onClose={() => setEditing(null)} />}
    </section>
  )
}

function AddressDialog({ address, first, onClose }: { address: Address | null; first: boolean; onClose(): void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    label: address?.label ?? '',
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    city: address?.city ?? '',
    region: address?.region ?? '',
    contactName: address?.contactName ?? '',
    contactPhone: address?.contactPhone ?? '',
    isDefault: address?.isDefault ?? first,
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })
  const save = useMutation({
    mutationFn: async () => {
      const body = {
        label: form.label.trim(),
        line1: form.line1.trim(),
        line2: form.line2.trim() || null,
        city: form.city.trim(),
        region: form.region.trim() || null,
        contactName: form.contactName.trim() || null,
        contactPhone: form.contactPhone.trim() || null,
        isDefault: form.isDefault,
      }
      return address
        ? unwrap(await api.PUT('/api/v1/addresses/{id}', { params: { path: { id: address.id } }, body }))
        : unwrap(await api.POST('/api/v1/addresses', { body }))
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['addresses'] })
      onClose()
    },
  })
  const labels = {
    label: t('company.label'),
    line1: t('company.line1'),
    line2: t('company.line2'),
    city: t('company.city'),
    region: t('company.region'),
    contactName: t('company.contactName'),
    contactPhone: t('company.contactPhone'),
  }

  return (
    <Dialog open title={address ? t('company.editAddress') : t('company.addAddress')} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate()
        }}
      >
        <div className="form-grid">
          <label className="field wide">
            {labels.label}
            <input className="input" required maxLength={100} value={form.label} onChange={set('label')} />
          </label>
          <label className="field wide">
            {labels.line1}
            <input className="input" required maxLength={255} value={form.line1} onChange={set('line1')} />
          </label>
          <label className="field wide">
            <span>
              {labels.line2} <small>{t('common.optional')}</small>
            </span>
            <input className="input" maxLength={255} value={form.line2} onChange={set('line2')} />
          </label>
          <label className="field">
            {labels.city}
            <input className="input" required maxLength={100} value={form.city} onChange={set('city')} />
          </label>
          <label className="field">
            <span>
              {labels.region} <small>{t('common.optional')}</small>
            </span>
            <input className="input" maxLength={100} value={form.region} onChange={set('region')} />
          </label>
          <label className="field">
            <span>
              {labels.contactName} <small>{t('common.optional')}</small>
            </span>
            <input className="input" maxLength={150} value={form.contactName} onChange={set('contactName')} />
          </label>
          <label className="field">
            <span>
              {labels.contactPhone} <small>{t('common.optional')}</small>
            </span>
            <input className="input" type="tel" maxLength={32} value={form.contactPhone} onChange={set('contactPhone')} />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} />
          {t('company.isDefault')}
        </label>
        <FormError error={save.error} labels={labels} />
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
