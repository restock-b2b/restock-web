/** A page number to show as a link, or a gap ("…") standing for the pages left out. */
export type PageItem = number | 'gap'

/**
 * The page links to show for `current` of `total` pages: always the first and last page, and
 * the pages next to the current one, with gaps in between. A gap never stands for a single page;
 * that page is shown instead, since a "…" would take the same room.
 *
 * pageItems(1, 23) → [1, 2, 3, 'gap', 23]; pageItems(12, 23) → [1, 'gap', 11, 12, 13, 'gap', 23].
 */
export function pageItems(current: number, total: number, around = 1): PageItem[] {
  if (total <= 0) return []
  const page = Math.min(Math.max(current, 1), total)
  const shown = new Set<number>([1, total])
  // Near either end, show a little more, so the row keeps the same length as you page.
  const from = Math.max(1, Math.min(page - around, total - 2 * around - 1))
  const to = Math.min(total, Math.max(page + around, 2 * around + 2))
  for (let n = from; n <= to; n++) shown.add(n)

  const items: PageItem[] = []
  let previous = 0
  for (const n of [...shown].sort((a, b) => a - b)) {
    if (n - previous === 2) items.push(n - 1)
    else if (n - previous > 2) items.push('gap')
    items.push(n)
    previous = n
  }
  return items
}
