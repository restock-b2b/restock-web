import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { DisplayPreferences } from '../app/DisplayPreferences'
import { useAuth } from '../auth/context'
import { errorMessage } from '../i18n'

/** Sign-in with email and password. Returns the user to the page they were sent here from. */
export function LoginPage() {
  const { state, signIn } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  if (state.status === 'signedIn') {
    return <Navigate to={from} replace />
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email, password)
      await navigate(from, { replace: true })
    } catch (caught) {
      // Keep the error itself, not its message, so switching language re-translates it.
      setError(caught)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-page">
      <div className="card login-card">
        <DisplayPreferences />
        <header>
          <span className="logo">Restock</span>
          <p>{t('login.subtitle')}</p>
        </header>
        <form onSubmit={(event) => void submit(event)}>
          <label className="field">
            {t('login.email')}
            <input
              className="input"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field">
            {t('login.password')}
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error !== null && <p role="alert">{errorMessage(error)}</p>}
          <button type="submit" className="button button-primary button-block" disabled={busy}>
            {t('login.submit')}
          </button>
          <p className="muted login-links">
            <Link to="/forgot-password">{t('tokens.forgotLink')}</Link>
            <span>
              {t('register.noAccount')} <Link to="/register">{t('register.signUp')}</Link>
            </span>
          </p>
        </form>
      </div>
    </main>
  )
}
