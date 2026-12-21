import type { Discount, Order, OrderLine, Payment, Settings, TaxClass } from '../types'
import { round2 } from './format'

export interface TaxComponent {
  name: string
  rate: number
  appliesTo: 'all' | TaxClass
}
export interface Province {
  code: string
  name: string
  taxes: TaxComponent[]
}

/**
 * Sales tax on restaurant meals and liquor by province.
 * Demo rates — confirm with the restaurant's accountant before go-live.
 */
export const PROVINCES: Province[] = [
  { code: 'AB', name: 'Alberta', taxes: [{ name: 'GST', rate: 5, appliesTo: 'all' }] },
  {
    code: 'BC',
    name: 'British Columbia',
    taxes: [
      { name: 'GST', rate: 5, appliesTo: 'all' },
      { name: 'PST (liquor)', rate: 10, appliesTo: 'alcohol' },
    ],
  },
  {
    code: 'MB',
    name: 'Manitoba',
    taxes: [
      { name: 'GST', rate: 5, appliesTo: 'all' },
      { name: 'RST', rate: 7, appliesTo: 'all' },
    ],
  },
  { code: 'NB', name: 'New Brunswick', taxes: [{ name: 'HST', rate: 15, appliesTo: 'all' }] },
  { code: 'NL', name: 'Newfoundland and Labrador', taxes: [{ name: 'HST', rate: 15, appliesTo: 'all' }] },
  { code: 'NS', name: 'Nova Scotia', taxes: [{ name: 'HST', rate: 14, appliesTo: 'all' }] },
  { code: 'ON', name: 'Ontario', taxes: [{ name: 'HST', rate: 13, appliesTo: 'all' }] },
  { code: 'PE', name: 'Prince Edward Island', taxes: [{ name: 'HST', rate: 15, appliesTo: 'all' }] },
  {
    code: 'QC',
    name: 'Québec',
    taxes: [
      { name: 'GST / TPS', rate: 5, appliesTo: 'all' },
      { name: 'QST / TVQ', rate: 9.975, appliesTo: 'all' },
    ],
  },
  {
    code: 'SK',
    name: 'Saskatchewan',
    taxes: [
      { name: 'GST', rate: 5, appliesTo: 'all' },
      { name: 'PST', rate: 6, appliesTo: 'food' },
      { name: 'Liquor tax', rate: 10, appliesTo: 'alcohol' },
    ],
  },
  { code: 'YT', name: 'Yukon', taxes: [{ name: 'GST', rate: 5, appliesTo: 'all' }] },
  { code: 'NT', name: 'Northwest Territories', taxes: [{ name: 'GST', rate: 5, appliesTo: 'all' }] },
  { code: 'NU', name: 'Nunavut', taxes: [{ name: 'GST', rate: 5, appliesTo: 'all' }] },
]

export const getProvince = (code: string) => PROVINCES.find((p) => p.code === code) ?? PROVINCES[6]

/**
 * The sales tax a restaurant charges, as one short text: a province code, 'NONE', or the
 * restaurant's own taxes spelled out ('C:GST|5|all;Liquor|10|alcohol'). A cheque keeps the code it
 * was first paid under, so changing the set-up later never rewrites an old receipt.
 * Mirrors tax_code / taxes_for in the server's core/tax.py.
 */
export function taxCode(s: Pick<Settings, 'province' | 'salesTax'>): string {
  const sales = s.salesTax
  if (sales?.mode === 'none') return 'NONE'
  if (sales?.mode === 'custom' && sales.taxes.length) return `C:${sales.taxes.map((t) => `${t.name}|${t.rate}|${t.appliesTo}`).join(';')}`
  return s.province || 'ON'
}

export function taxesFor(code: string): TaxComponent[] {
  if (code === 'NONE') return []
  if (code.startsWith('C:'))
    return code
      .slice(2)
      .split(';')
      .map((part) => part.split('|'))
      .filter((b) => b.length === 3 && ['all', 'food', 'alcohol'].includes(b[2]) && Number.isFinite(Number(b[1])))
      .map((b) => ({ name: b[0], rate: Number(b[1]), appliesTo: b[2] as TaxComponent['appliesTo'] }))
  return getProvince(code).taxes
}

/** How a tax set-up reads in a sentence: "HST 13%", "No sales tax". */
export const taxLabel = (code: string) => taxesFor(code).map((x) => `${x.name} ${x.rate}%${x.appliesTo !== 'all' ? ` (${x.appliesTo})` : ''}`).join(' + ') || 'No sales tax'

export interface Totals {
  subtotal: number
  discount: number
  net: number
  taxes: { name: string; rate: number; amount: number }[]
  taxTotal: number
  total: number
  items: number
}

export function calcTotals(lines: OrderLine[], discount: Discount | null, provinceCode: string): Totals {
  const defs = taxesFor(provinceCode)
  const sub = { food: 0, alcohol: 0 }
  let items = 0
  for (const l of lines) {
    sub[l.taxClass] += l.unitPrice * l.qty
    items += l.qty
  }
  const subtotal = round2(sub.food + sub.alcohol)
  let disc = 0
  if (discount && subtotal > 0 && Number.isFinite(discount.value)) {
    disc = discount.type === 'pct' ? (subtotal * discount.value) / 100 : discount.value
  }
  // a discount can take a cheque to zero but never below, and never adds to it
  disc = round2(Math.min(Math.max(disc, 0), subtotal))
  const factor = subtotal > 0 ? (subtotal - disc) / subtotal : 1
  const base = { food: sub.food * factor, alcohol: sub.alcohol * factor }
  const taxes = defs
    .map((t) => ({
      name: t.name,
      rate: t.rate,
      amount: round2(((t.appliesTo === 'all' ? base.food + base.alcohol : base[t.appliesTo]) * t.rate) / 100),
    }))
    .filter((t) => t.amount > 0 || t.name === defs[0].name)
  const taxTotal = round2(taxes.reduce((s, t) => s + t.amount, 0))
  const net = round2(subtotal - disc)
  return { subtotal, discount: disc, net, taxes, taxTotal, total: round2(net + taxTotal), items }
}

/** Totals for a cheque. Once a payment has been taken the tax province is fixed on the order. */
export const orderTotals = (o: Order, province: string) => calcTotals(o.lines, o.discount, o.province ?? province)

/** Portion of a payment that counts against the cheque (a cash payment is rounded, the cheque is not). */
export const applied = (p: Payment) => round2(p.amount - (p.rounding ?? 0))
export const appliedTotal = (payments: Payment[]) => round2(payments.reduce((s, p) => s + applied(p), 0))
export const roundingTotal = (payments: Payment[]) => round2(payments.reduce((s, p) => s + (p.rounding ?? 0), 0))
/** What is still owed on a cheque: total + tip, less what has been applied so far. */
export const balanceDue = (o: Order, province: string, tip = o.tip) => round2(orderTotals(o, province).total + tip - appliedTotal(o.payments))
