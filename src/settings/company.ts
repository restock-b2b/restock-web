import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import { unwrap } from '../api/problem'

/**
 * The signed-in user's company (`GET /companies/me`), shared by the company page and the header's
 * avatar. A logo upload writes its response into this query, so both show the new logo at once.
 */
export function useCompany() {
  return useQuery({
    queryKey: ['company'],
    queryFn: async () => unwrap(await api.GET('/api/v1/companies/me')),
  })
}
