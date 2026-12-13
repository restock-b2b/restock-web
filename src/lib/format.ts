import { currentLocale } from '../i18n'

/**
 * Display formatting for values the API sends as strings, in the current language.
 *
 * The API sends money and quantities as decimal strings ("1219.42") so that no precision is lost
 * in JSON. Format them for display only; never do arithmetic on the converted numbers. Totals,
 * discounts and VAT are always computed by the API.
 *
 * The number functions take an optional BCP 47 locale (tests pass one); by default it follows the
 * language the user picked. Dates have one form in both languages (see formatDateTime). Components re-render on a language change through `useTranslation`.
 */

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>()

function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat>(key: string, create: () => T): T {
  let formatter = cache.get(key) as T | undefined
  if (formatter === undefined) {
    formatter = create()
    cache.set(key, formatter)
  }
  return formatter
}

/** "1219.42" → "1219,42 ₾" in Georgian, "GEL 1,219.42" in English. Empty for missing or invalid values. */
export function formatMoney(value: string | null | undefined, locale = currentLocale()): string {
  const formatter = cached(`money:${locale}`, () =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: 'GEL', minimumFractionDigits: 2, maximumFractionDigits: 2 }))
  return formatNumber(value, formatter)
}

/**
 * A unit price: like {@link formatMoney}, but keeping up to four decimals, since wholesale unit
 * prices after a percentage discount can carry fractions of a tetri ("4.0850" → "4,085 ₾").
 * Amounts that are paid (line totals, order totals) always have two and use `formatMoney`.
 */
export function formatUnitPrice(value: string | null | undefined, locale = currentLocale()): string {
  const formatter = cached(`unitprice:${locale}`, () =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: 'GEL', minimumFractionDigits: 2, maximumFractionDigits: 4 }))
  return formatNumber(value, formatter)
}

/** "588.000" → "588"; "12.500" → "12,5" (Georgian) or "12.5" (English). */
export function formatQuantity(value: string | null | undefined, locale = currentLocale()): string {
  return formatNumber(value, cached(`quantity:${locale}`, () => new Intl.NumberFormat(locale, { maximumFractionDigits: 3 })))
}

/**
 * An ISO timestamp from the API as "13.12.2026 12:38": the date day-first with dots, then the
 * 24-hour time, in Georgian time (Asia/Tbilisi) whatever the browser's zone. Short enough for list
 * rows on phones.
 *
 * The same in both languages: day-first with dots is how dates are written in Georgia, and the
 * numbers are assembled here rather than left to the locale, because browsers without Georgian
 * locale data (Chrome among them) fall back to US month-first dates with AM/PM.
 */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const d = tbilisiParts(date)
  return `${d.day}.${d.month}.${d.year} ${d.hour}:${d.minute}`
}

/**
 * A calendar date from the API (`YYYY-MM-DD`, such as a due date) as "19.12.2026", matching
 * {@link formatDateTime}. Read from the string itself: a date has no time zone to convert.
 */
export function formatDate(value: string | null | undefined): string {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null
  return match ? `${match[3]}.${match[2]}.${match[1]}` : ''
}

/** The calendar and clock fields of an instant in Georgian time, zero-padded. */
function tbilisiParts(date: Date): Record<'year' | 'month' | 'day' | 'hour' | 'minute', string> {
  const formatter = cached('datetime:parts', () =>
    new Intl.DateTimeFormat('en-GB', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Tbilisi',
    }))
  const parts = formatter.formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return { year: part('year'), month: part('month'), day: part('day'), hour: part('hour'), minute: part('minute') }
}

function formatNumber(value: string | null | undefined, formatter: Intl.NumberFormat): string {
  if (value === null || value === undefined || value.trim() === '') return ''
  const number = Number(value)
  return Number.isFinite(number) ? formatter.format(number) : ''
}

/**
 * Today's date in Georgia as `YYYY-MM-DD`, the form date inputs and the API use. The API checks
 * dates such as a requested delivery date against Georgian time, whatever the browser's time zone.
 */
export function todayInTbilisi(now = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD.
  return cached('date:iso', () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tbilisi' })).format(now)
}

/**
 * A calendar date `days` away from `date` (both `YYYY-MM-DD`). Works on the date alone, in UTC,
 * so no time zone or daylight-saving change can shift it by a day.
 */
export function addDays(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}
