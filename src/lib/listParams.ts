import { useSearchParams } from 'react-router'

/**
 * Text filters and the page number of a list page, kept in the address like the catalog's, so the
 * back button and shared links restore the same view. Changing a filter returns to page 1.
 */
export function useListParams<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const values = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? ''])) as Record<K, string>

  /** Sets filters (an empty string removes one) and goes back to page 1. */
  function setFilters(change: Partial<Record<K, string>>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(change) as [K, string][]) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    next.delete('page')
    setParams(next)
  }

  /** The address of another page of the same list. */
  function hrefFor(target: number): string {
    const next = new URLSearchParams(params)
    if (target > 1) next.set('page', String(target))
    else next.delete('page')
    return `?${next.toString()}`
  }

  return { page, values, setFilters, hrefFor }
}
