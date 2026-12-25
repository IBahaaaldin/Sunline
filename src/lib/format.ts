const number = (digits: number) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const formatters = [number(0), number(1), number(2)] as const

/** Never prints NaN, Infinity or negative zero. */
export function fmt(value: number, digits: 0 | 1 | 2 = 0): string {
  if (!Number.isFinite(value)) return '–'
  const text = formatters[digits].format(value)
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text
}

export const signed = (value: number, digits: 0 | 1 | 2 = 0) => {
  const text = fmt(value, digits)
  return value > 0 && !/^0(\.0+)?$/.test(text) ? `+${text}` : text.replace('-', '−')
}

export const fmtPower = (mw: number) => (mw >= 10_000 ? `${fmt(mw / 1000, 1)} GW` : `${fmt(mw)} MW`)

const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
const date = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export const fmtTime = (t: number) => time.format(t)
export const fmtDate = (t: number) => date.format(t)
export const fmtShortDate = (t: number) => shortDate.format(t)
