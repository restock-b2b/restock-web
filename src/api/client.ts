import createClient from 'openapi-fetch'
import { currentLanguage } from '../i18n'
import type { paths } from './schema'
import { Session } from './session'

/**
 * Where the API is. Empty in development and behind a reverse proxy that serves both on one
 * origin; set `VITE_API_BASE_URL` only when the API lives on another origin (then its CORS
 * settings must list this app).
 */
const baseUrl = import.meta.env.VITE_API_BASE_URL ?? window.location.origin

/** The signed-in session, shared by every API call. */
export const session = new Session(baseUrl)

/**
 * The typed API client. Paths, parameters and bodies are checked against `schema.ts`, which is
 * generated from the API's OpenAPI document: run `npm run api:types` after the API changes.
 */
export const api = createClient<paths>({
  baseUrl,
  fetch: session.fetch,
  // The refresh-token cookie must travel with login, refresh and logout, also cross-origin.
  credentials: 'include',
})

// Tell the API which language the user reads. Nothing uses it yet; it is how server-generated text
// (emails, notification titles) can follow the user's language once the API supports it.
api.use({
  onRequest({ request }) {
    request.headers.set('Accept-Language', currentLanguage())
    return request
  },
})
