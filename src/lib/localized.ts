import type { Language } from '../i18n'

/**
 * Picks the name to show in `language` for data the API sends in both languages, such as a
 * product's `name`/`nameEn` or a category's `name`/`nameEn`.
 *
 * Georgian is always present. The English name may be missing (products synced from an ERP have
 * Georgian names only), and then the Georgian one is shown rather than nothing.
 */
export function localizedName(language: Language, georgian: string, english: string | null | undefined): string {
  return language === 'en' && english ? english : georgian
}
