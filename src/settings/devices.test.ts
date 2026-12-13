import { describe, expect, it } from 'vitest'
import { deviceLabel } from './devices'

const t = (key: string) => `<${key.slice('account.'.length)}>`

describe('deviceLabel', () => {
  it('keeps the browser and system names the API recognised', () => {
    expect(deviceLabel('Chrome / Windows', t)).toBe('Chrome / Windows')
  })

  it('translates the stand-ins for what it could not tell', () => {
    expect(deviceLabel('Browser / Unknown OS', t)).toBe('<unknownBrowser> / <unknownOs>')
    expect(deviceLabel('Safari / Unknown OS', t)).toBe('Safari / <unknownOs>')
    expect(deviceLabel('Unknown device', t)).toBe('<unknownDevice>')
  })

  it('leaves a label in another shape as it is', () => {
    expect(deviceLabel('Something else', t)).toBe('Something else')
  })
})
