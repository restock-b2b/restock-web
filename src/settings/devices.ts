/** The translation keys `deviceLabel` needs; a narrow type so tests can pass a plain function. */
type DeviceKey = 'account.unknownDevice' | 'account.unknownBrowser' | 'account.unknownOs'

/**
 * A signed-in device's label in the user's language. The API builds it at sign-in in English, as
 * `Chrome / Windows`; the browser and system names are proper nouns and stay, while the stand-ins
 * it uses when it cannot tell (`Unknown device`, `Browser`, `Unknown OS`) are translated.
 */
export function deviceLabel(label: string, t: (key: DeviceKey) => string): string {
  if (label === 'Unknown device') return t('account.unknownDevice')
  const [browser, os] = label.split(' / ')
  if (browser === undefined || os === undefined) return label
  return `${browser === 'Browser' ? t('account.unknownBrowser') : browser} / ${os === 'Unknown OS' ? t('account.unknownOs') : os}`
}
