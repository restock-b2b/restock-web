/**
 * Light and dark themes. Until the user picks one, the app follows the device's setting
 * (`prefers-color-scheme`), and keeps following it as it changes, for example at sunset on phones
 * that switch automatically. A pick is remembered on this device.
 *
 * The theme is applied as `<html data-theme="light|dark">`; every color is a CSS variable in
 * `styles/base.css` with a dark value under `[data-theme='dark']`. `index.html` applies the saved
 * theme before the page is drawn, so a dark-mode user never sees a white flash; it reads the same
 * storage key, so keep the two in step.
 */

export type Theme = 'light' | 'dark'

export const themeStorageKey = 'restock.theme'

/** The theme to show: the user's pick if they made one, otherwise the device's setting. */
export function resolveTheme(saved: string | null, systemPrefersDark: boolean): Theme {
  if (saved === 'light' || saved === 'dark') return saved
  return systemPrefersDark ? 'dark' : 'light'
}

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

/** The theme now on screen. */
export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
  // Lets the browser draw its own parts (scrollbars, date pickers, autofill) to match.
  document.documentElement.style.colorScheme = theme
}

/** Shows `theme` and remembers it on this device; the device's setting is no longer followed. */
export function setTheme(theme: Theme): void {
  window.localStorage.setItem(themeStorageKey, theme)
  apply(theme)
  listeners.forEach((listener) => listener(theme))
}

const listeners = new Set<(theme: Theme) => void>()

/** Calls `listener` whenever the theme changes; returns the unsubscribe function. */
export function onThemeChange(listener: (theme: Theme) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Applies the theme at start-up and follows the device's setting while the user has not picked. */
export function initTheme(): void {
  if (typeof window === 'undefined') return
  const query = darkQuery()
  apply(resolveTheme(window.localStorage.getItem(themeStorageKey), query.matches))
  query.addEventListener('change', (event) => {
    if (window.localStorage.getItem(themeStorageKey) !== null) return
    const theme = event.matches ? 'dark' : 'light'
    apply(theme)
    listeners.forEach((listener) => listener(theme))
  })
}
