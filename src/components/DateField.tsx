import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { type CalendarMonth, isWithin, isoDate, monthGrid, monthOf, shiftMonth } from '../lib/calendar'
import { addDays, formatDate, todayInTbilisi } from '../lib/format'

/** What a DateField takes. Dates are `YYYY-MM-DD`, as the API uses them; `''` is no date. */
export type DateFieldProps = {
  value: string
  onChange(value: string): void
  /** The earliest date that can be picked, inclusive. */
  min?: string
  /** The latest date that can be picked, inclusive. */
  max?: string
  /** Offers a Clear button, for dates that are optional. */
  clearable?: boolean
  /** The name of the field when it is not inside a `<label>`. */
  'aria-label'?: string
}

/**
 * A date field with its own calendar, in place of the browser's `<input type="date">`.
 *
 * The browser's field cannot be styled and shows the browser's format (`mm/dd/yyyy` in an English
 * Chrome), which clashes with the rest of the app. This one looks like the other inputs, shows
 * the date as "19.12.2026" like every date in the app, and opens a calendar with Georgian or
 * English month names and weeks starting on Monday.
 *
 * The calendar is a small non-modal dialog: arrow keys move by a day or a week, Page Up and Page
 * Down by a month, Enter picks, Escape closes and returns focus to the field, and leaving it with
 * Tab or a click outside closes it. It is rendered in a portal, at a fixed position under the
 * field (or above it when there is no room), so a card's overflow cannot clip it; inside a modal
 * `<dialog>` it is rendered into that dialog, since anything outside would sit under its backdrop.
 */
export function DateField({ value, onChange, min, max, clearable, 'aria-label': ariaLabel }: DateFieldProps) {
  const { t } = useTranslation()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  // Set when the keyboard (or opening) moves the active day, so that day takes the focus.
  const focusDay = useRef(false)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [view, setView] = useState<CalendarMonth>(() => monthOf(value || todayInTbilisi()))
  const [active, setActive] = useState('')
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  const open = host !== null

  const months = t('datePicker.months').split(',')
  const weekdays = t('datePicker.weekdays').split(',')
  const today = todayInTbilisi()

  const openPicker = () => {
    const start = value || (isWithin(today, min, max) ? today : (min ?? max ?? today))
    setView(monthOf(start))
    setActive(start)
    setPosition(null)
    focusDay.current = true
    setHost(triggerRef.current?.closest('dialog') ?? document.body)
  }
  const close = (returnFocus: boolean) => {
    setHost(null)
    if (returnFocus) triggerRef.current?.focus()
  }
  const pick = (date: string) => {
    onChange(date)
    close(true)
  }

  // Place the calendar under the field, kept on screen, and follow the field when the page scrolls.
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const field = triggerRef.current?.getBoundingClientRect()
      const popover = popoverRef.current
      if (!field || !popover) return
      const margin = 8
      const left = Math.max(margin, Math.min(field.left, window.innerWidth - popover.offsetWidth - margin))
      const below = field.bottom + 6
      const above = field.top - popover.offsetHeight - 6
      const top = below + popover.offsetHeight > window.innerHeight - margin && above >= margin ? above : below
      setPosition({ top, left })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])

  // A click anywhere else closes the calendar.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (!popoverRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  // Move the focus to the active day once it is on screen (after opening or a keyboard move).
  useEffect(() => {
    if (!open || !position || !focusDay.current) return
    focusDay.current = false
    popoverRef.current?.querySelector<HTMLButtonElement>(`[data-date="${active}"]`)?.focus()
  }, [open, position, active, view])

  const days = monthGrid(view)
  // The day reachable with Tab: the active one if it is in this month and can be picked, else the
  // first that can.
  const tabbable = days.includes(active) && isWithin(active, min, max)
    ? active
    : days.find((d): d is string => d !== null && isWithin(d, min, max))

  const moveTo = (date: string) => {
    if (!isWithin(date, min, max)) return
    focusDay.current = true
    setActive(date)
    setView(monthOf(date))
  }

  const onGridKey = (event: KeyboardEvent) => {
    const from = tabbable ?? active
    const byMonth = (offset: number) => {
      const target = shiftMonth(monthOf(from), offset)
      const lastDay = Number(isoDate(target.year, target.month + 1, 0).slice(8))
      return isoDate(target.year, target.month, Math.min(Number(from.slice(8)), lastDay))
    }
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(from, -1),
      ArrowRight: () => addDays(from, 1),
      ArrowUp: () => addDays(from, -7),
      ArrowDown: () => addDays(from, 7),
      PageUp: () => byMonth(-1),
      PageDown: () => byMonth(1),
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    moveTo(move())
  }

  // The arrows stop at the months that hold no date that can be picked.
  const canGoBack = !min || isoDate(view.year, view.month, 0) >= min
  const canGoForward = !max || isoDate(view.year, view.month + 1, 1) <= max

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="input date-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? close(false) : openPicker())}
      >
        <span className={value ? undefined : 'date-placeholder'}>{value ? formatDate(value) : t('datePicker.choose')}</span>
        <CalendarDays size={17} aria-hidden />
      </button>
      {host &&
        createPortal(
          <div
            ref={popoverRef}
            className="date-popover"
            role="dialog"
            aria-label={ariaLabel ?? t('datePicker.choose')}
            style={position ? { top: position.top, left: position.left } : { visibility: 'hidden' }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return
              // Keep a surrounding modal dialog open: Escape closes only the calendar.
              event.preventDefault()
              event.stopPropagation()
              close(true)
            }}
            onBlur={(event) => {
              const next = event.relatedTarget as Node | null
              if (next && !popoverRef.current?.contains(next) && next !== triggerRef.current) close(false)
            }}
          >
            <div className="date-popover-head">
              <button
                type="button"
                className="icon-button icon-button-plain"
                aria-label={t('datePicker.previousMonth')}
                disabled={!canGoBack}
                onClick={() => setView(shiftMonth(view, -1))}
              >
                <ChevronLeft size={18} aria-hidden />
              </button>
              <strong aria-live="polite">
                {months[view.month]} {view.year}
              </strong>
              <button
                type="button"
                className="icon-button icon-button-plain"
                aria-label={t('datePicker.nextMonth')}
                disabled={!canGoForward}
                onClick={() => setView(shiftMonth(view, 1))}
              >
                <ChevronRight size={18} aria-hidden />
              </button>
            </div>
            <div className="date-grid" onKeyDown={onGridKey}>
              {weekdays.map((day) => (
                <span key={day} className="date-weekday" aria-hidden>
                  {day}
                </span>
              ))}
              {days.map((day, index) =>
                day === null ? (
                  <span key={`blank-${index}`} />
                ) : (
                  <button
                    key={day}
                    type="button"
                    data-date={day}
                    className={day === today ? 'date-day date-today' : 'date-day'}
                    tabIndex={day === tabbable ? 0 : -1}
                    disabled={!isWithin(day, min, max)}
                    aria-pressed={day === value}
                    aria-current={day === today ? 'date' : undefined}
                    aria-label={formatDate(day)}
                    onClick={() => pick(day)}
                  >
                    {Number(day.slice(8))}
                  </button>
                ),
              )}
            </div>
            <div className="date-popover-foot">
              <button type="button" disabled={!isWithin(today, min, max)} onClick={() => pick(today)}>
                {t('datePicker.today')}
              </button>
              {clearable && value && (
                <button type="button" onClick={() => pick('')}>
                  {t('datePicker.clear')}
                </button>
              )}
            </div>
          </div>,
          host,
        )}
    </>
  )
}
