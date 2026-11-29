/**
 * Exact sums of decimal strings from the API.
 *
 * The API computes every price, discount and total; the frontend never recomputes them. The one
 * exception is adding up totals the API already computed, such as the header's cart total over
 * several distributors' carts. That is done here in integers, never in floating point, so
 * "0.10" + "0.20" is exactly "0.30".
 */

const scale = 4
const factor = 10n ** BigInt(scale)

/** "12.5" → 125000n (in units of 10⁻⁴). Throws on anything that is not a plain decimal. */
function toUnits(value: string): bigint {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim())
  if (match === null) throw new RangeError(`Not a decimal: "${value}"`)
  const [, sign = '', whole = '0', fraction = ''] = match
  if (fraction.length > scale && /[1-9]/.test(fraction.slice(scale))) {
    throw new RangeError(`More than ${scale} decimal places: "${value}"`)
  }
  const units = BigInt(whole) * factor + BigInt(fraction.slice(0, scale).padEnd(scale, '0'))
  return sign === '-' ? -units : units
}

/** Adds decimal strings exactly: ["1219.42", "0.58"] → "1220.0000". An empty list sums to "0.0000". */
export function sumDecimals(values: readonly string[]): string {
  const total = values.reduce((sum, value) => sum + toUnits(value), 0n)
  const negative = total < 0n
  const absolute = negative ? -total : total
  const whole = absolute / factor
  const fraction = (absolute % factor).toString().padStart(scale, '0')
  return `${negative ? '-' : ''}${whole}.${fraction}`
}
