import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { ApiError } from '../api/problem'
import { en } from './en'
import { ka, type Messages } from './ka'

/**
 * The languages the app is offered in. Georgian is the default and the fallback. `short` is the
 * label on the language switch; like `name`, it is written in the language itself.
 */
export const languages = {
  ka: { name: 'ქართული', short: 'ქარ', locale: 'ka-GE' },
  en: { name: 'English', short: 'ENG', locale: 'en-GB' },
} as const

export type Language = keyof typeof languages

const storageKey = 'restock.language'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: { translation: Messages }
  }
}

function initialLanguage(): Language {
  // Through `window`: Node (tests) defines a global localStorage that warns when touched.
  const stored = typeof window === 'undefined' ? null : window.localStorage.getItem(storageKey)
  return stored !== null && stored in languages ? (stored as Language) : 'ka'
}

void i18n.use(initReactI18next).init({
  resources: { ka: { translation: ka }, en: { translation: en } },
  lng: initialLanguage(),
  fallbackLng: 'ka',
  // React already escapes rendered text; escaping here as well would show "&amp;" in names.
  interpolation: { escapeValue: false },
})

i18n.on('languageChanged', (language) => {
  if (typeof document !== 'undefined') document.documentElement.lang = language
})
if (typeof document !== 'undefined') document.documentElement.lang = i18n.language

/** The current language. */
export function currentLanguage(): Language {
  return (i18n.resolvedLanguage ?? 'ka') as Language
}

/** Switches the language and remembers it for the next visit. */
export function setLanguage(language: Language): void {
  localStorage.setItem(storageKey, language)
  void i18n.changeLanguage(language)
}

/**
 * Which language to use once the user is signed in, and whether to save it to their account.
 *
 * The language saved on the account wins, so the choice follows the user across devices. The
 * exception is a language picked on the sign-in page just before signing in: that is the user's
 * latest choice, so it is kept and saved to the account.
 */
export function languageAfterSignIn(pickedBeforeSignIn: Language | null, saved: Language): { language: Language; save: boolean } {
  return pickedBeforeSignIn !== null && pickedBeforeSignIn !== saved
    ? { language: pickedBeforeSignIn, save: true }
    : { language: saved, save: false }
}

/** The BCP 47 locale used to format numbers and dates in the current language. */
export function currentLocale(): string {
  return languages[currentLanguage()].locale
}

/**
 * A user-facing message for anything thrown by an API call. Uses the translation of the API's
 * stable error code when there is one (`errors.<code>`), so pages need no per-code mapping.
 */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return i18n.t('errors.rateLimited')
    const key = `errors.${error.code ?? ''}`
    if (error.code && i18n.exists(key)) return i18n.t(key as 'errors.generic')
    return i18n.t('errors.generic')
  }
  if (error instanceof TypeError) return i18n.t('errors.network')   // fetch rejects with TypeError when offline
  return i18n.t('errors.generic')
}

export default i18n
