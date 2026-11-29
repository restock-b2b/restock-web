import { afterEach, describe, expect, it } from 'vitest'
import { ApiError } from '../api/problem'
import { en } from './en'
import i18n, { errorMessage, languageAfterSignIn } from './index'
import { ka } from './ka'

/** Every leaf of a translation object, as "a.b.c" = value. */
function leaves(node: object, prefix = ''): Map<string, unknown> {
  const out = new Map<string, unknown>()
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value !== null && typeof value === 'object') leaves(value, path).forEach((v, k) => out.set(k, v))
    else out.set(path, value)
  }
  return out
}

describe('translations', () => {
  // The compiler already enforces the shape; this guards against casts and accidental blanks.
  it('have the same keys in every language, and no empty text', () => {
    const georgian = leaves(ka)
    const english = leaves(en)
    expect([...english.keys()].sort()).toEqual([...georgian.keys()].sort())
    for (const [key, value] of [...georgian, ...english]) {
      expect(typeof value === 'string' && value.trim() !== '', key).toBe(true)
    }
  })

  it('keep the {{placeholders}} of the Georgian original', () => {
    const placeholders = (text: unknown) => String(text).match(/{{\w+}}/g)?.sort() ?? []
    const english = leaves(en)
    for (const [key, value] of leaves(ka)) {
      expect(placeholders(english.get(key)), key).toEqual(placeholders(value))
    }
  })
})

describe('errorMessage', () => {
  afterEach(async () => {
    await i18n.changeLanguage('ka')
  })

  it("translates the API's stable error code in the current language", async () => {
    const error = new ApiError(401, { code: 'auth.invalid_credentials', title: 'Invalid email or password.' })
    expect(errorMessage(error)).toBe(ka.errors.auth.invalid_credentials)
    await i18n.changeLanguage('en')
    expect(errorMessage(error)).toBe(en.errors.auth.invalid_credentials)
  })

  it('falls back to a generic message for codes without a translation', () => {
    expect(errorMessage(new ApiError(409, { code: 'order.something_new' }))).toBe(ka.errors.generic)
    expect(errorMessage(new ApiError(500, {}))).toBe(ka.errors.generic)
  })

  it('explains rate limiting and network failures', () => {
    expect(errorMessage(new ApiError(429, {}))).toBe(ka.errors.rateLimited)
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe(ka.errors.network)
  })
})

describe('languageAfterSignIn', () => {
  it("uses the account's language, so the choice follows the user across devices", () => {
    expect(languageAfterSignIn(null, 'en')).toEqual({ language: 'en', save: false })
  })

  it('keeps a language picked on the sign-in page and saves it to the account', () => {
    expect(languageAfterSignIn('en', 'ka')).toEqual({ language: 'en', save: true })
  })

  it('saves nothing when the pick matches the account', () => {
    expect(languageAfterSignIn('ka', 'ka')).toEqual({ language: 'ka', save: false })
  })
})
