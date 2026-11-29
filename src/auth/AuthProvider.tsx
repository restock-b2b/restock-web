import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, session } from '../api/client'
import { unwrap } from '../api/problem'
import { currentLanguage, languageAfterSignIn, setLanguage, type Language } from '../i18n'
import { AuthContext, type AuthState, type UserProfile } from './context'

/** Shows the interface in the language saved on the account. */
function adoptLanguage(user: UserProfile): void {
  if (user.language !== currentLanguage()) setLanguage(user.language)
}

/** Saves the language to the account. Best effort: the interface has already switched. */
function saveLanguage(language: Language): void {
  void api.PUT('/api/v1/auth/me/language', { body: { language } }).catch(() => undefined)
}

/**
 * Owns the sign-in state. On start it tries to restore the session from the refresh-token
 * cookie, so a reload does not sign the user out.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  // A language picked on the sign-in page, applied to the account at sign-in.
  const pickedBeforeSignIn = useRef<Language | null>(null)

  useEffect(() => {
    let active = true
    void session.refresh().then((restored) => {
      if (!active) return
      if (restored) {
        adoptLanguage(restored.user)
        setState({ status: 'signedIn', user: restored.user })
      } else {
        setState({ status: 'signedOut' })
      }
    })
    // A refresh failed mid-use: the session was revoked (signed out everywhere, password changed,
    // company suspended) or has expired. Drop everything cached for the previous user.
    const unsubscribe = session.onEnded(() => {
      queryClient.clear()
      setState({ status: 'signedOut' })
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [queryClient])

  const signIn = useCallback(async (email: string, password: string) => {
    const response = unwrap(await api.POST('/api/v1/auth/login', { body: { email, password } }))
    session.start(response)

    const { language, save } = languageAfterSignIn(pickedBeforeSignIn.current, response.user.language)
    pickedBeforeSignIn.current = null
    if (save) saveLanguage(language)
    else adoptLanguage(response.user)
    setState({ status: 'signedIn', user: { ...response.user, language } })
  }, [])

  const signOut = useCallback(async () => {
    // Best effort: even if the server is unreachable, this device forgets the session.
    await api.POST('/api/v1/auth/logout').catch(() => undefined)
    session.clear()
    queryClient.clear()
    setState({ status: 'signedOut' })
  }, [queryClient])

  const changeLanguage = useCallback((language: Language) => {
    setLanguage(language)
    if (state.status !== 'signedIn') {
      pickedBeforeSignIn.current = language
      return
    }
    saveLanguage(language)
    setState({ status: 'signedIn', user: { ...state.user, language } })
  }, [state])

  const profileUpdated = useCallback((user: UserProfile) => {
    setState((current) => (current.status === 'signedIn' ? { status: 'signedIn', user } : current))
  }, [])

  const value = useMemo(
    () => ({ state, signIn, signOut, changeLanguage, profileUpdated }),
    [state, signIn, signOut, changeLanguage, profileUpdated],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}
