import { useMutation } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import type { components } from '../api/schema'
import { DisplayPreferences } from '../app/DisplayPreferences'
import { useAuth } from '../auth/context'
import { FormError } from '../components/ui'
import { currentLanguage } from '../i18n'

type CompanyType = Exclude<components['schemas']['CompanyType'], 'platform'>

const companyTypes: CompanyType[] = ['retailer', 'distributor', 'both']

/**
 * Registers a company and its first administrator. The company then waits for a platform
 * administrator's approval, so the page ends with an explanation instead of signing in.
 */
export function RegisterPage() {
  const { t } = useTranslation()
  const { state } = useAuth()
  const [form, setForm] = useState({
    companyType: 'retailer' as CompanyType,
    legalName: '',
    brandName: '',
    taxId: '',
    companyPhone: '',
    firstName: '',
    lastName: '',
    email: '',
    password: '',
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })

  const register = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/v1/auth/register', {
          body: {
            ...form,
            brandName: form.brandName.trim() || null,
            companyPhone: form.companyPhone.trim() || null,
            // The account's language starts as the one the form was filled in.
            language: currentLanguage(),
          },
        }),
      ),
  })

  if (state.status === 'signedIn') return <Navigate to="/" replace />

  const labels: Record<string, string> = {
    legalName: t('register.legalName'),
    brandName: t('register.brandName'),
    taxId: t('register.taxId'),
    companyType: t('register.companyType'),
    companyPhone: t('register.companyPhone'),
    firstName: t('register.firstName'),
    lastName: t('register.lastName'),
    email: t('register.email'),
    password: t('register.password'),
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    register.mutate()
  }

  return (
    <main className="login-page">
      <div className="card login-card register-card">
        <DisplayPreferences />
        <header>
          <span className="logo">Restock</span>
          <h1>{t('register.title')}</h1>
          <p>{t('register.subtitle')}</p>
        </header>

        {register.isSuccess ? (
          <div className="stack">
            <p className="form-success notice-row">
              <CheckCircle2 size={22} aria-hidden />
              {t('register.done')}
            </p>
            <Link to="/login" className="button button-primary">
              {t('register.toLogin')}
            </Link>
          </div>
        ) : (
          <form onSubmit={submit}>
            <fieldset className="plain-fieldset">
              <legend className="caps">{labels.companyType}</legend>
              <div className="type-choice">
                {companyTypes.map((type) => (
                  <label key={type} className="filter-option">
                    <input type="radio" name="companyType" checked={form.companyType === type} onChange={() => setForm({ ...form, companyType: type })} />
                    {t(`registerTypes.${type}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            <h2 className="caps">{t('register.companySection')}</h2>
            <div className="form-grid">
              <label className="field wide">
                {labels.legalName}
                <input className="input" required maxLength={255} autoComplete="organization" value={form.legalName} onChange={set('legalName')} />
              </label>
              <label className="field">
                <span>{labels.brandName} <small>{t('common.optional')}</small></span>
                <input className="input" maxLength={255} value={form.brandName} onChange={set('brandName')} />
              </label>
              <label className="field">
                {labels.taxId}
                <input className="input" required inputMode="numeric" pattern="[0-9]{9,11}" value={form.taxId} onChange={set('taxId')} />
              </label>
              <label className="field wide">
                <span>{labels.companyPhone} <small>{t('common.optional')}</small></span>
                <input className="input" type="tel" maxLength={32} value={form.companyPhone} onChange={set('companyPhone')} />
              </label>
            </div>

            <h2 className="caps">{t('register.personSection')}</h2>
            <div className="form-grid">
              <label className="field">
                {labels.firstName}
                <input className="input" required maxLength={100} autoComplete="given-name" value={form.firstName} onChange={set('firstName')} />
              </label>
              <label className="field">
                {labels.lastName}
                <input className="input" required maxLength={100} autoComplete="family-name" value={form.lastName} onChange={set('lastName')} />
              </label>
              <label className="field wide">
                {labels.email}
                <input className="input" type="email" required maxLength={254} autoComplete="email" value={form.email} onChange={set('email')} />
              </label>
              <label className="field wide">
                {labels.password}
                <input className="input" type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={form.password} onChange={set('password')} />
              </label>
            </div>

            <FormError error={register.error} labels={labels} />
            <button type="submit" className="button button-primary button-block" disabled={register.isPending}>
              {t('register.submit')}
            </button>
            <p className="muted">
              {t('register.haveAccount')} <Link to="/login">{t('login.submit')}</Link>
            </p>
          </form>
        )}
      </div>
    </main>
  )
}
