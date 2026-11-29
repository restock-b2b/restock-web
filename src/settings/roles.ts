import { useTranslation } from 'react-i18next'
import { ka } from '../i18n/ka'

/** A role's name in the current language; a role added later shows the API's (English) name. */
export function useRoleName() {
  const { t } = useTranslation()
  return (code: string, fallback?: string) =>
    Object.hasOwn(ka.roles, code) ? t(`roles.${code as keyof typeof ka.roles}`) : (fallback ?? code)
}
