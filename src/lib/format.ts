const cad = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
const cad0 = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 })
const num = new Intl.NumberFormat('en-CA')

export const money = (n: number) => cad.format(n)
export const money0 = (n: number) => cad0.format(n)
export const number = (n: number) => num.format(n)
export const moneyCompact = (n: number) =>
  n >= 1000 ? `$${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `$${Math.round(n)}`
export const pct = (n: number, digits = 1) => `${n.toFixed(digits)}%`

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
/** Canadian cash rounding: the penny was retired in 2013, cash totals round to the nearest 5 cents. */
export const roundCash = (n: number) => Math.round(n * 20) / 20

export const dateKey = (d: Date | number) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
export const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (d: Date | number, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
export const startOfDay = (d: Date | number) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export const fmtDate = (d: Date | number | string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat('en-CA', opts).format(typeof d === 'string' ? parseKey(d) : new Date(d))
export const fmtDateLong = (d: Date | number | string) =>
  fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
export const fmtTime = (d: Date | number) =>
  new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d))

/** minutes-from-midnight -> "4:30 p.m." */
export const fmtMin = (m: number | null) => {
  if (m == null) return '—'
  const d = new Date(2026, 0, 1, Math.floor(m / 60) % 24, m % 60)
  return fmtTime(d)
}
export const fmtHours = (h: number) => `${h.toFixed(2)} h`
export const hourLabel = (h: number) => {
  const hh = h % 24
  return `${hh % 12 === 0 ? 12 : hh % 12}${hh < 12 ? 'a' : 'p'}`
}
export const minsSince = (t: number, now = Date.now()) => Math.max(0, Math.floor((now - t) / 60000))
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?'

/** Text from a form field -> a usable number (blank, NaN and out-of-range values fall back). */
export const toNumber = (v: unknown, fallback = 0, min = -Infinity, max = Infinity) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim() || NaN)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}
/** a / b that is 0 instead of NaN or Infinity when there is nothing to divide by */
export const ratio = (a: number, b: number) => (b && Number.isFinite(a / b) ? a / b : 0)

/** Stable number from any id, for deterministic sample figures ("e7" -> 7, "e_ab12cd3" -> a hash). */
export const idSeed = (id: string) => {
  const n = Number(id.slice(1))
  return Number.isFinite(n) && id.length > 1 ? n : [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0
}

export const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}`

/**
 * Rows -> CSV text. Text that a spreadsheet would run as a formula (a guest called "=HYPERLINK(...)")
 * is prefixed with an apostrophe so it opens as plain text.
 */
export function toCsv(rows: (string | number)[][]) {
  const cell = (c: string | number) => {
    let s = String(c)
    if (typeof c === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return rows.map((r) => r.map(cell).join(',')).join('\n')
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  // the BOM makes Excel read accented names (Québec, Zoë) as UTF-8
  const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** tiny deterministic PRNG so the demo data is stable between reloads */
export function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
