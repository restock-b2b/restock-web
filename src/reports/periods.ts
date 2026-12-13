import { addDays, formatDate } from '../lib/format'

/**
 * A chart period as the user reads it: a day (`YYYY-MM-DD`) as 13.12.2026, a month (`YYYY-MM`)
 * as 12.2026, the same in both languages like every other date in the app.
 */
export function formatPeriod(period: string): string {
  if (period.length === 7) return `${period.slice(5)}.${period.slice(0, 4)}`
  return formatDate(period)
}

/**
 * Every day (`YYYY-MM-DD`) or month (`YYYY-MM`) from `from` to `to`, inclusive. The API leaves
 * periods without orders out of a sales summary; the chart puts them back as empty bars, so the
 * time axis stays even and a quiet week shows as one.
 */
export function periodsBetween(from: string, to: string, groupBy: 'day' | 'month'): string[] {
  const periods: string[] = []
  if (groupBy === 'month') {
    let [year = 0, month = 1] = from.split('-').map(Number)
    const last = to.slice(0, 7)
    for (let guard = 0; guard < 240; guard++) {
      const period = `${year}-${String(month).padStart(2, '0')}`
      if (period > last) break
      periods.push(period)
      month = month === 12 ? 1 : month + 1
      if (month === 1) year++
    }
    return periods
  }
  for (let day = from, guard = 0; day <= to && guard < 400; day = addDays(day, 1), guard++) periods.push(day)
  return periods
}
