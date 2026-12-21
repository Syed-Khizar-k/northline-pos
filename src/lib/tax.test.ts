import { describe, expect, it } from 'vitest'
import type { OrderLine } from '../types'
import { PROVINCES, calcTotals, getProvince, taxCode, taxLabel, taxesFor } from './tax'

const line = (unitPrice: number, qty = 1, taxClass: OrderLine['taxClass'] = 'food'): OrderLine => ({
  id: `l${Math.random()}`,
  itemId: 'm1',
  name: 'Item',
  emoji: '',
  unitPrice,
  qty,
  modifiers: [],
  note: '',
  taxClass,
  station: 'Grill',
  sent: false,
})
const FOOD_80_WINE_20 = [line(80), line(20, 1, 'alcohol')]

describe('calcTotals', () => {
  it('charges 13% HST on everything in Ontario', () => {
    const t = calcTotals(FOOD_80_WINE_20, null, 'ON')
    expect(t.subtotal).toBe(100)
    expect(t.taxes).toEqual([{ name: 'HST', rate: 13, amount: 13 }])
    expect(t.total).toBe(113)
    expect(t.items).toBe(2)
  })

  it('adds the 10% liquor PST only to alcohol in British Columbia', () => {
    const t = calcTotals(FOOD_80_WINE_20, null, 'BC')
    expect(t.taxes.map((x) => x.amount)).toEqual([5, 2])
    expect(t.total).toBe(107)
  })

  it('splits food PST and liquor tax in Saskatchewan', () => {
    const t = calcTotals(FOOD_80_WINE_20, null, 'SK')
    expect(Object.fromEntries(t.taxes.map((x) => [x.name, x.amount]))).toEqual({ GST: 5, PST: 4.8, 'Liquor tax': 2 })
  })

  it('charges GST and QST separately in Québec', () => {
    const t = calcTotals([line(100)], null, 'QC')
    expect(t.taxes.map((x) => x.amount)).toEqual([5, 9.98])
    expect(t.total).toBe(114.98)
  })

  it('applies a percentage discount before tax, across both tax classes', () => {
    const t = calcTotals(FOOD_80_WINE_20, { type: 'pct', value: 10, reason: 'x' }, 'BC')
    expect(t.discount).toBe(10)
    expect(t.net).toBe(90)
    // GST on 90, liquor PST on 18
    expect(t.taxes.map((x) => x.amount)).toEqual([4.5, 1.8])
  })

  it('never lets a fixed discount exceed the subtotal', () => {
    const t = calcTotals([line(6)], { type: 'amt', value: 10, reason: 'voucher' }, 'ON')
    expect(t.discount).toBe(6)
    expect(t.net).toBe(0)
    expect(t.total).toBe(0)
  })

  it('caps a percentage discount at 100% and ignores a negative one', () => {
    expect(calcTotals([line(50)], { type: 'pct', value: 150, reason: 'x' }, 'ON').total).toBe(0)
    expect(calcTotals([line(50)], { type: 'pct', value: -20, reason: 'x' }, 'ON').total).toBe(56.5)
  })

  it('handles an empty cheque', () => {
    const t = calcTotals([], null, 'ON')
    expect(t).toMatchObject({ subtotal: 0, discount: 0, net: 0, taxTotal: 0, total: 0, items: 0 })
  })

  it('keeps totals to the cent for awkward prices', () => {
    const t = calcTotals([line(0.1, 3), line(19.99, 7)], null, 'ON')
    expect(t.subtotal).toBe(140.23)
    expect(t.total).toBe(Math.round((t.net + t.taxTotal) * 100) / 100)
    expect(Number.isInteger(Math.round(t.total * 100))).toBe(true)
  })
})

describe('provinces', () => {
  it('covers all 13 provinces and territories', () => {
    expect(PROVINCES).toHaveLength(13)
    expect(new Set(PROVINCES.map((p) => p.code)).size).toBe(13)
  })
  it('falls back to Ontario for an unknown code', () => {
    expect(getProvince('??').code).toBe('ON')
  })
})

describe('the restaurant\'s own choice of sales tax', () => {
  it('uses the province unless the owner chose otherwise', () => {
    expect(taxCode({ province: 'BC' })).toBe('BC')
    expect(taxCode({ province: 'BC', salesTax: { mode: 'province', taxes: [{ name: 'X', rate: 1, appliesTo: 'all' }] } })).toBe('BC')
    expect(taxesFor('BC')).toEqual(getProvince('BC').taxes)
  })

  it('charges nothing when sales tax is switched off', () => {
    const code = taxCode({ province: 'ON', salesTax: { mode: 'none', taxes: [] } })
    expect(code).toBe('NONE')
    const t = calcTotals(FOOD_80_WINE_20, null, code)
    expect(t.taxes).toEqual([])
    expect(t.taxTotal).toBe(0)
    expect(t.total).toBe(100)
    expect(taxLabel(code)).toBe('No sales tax')
  })

  it('charges the restaurant\'s own taxes on what each applies to', () => {
    const code = taxCode({
      province: 'ON',
      salesTax: { mode: 'custom', taxes: [{ name: 'Sales tax', rate: 7.5, appliesTo: 'all' }, { name: 'Liquor levy', rate: 10, appliesTo: 'alcohol' }] },
    })
    expect(code).toBe('C:Sales tax|7.5|all;Liquor levy|10|alcohol')
    expect(taxesFor(code)).toEqual([
      { name: 'Sales tax', rate: 7.5, appliesTo: 'all' },
      { name: 'Liquor levy', rate: 10, appliesTo: 'alcohol' },
    ])
    const t = calcTotals(FOOD_80_WINE_20, null, code)
    expect(t.taxes.map((x) => [x.name, x.amount])).toEqual([['Sales tax', 7.5], ['Liquor levy', 2]])
    expect(t.total).toBe(109.5)
  })

  it('falls back to the province when "own taxes" is chosen with none listed', () => {
    expect(taxCode({ province: 'AB', salesTax: { mode: 'custom', taxes: [] } })).toBe('AB')
  })
})
