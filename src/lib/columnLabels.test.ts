import { afterEach, describe, expect, it, vi } from 'vitest'
import { columnLabels } from './columnLabels'

/** A stand-in for a table cell: the tests run without a browser DOM. */
type FakeCell = { textContent: string; colSpan: number; dataset: Record<string, string | undefined> }

const cell = (textContent = '', colSpan = 1): FakeCell => ({ textContent, colSpan, dataset: {} })

/** A table with the given header texts and body rows, shaped like the parts columnLabels reads. */
function table(headers: string[], rows: FakeCell[][]) {
  return {
    tHead: { rows: [{ cells: headers.map((h) => cell(h)) }] },
    tBodies: [{ rows: rows.map((cells) => ({ cells })) }],
  }
}

/** Records the observer the ref callback starts, so a test can fire it. */
let observed: { callback: () => void; disconnected: boolean } | undefined
class FakeObserver {
  constructor(callback: () => void) {
    observed = { callback, disconnected: false }
  }
  observe() {}
  disconnect() {
    if (observed) observed.disconnected = true
  }
}

const attach = (t: ReturnType<typeof table>) => columnLabels(t as unknown as HTMLTableElement)

describe('columnLabels', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    observed = undefined
  })

  it('labels every cell with its column header', () => {
    vi.stubGlobal('MutationObserver', FakeObserver)
    const row = [cell('RS-1'), cell('Batumi Fresh'), cell('GEL 10.00')]
    attach(table(['Number', ' Shop ', 'Total'], [row]))
    expect(row.map((c) => c.dataset.label)).toEqual(['Number', 'Shop', 'Total'])
  })

  it('leaves cells under an empty header unlabelled, so they span the card', () => {
    vi.stubGlobal('MutationObserver', FakeObserver)
    const actions = cell('Edit')
    actions.dataset.label = 'Stale'
    attach(table(['Product', ''], [[cell('Milk'), actions]]))
    expect(actions.dataset.label).toBeUndefined()
  })

  it('counts a spanning cell as the columns it covers', () => {
    vi.stubGlobal('MutationObserver', FakeObserver)
    const total = cell('GEL 99.00')
    attach(table(['Product', 'Orders', 'Total'], [[cell('Total', 2), total]]))
    expect(total.dataset.label).toBe('Total')
  })

  it('relabels when the table changes and stops observing on cleanup', () => {
    vi.stubGlobal('MutationObserver', FakeObserver)
    const rows: { cells: FakeCell[] }[] = []
    const t = { ...table(['Status'], []), tBodies: [{ rows }] }
    const cleanup = attach(t)
    const added = cell('Placed')
    rows.push({ cells: [added] })
    observed?.callback()
    expect(added.dataset.label).toBe('Status')

    cleanup?.()
    expect(observed?.disconnected).toBe(true)
  })

  it('does nothing when React detaches the ref', () => {
    expect(columnLabels(null)).toBeUndefined()
  })
})
