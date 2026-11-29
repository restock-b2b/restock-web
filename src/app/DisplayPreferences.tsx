import { LanguageSwitcher } from './LanguageSwitcher'
import { ThemeSwitcher } from './ThemeSwitcher'

/** The theme and language switches, side by side: in the top bar and on the signed-out pages. */
export function DisplayPreferences() {
  return (
    <div className="display-preferences">
      <ThemeSwitcher />
      <LanguageSwitcher />
    </div>
  )
}
