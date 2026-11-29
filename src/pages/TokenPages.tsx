import { useMutation } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import { DisplayPreferences } from '../app/DisplayPreferences'
import { FormError } from '../components/ui'

/*
 * The pages behind the links the API emails (see AccountService and StaffService): each link is
 * `<frontend>/<page>?token=…`. They work signed out, in the sign-in page's frame.
 */

function Frame({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <main className="login-page">
      <div className="card login-card">
        <DisplayPreferences />
        <header>
          <span className="logo">Restock</span>
          <h1 className="token-title">{title}</h1>
          {text && <p>{text}</p>}
        </header>
        {children}
      </div>
    </main>
  )
}

function Done({ message }: { message: string }) {
  const { t } = useTranslation()
  return (
    <div className="stack-tight">
      <p className="form-success notice-row">
        <CheckCircle2 size={20} aria-hidden />
        {message}
      </p>
      <Link to="/login" className="button button-primary">
        {t('tokens.toLogin')}
      </Link>
    </div>
  )
}

/** The token from the link, or null when the link was cut short (some mail clients wrap it). */
function useToken(): string | null {
  const [params] = useSearchParams()
  return params.get('token')?.trim() || null
}

/** Sets a password with a token: accepting an invitation and resetting a password share it. */
function PasswordWithToken({ kind }: { kind: 'accept' | 'reset' }) {
  const { t } = useTranslation()
  const token = useToken()
  const [password, setPassword] = useState('')
  const submit = useMutation({
    mutationFn: async () => {
      const body = { token: token ?? '', password }
      return kind === 'accept'
        ? unwrap(await api.POST('/api/v1/auth/invitations/accept', { body }))
        : unwrap(await api.POST('/api/v1/auth/password/reset', { body }))
    },
  })
  const title = kind === 'accept' ? t('tokens.acceptTitle') : t('tokens.resetTitle')

  if (token === null) {
    return (
      <Frame title={title}>
        <p role="alert">{t('tokens.missingToken')}</p>
      </Frame>
    )
  }
  if (submit.isSuccess) {
    return (
      <Frame title={title}>
        <Done message={kind === 'accept' ? t('tokens.acceptDone') : t('tokens.resetDone')} />
      </Frame>
    )
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    submit.mutate()
  }

  return (
    <Frame title={title} text={kind === 'accept' ? t('tokens.acceptText') : t('tokens.resetText')}>
      <form onSubmit={onSubmit}>
        <label className="field">
          {t('tokens.newPassword')}
          <input className="input" type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <FormError error={submit.error} labels={{ password: t('tokens.newPassword') }} />
        <button type="submit" className="button button-primary button-block" disabled={submit.isPending}>
          {t('common.save')}
        </button>
      </form>
    </Frame>
  )
}

/** `/accept-invitation?token=…`: an invited colleague sets their password. */
export function AcceptInvitationPage() {
  return <PasswordWithToken kind="accept" />
}

/** `/reset-password?token=…`: the link from "forgot your password". */
export function ResetPasswordPage() {
  return <PasswordWithToken kind="reset" />
}

/** `/forgot-password`: asks for a reset link. The answer is the same whether the email exists or not. */
export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const submit = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/auth/password/forgot', { body: { email: email.trim() } })),
  })
  return (
    <Frame title={t('tokens.forgotTitle')} text={submit.isSuccess ? undefined : t('tokens.forgotText')}>
      {submit.isSuccess ? (
        <Done message={t('tokens.forgotDone')} />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit.mutate()
          }}
        >
          <label className="field">
            {t('login.email')}
            <input className="input" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <FormError error={submit.error} />
          <button type="submit" className="button button-primary button-block" disabled={submit.isPending}>
            {t('tokens.forgotSubmit')}
          </button>
          <p className="muted">
            <Link to="/login">{t('tokens.toLogin')}</Link>
          </p>
        </form>
      )}
    </Frame>
  )
}

/** `/verify-email?token=…`: confirms the address as soon as the page opens. */
export function VerifyEmailPage() {
  const { t } = useTranslation()
  const token = useToken()
  const verify = useMutation({
    mutationFn: async (value: string) => unwrap(await api.POST('/api/v1/auth/email/verify', { body: { token: value } })),
  })
  const { mutate } = verify
  // A token works once. React runs effects twice in development (StrictMode), and a second call
  // would report the already-used token as invalid; so send it once per page load.
  const sent = useRef(false)

  useEffect(() => {
    if (token === null || sent.current) return
    sent.current = true
    mutate(token)
  }, [token, mutate])

  return (
    <Frame title={t('tokens.verifyTitle')}>
      {token === null ? (
        <p role="alert">{t('tokens.missingToken')}</p>
      ) : verify.isSuccess ? (
        <Done message={t('tokens.verifyDone')} />
      ) : verify.isError ? (
        <FormError error={verify.error} />
      ) : (
        <p className="muted">{t('tokens.verifying')}</p>
      )}
    </Frame>
  )
}
