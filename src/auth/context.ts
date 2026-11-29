import { createContext, use } from 'react'
import type { components } from '../api/schema'
import type { Language } from '../i18n'

/** The signed-in user, with company, roles and resolved permissions. */
export type UserProfile = components['schemas']['UserProfile']

/** `loading` lasts until the first refresh attempt tells whether a session already exists. */
export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: UserProfile }

export interface AuthContextValue {
  state: AuthState
  /** Signs in. Throws `ApiError` (for example `auth.invalid_credentials`, or 429 when rate limited). */
  signIn(email: string, password: string): Promise<void>
  /** Ends this device's session on the server and forgets all cached data. */
  signOut(): Promise<void>
  /**
   * Switches the interface language. When signed in, also saves it to the account, so emails and
   * notifications follow; when signed out, it is saved at the next sign-in.
   */
  changeLanguage(language: Language): void
  /**
   * Replaces the signed-in user's details with what the API returned after a change (for
   * example their name), so the header and every page show it without signing in again.
   */
  profileUpdated(user: UserProfile): void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

/** The sign-in state and actions. */
export function useAuth(): AuthContextValue {
  const context = use(AuthContext)
  if (context === null) {
    throw new Error('useAuth must be used inside <AuthProvider>.')
  }
  return context
}

/** The signed-in user. Only for components rendered behind `RequireAuth`. */
export function useCurrentUser(): UserProfile {
  const { state } = useAuth()
  if (state.status !== 'signedIn') {
    throw new Error('useCurrentUser must be used behind <RequireAuth>.')
  }
  return state.user
}
