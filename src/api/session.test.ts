import { describe, expect, it, vi } from 'vitest'
import { Session, type AuthResponse } from './session'

const base = 'http://restock.test'

function authResponse(token: string): AuthResponse {
  return { accessToken: token, tokenType: 'Bearer', expiresAt: '2030-01-01T00:00:00Z', user: {} as AuthResponse['user'] }
}

/**
 * A fake API: accepts requests carrying `validToken`, rejects others with 401, and answers refresh
 * with the statuses queued in `refreshes` (200 issues `nextToken`).
 */
function fakeApi(options: { validToken: string; nextToken?: string; refreshes?: number[] }) {
  const refreshes = [...(options.refreshes ?? [200])]
  const calls: { path: string; auth: string | null; body: string }[] = []
  const fetch = vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname
    calls.push({ path, auth: request.headers.get('Authorization'), body: await request.text() })
    if (path === '/api/v1/auth/refresh') {
      const status = refreshes.shift() ?? 401
      if (status !== 200) return new Response(null, { status })
      options.validToken = options.nextToken ?? 'renewed'
      return Response.json(authResponse(options.validToken))
    }
    if (path === '/api/v1/auth/login') return new Response(null, { status: 401 })
    return request.headers.get('Authorization') === `Bearer ${options.validToken}`
      ? Response.json({ ok: true })
      : new Response(null, { status: 401 })
  })
  return { fetch, calls }
}

describe('Session.fetch', () => {
  it('sends the access token as a bearer token', async () => {
    const api = fakeApi({ validToken: 'a' })
    const session = new Session(base, api.fetch)
    session.start(authResponse('a'))

    const response = await session.fetch(new Request(`${base}/api/v1/orders`))

    expect(response.status).toBe(200)
    expect(api.calls).toEqual([{ path: '/api/v1/orders', auth: 'Bearer a', body: '' }])
  })

  it('refreshes once on 401 and resends the request, body included, with the new token', async () => {
    const api = fakeApi({ validToken: 'b', nextToken: 'b' })
    const session = new Session(base, api.fetch)
    session.start(authResponse('expired'))

    const response = await session.fetch(new Request(`${base}/api/v1/carts/x/items`, { method: 'POST', body: '{"quantity":"12"}' }))

    expect(response.status).toBe(200)
    expect(api.calls.map((c) => c.path)).toEqual(['/api/v1/carts/x/items', '/api/v1/auth/refresh', '/api/v1/carts/x/items'])
    expect(api.calls[2]).toMatchObject({ auth: 'Bearer b', body: '{"quantity":"12"}' })
    expect(session.token).toBe('b')
  })

  it('shares one refresh between requests that fail at the same time', async () => {
    const api = fakeApi({ validToken: 'c', nextToken: 'c' })
    const session = new Session(base, api.fetch)
    session.start(authResponse('expired'))

    const responses = await Promise.all([1, 2, 3].map((n) => session.fetch(new Request(`${base}/api/v1/orders?page=${n}`))))

    expect(responses.map((r) => r.status)).toEqual([200, 200, 200])
    expect(api.calls.filter((c) => c.path === '/api/v1/auth/refresh')).toHaveLength(1)
  })

  it('retries the refresh once when another tab refreshed at the same moment (409)', async () => {
    const api = fakeApi({ validToken: 'd', nextToken: 'd', refreshes: [409, 200] })
    const session = new Session(base, api.fetch)
    session.start(authResponse('expired'))

    const response = await session.fetch(new Request(`${base}/api/v1/orders`))

    expect(response.status).toBe(200)
    expect(api.calls.filter((c) => c.path === '/api/v1/auth/refresh')).toHaveLength(2)
  })

  it('ends the session when the refresh fails, and returns the original 401', async () => {
    const api = fakeApi({ validToken: 'never', refreshes: [401] })
    const session = new Session(base, api.fetch)
    session.start(authResponse('revoked'))
    const ended = vi.fn()
    session.onEnded(ended)

    const response = await session.fetch(new Request(`${base}/api/v1/orders`))

    expect(response.status).toBe(401)
    expect(session.token).toBeNull()
    expect(ended).toHaveBeenCalledOnce()
  })

  it('does not refresh when a sign-in is rejected', async () => {
    const api = fakeApi({ validToken: 'e' })
    const session = new Session(base, api.fetch)
    session.start(authResponse('e'))

    const response = await session.fetch(new Request(`${base}/api/v1/auth/login`, { method: 'POST', body: '{}' }))

    expect(response.status).toBe(401)
    expect(api.calls.map((c) => c.path)).toEqual(['/api/v1/auth/login'])
  })

  it('does not refresh for a visitor who is not signed in', async () => {
    const api = fakeApi({ validToken: 'f' })
    const session = new Session(base, api.fetch)

    const response = await session.fetch(new Request(`${base}/api/v1/orders`))

    expect(response.status).toBe(401)
    expect(api.calls).toHaveLength(1)
  })
})

describe('Session.refresh', () => {
  it('restores a session from the cookie without notifying listeners when there is none', async () => {
    const api = fakeApi({ validToken: 'g', refreshes: [401] })
    const session = new Session(base, api.fetch)
    const ended = vi.fn()
    session.onEnded(ended)

    expect(await session.refresh()).toBeNull()
    expect(ended).not.toHaveBeenCalled()
  })
})
