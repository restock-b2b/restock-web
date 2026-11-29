import type { components } from './schema'

/** What login and refresh return: the access token and the signed-in user. */
export type AuthResponse = components['schemas']['AuthResponse']

/** Sends one request. The session only ever passes a `Request`, so this is all it needs. */
export type Send = (request: Request) => Promise<Response>

/**
 * Holds the signed-in session and renews it transparently.
 *
 * The access token lives only in memory, so a script injected into the page cannot read it from
 * storage, and a reload or a new tab starts with none. The refresh token is an HttpOnly cookie that
 * the browser sends to `/api/v1/auth/refresh` by itself; {@link refresh} exchanges it for a new
 * access token. That is also how a reloaded page restores the session.
 *
 * {@link fetch} is given to the API client: it adds the bearer token and, when a request is
 * rejected with 401 because the access token expired or was revoked, refreshes once and retries.
 */
export class Session {
  #token: string | null = null
  #refreshing: Promise<AuthResponse | null> | null = null
  readonly #listeners = new Set<() => void>()
  readonly #baseUrl: string
  readonly #fetch: Send

  constructor(baseUrl: string, fetchImpl: Send = (request) => globalThis.fetch(request)) {
    this.#baseUrl = baseUrl
    this.#fetch = fetchImpl
  }

  /** The current access token, or null when signed out. */
  get token(): string | null {
    return this.#token
  }

  /** Starts the session from a login or refresh response. */
  start(response: AuthResponse): void {
    this.#token = response.accessToken
  }

  /** Forgets the access token. The caller ends the server-side session (logout) separately. */
  clear(): void {
    this.#token = null
  }

  /**
   * Calls `listener` when the session ends on its own: a refresh failed, so the user must sign in
   * again. Not called for {@link clear}. Returns a function that unsubscribes.
   */
  onEnded(listener: () => void): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  /**
   * Exchanges the refresh-token cookie for a new access token. Resolves to null when there is no
   * valid session (no cookie, expired, revoked, or the company was suspended).
   *
   * Concurrent callers share one request: the server rotates the refresh token on every use, so
   * two parallel refreshes from this page would race each other for nothing.
   */
  refresh(): Promise<AuthResponse | null> {
    this.#refreshing ??= this.#refreshOnce().finally(() => {
      this.#refreshing = null
    })
    return this.#refreshing
  }

  /** The fetch function for the API client: authenticated, with one transparent renewal. */
  readonly fetch = async (request: Request): Promise<Response> => {
    // A request body can be read once; keep a copy in case the request must be sent again.
    const retry = request.clone()
    const usedToken = this.#token
    const response = await this.#fetch(this.#authorize(request, usedToken))

    if (response.status !== 401 || usedToken === null || isSessionEndpoint(request.url)) {
      return response
    }

    // Another request may already have renewed the token while this one was in flight.
    if (this.#token !== null && this.#token !== usedToken) {
      return this.#fetch(this.#authorize(retry, this.#token))
    }

    const renewed = await this.refresh()
    if (renewed === null) {
      return response
    }
    return this.#fetch(this.#authorize(retry, renewed.accessToken))
  }

  async #refreshOnce(): Promise<AuthResponse | null> {
    // 409: another tab refreshed with the same cookie at the same moment. The browser already
    // holds the rotated cookie, so a single retry succeeds.
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await this.#fetch(
        new Request(`${this.#baseUrl}/api/v1/auth/refresh`, { method: 'POST', credentials: 'include' }),
      )
      if (response.ok) {
        const session = (await response.json()) as AuthResponse
        this.#token = session.accessToken
        return session
      }
      if (response.status !== 409) {
        break
      }
    }

    const hadSession = this.#token !== null
    this.#token = null
    if (hadSession) {
      this.#listeners.forEach((listener) => listener())
    }
    return null
  }

  #authorize(request: Request, token: string | null): Request {
    if (token === null) {
      return request
    }
    const authorized = new Request(request)
    authorized.headers.set('Authorization', `Bearer ${token}`)
    return authorized
  }
}

/**
 * Endpoints whose 401 means "wrong credentials" or "no session", not "token expired": renewing
 * and retrying them would be pointless or, for refresh itself, recursive.
 */
function isSessionEndpoint(url: string): boolean {
  const path = new URL(url).pathname
  return ['/api/v1/auth/login', '/api/v1/auth/refresh', '/api/v1/auth/logout'].includes(path)
}
