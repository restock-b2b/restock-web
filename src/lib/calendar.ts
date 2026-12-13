/**
 * Calendar arithmetic for the date picker, on `YYYY-MM-DD` strings, the form the API and the
 * picker use. Everything is done in UTC on the date alone, so no time zone or daylight-saving
 * change can move a date by a day (see also `addDays` and `todayInTbilisi` in format.ts).
 */

/** A month on the calendar: the year and the month, 0 for January as in `Date`. */
export type CalendarMonth = { year: number; month: number }

/** `YYYY-MM-DD` for a year, a month (0-based) and a day; out-of-range days roll over as in `Date`. */
export function isoDate(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
}

/** The month a `YYYY-MM-DD` date falls in. */
export function monthOf(date: string): CalendarMonth {
  const [year = 1970, month = 1] = date.split('-').map(Number)
  return { year, month: month - 1 }
}

/** The month `offset` months away (negative for earlier), crossing years as needed. */
export function shiftMonth({ year, month }: CalendarMonth, offset: number): CalendarMonth {
  const total = year * 12 + month + offset
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 }
}

/**
 * The cells of a month laid out in weeks starting on Monday, as is usual in Georgia: `null` for the
 * blank cells before the 1st, then each day as `YYYY-MM-DD`.
 */
export function monthGrid({ year, month }: CalendarMonth): (string | null)[] {
  // getUTCDay counts from Sunday (0); shift so that Monday is 0 and Sunday 6.
  const leading = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: days }, (_, i) => isoDate(year, month, i + 1)),
  ]
}

/** Whether a date is within the optional bounds, inclusive. `YYYY-MM-DD` strings compare in order. */
export function isWithin(date: string, min?: string, max?: string): boolean {
  return (!min || date >= min) && (!max || date <= max)
}
