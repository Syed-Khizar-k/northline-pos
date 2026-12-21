import type { DaySales, MenuItem, Order, OrderType } from '../types'
import { dateKey, round2, startOfDay } from './format'
import { appliedTotal, orderTotals, roundingTotal } from './tax'

export interface TodaySales extends DaySales {
  tax: number
  topItems: { name: string; emoji: string; qty: number; revenue: number }[]
  discounts: number
  refunds: number
  voids: number
  /** cash rounding gained or lost across all cash payments */
  rounding: number
  /** part-payments already taken on cheques that are still open */
  deposits: number
}

/** Roll today's paid cheques into the same shape as a history day. */
export function todaySales(orders: Order[], menu: MenuItem[], province: string): TodaySales {
  const catOf = new Map(menu.map((m) => [m.id, m.category]))
  const day: DaySales = {
    date: dateKey(new Date()),
    net: 0,
    orders: 0,
    guests: 0,
    tips: 0,
    labour: 0,
    byCategory: {},
    byHour: Array(24).fill(0),
    byPayment: {},
    byType: { 'dine-in': 0, takeout: 0, delivery: 0 } as Record<OrderType, number>,
  }
  let tax = 0
  let discounts = 0
  let refunds = 0
  let voids = 0
  let rounding = 0
  let deposits = 0
  const items = new Map<string, { name: string; emoji: string; qty: number; revenue: number }>()
  // a cheque closed yesterday can still be loaded (its food is still cooking) — it is not today's sale
  const dayStart = startOfDay(Date.now()).getTime()
  for (const o of orders) {
    if (o.status !== 'open' && (o.paidAt ?? o.createdAt) < dayStart) continue
    const t = orderTotals(o, province)
    if (o.status === 'refunded') refunds += t.total
    if (o.status === 'void') voids += t.total
    // money in the till counts whatever happened to the cheque afterwards, so the tenders reconcile
    if (o.status !== 'void' && o.status !== 'refunded') {
      for (const p of o.payments) day.byPayment[p.method] = round2((day.byPayment[p.method] ?? 0) + p.amount)
      rounding += roundingTotal(o.payments)
      if (o.status === 'open') deposits += appliedTotal(o.payments)
    }
    if (o.status !== 'paid') continue
    day.net += t.net
    day.orders++
    day.guests += o.guests
    day.tips += o.tip
    tax += t.taxTotal
    discounts += t.discount
    day.byHour[new Date(o.paidAt ?? o.createdAt).getHours()] += t.net
    day.byType[o.type] += t.net
    const f = t.subtotal > 0 ? t.net / t.subtotal : 1
    for (const l of o.lines) {
      const c = catOf.get(l.itemId) ?? 'Other'
      const rev = l.unitPrice * l.qty * f
      day.byCategory[c] = (day.byCategory[c] ?? 0) + rev
      const it = items.get(l.itemId) ?? { name: l.name, emoji: l.emoji, qty: 0, revenue: 0 }
      it.qty += l.qty
      it.revenue += rev
      items.set(l.itemId, it)
    }
  }
  day.net = round2(day.net)
  return {
    ...day,
    tax: round2(tax),
    discounts: round2(discounts),
    refunds: round2(refunds),
    voids: round2(voids),
    rounding: round2(rounding),
    deposits: round2(deposits),
    topItems: [...items.values()].sort((a, b) => b.revenue - a.revenue),
  }
}

export const sum = <T,>(arr: T[], f: (x: T) => number) => arr.reduce((s, x) => s + f(x), 0)
export const delta = (cur: number, prev: number) => (prev && Number.isFinite(cur / prev) ? ((cur - prev) / prev) * 100 : 0)
