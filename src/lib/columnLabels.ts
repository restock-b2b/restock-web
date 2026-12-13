/**
 * Ref callback for a data table (`<table className="table" ref={columnLabels}>`) that copies each
 * column's header text into its cells as `data-label`.
 *
 * On phones the CSS lays every row out as a small card and shows these labels above the values
 * (see "Phones: tables as cards" in styles/components.css), so the reader still knows which number
 * is which without the header row. Writing the labels here, rather than by hand on every cell,
 * keeps the header the single source: a renamed or translated column relabels its cells too.
 *
 * A mutation observer relabels when rows load, page or re-render and when the language changes
 * the header text. Setting the attributes does not trigger it again, as attribute changes are not
 * observed. A header cell with no text (an actions column) leaves its cells unlabelled, which the
 * CSS lays out across the whole card.
 */
export function columnLabels(table: HTMLTableElement | null) {
  if (!table) return

  const label = () => {
    const headers = Array.from(table.tHead?.rows[0]?.cells ?? [], (th) => th.textContent?.trim() ?? '')
    for (const body of Array.from(table.tBodies)) {
      for (const row of Array.from(body.rows)) {
        let column = 0
        for (const cell of Array.from(row.cells)) {
          const text = headers[column] ?? ''
          if (text && cell.dataset.label !== text) cell.dataset.label = text
          else if (!text && cell.dataset.label !== undefined) delete cell.dataset.label
          column += cell.colSpan
        }
      }
    }
  }

  label()
  const observer = new MutationObserver(label)
  observer.observe(table, { childList: true, subtree: true, characterData: true })
  return () => observer.disconnect()
}
