import { Moon, Sun } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { currentTheme, onThemeChange, setTheme } from '../theme/theme'

/** A button that switches between the light and the dark theme. The icon shows where it leads. */
export function ThemeSwitcher() {
  const { t } = useTranslation()
  const theme = useSyncExternalStore(onThemeChange, currentTheme)
  const next = theme === 'dark' ? 'light' : 'dark'
  const label = next === 'dark' ? t('common.darkTheme') : t('common.lightTheme')
  return (
    <button type="button" className="theme-switch" aria-label={label} title={label} onClick={() => setTheme(next)}>
      {next === 'dark' ? <Moon size={16} aria-hidden /> : <Sun size={16} aria-hidden />}
    </button>
  )
}
