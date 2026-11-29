import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/context'
import { languages, type Language } from '../i18n'

/**
 * A two-way switch between the interface languages ("ქარ | ENG"). With only two languages a
 * switch shows both choices at once and takes one tap, where a dropdown takes two. Each label is
 * written in its own language and marked with `lang`, so screen readers pronounce it correctly.
 */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const { changeLanguage } = useAuth()
  const current = i18n.resolvedLanguage
  return (
    <div className="language-switch" role="group" aria-label={t('common.language')}>
      {(Object.entries(languages) as [Language, (typeof languages)[Language]][]).map(([code, { name, short }]) => (
        <button
          key={code}
          type="button"
          lang={code}
          title={name}
          aria-label={name}
          aria-pressed={current === code}
          onClick={() => current !== code && changeLanguage(code)}
        >
          {short}
        </button>
      ))}
    </div>
  )
}
