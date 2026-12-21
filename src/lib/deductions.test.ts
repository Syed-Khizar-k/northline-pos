import { describe, expect, it } from 'vitest'
import { FEDERAL, PROVINCES } from '../data/payrollTax'
import { deductionsFor, ratesFor } from './deductions'

const pay = (gross: number, extra: Partial<Parameters<typeof deductionsFor>[0]> = {}) => deductionsFor({ gross, perYear: 26, province: 'ON', ...extra })

describe('deductionsFor', () => {
  it('takes nothing from no pay', () => {
    expect(pay(0)).toEqual({ cpp: 0, cpp2: 0, ei: 0, fedTax: 0, provTax: 0, tax: 0 })
  })

  it('works CPP on pay less the period share of the exemption, and EI on all of it', () => {
    const d = pay(2000)
    expect(d.cpp).toBe(Math.round((2000 - FEDERAL.cpp.exemption / 26) * FEDERAL.cpp.rate * 100) / 100)
    expect(d.ei).toBe(Math.round(2000 * FEDERAL.ei.rate * 100) / 100)
    expect(d.cpp2).toBe(0)
    expect(d.tax).toBe(Math.round((d.fedTax + d.provTax) * 100) / 100)
  })

  it('stops CPP and EI at the yearly maximums', () => {
    const r = ratesFor('ON')
    expect(pay(4000, { ytd: { gross: 70000, cpp: r.cppMax - 10, cpp2: 0, ei: r.eiMax - 5 } })).toMatchObject({ cpp: 10, ei: 5 })
    expect(pay(4000, { ytd: { gross: 90000, cpp: r.cppMax, cpp2: r.cpp2Max, ei: r.eiMax } })).toMatchObject({ cpp: 0, cpp2: 0, ei: 0 })
  })

  it('charges CPP2 only on earnings between the two ceilings', () => {
    const r = ratesFor('ON')
    // this pay crosses the first ceiling by $1,000
    expect(pay(5000, { ytd: { gross: r.ympe - 4000, cpp: 0, cpp2: 0, ei: 0 } }).cpp2).toBe(Math.round(1000 * r.cpp2Rate * 100) / 100)
    // and this one runs past the second ceiling
    expect(pay(5000, { ytd: { gross: r.yampe - 500, cpp: 0, cpp2: r.cpp2Max - 20, ei: 0 } }).cpp2).toBe(20)
  })

  it('leaves a low earner with no income tax and taxes more as pay rises', () => {
    expect(pay(400).tax).toBe(0)
    const taxes = [1000, 2000, 4000, 8000, 12000].map((g) => pay(g).tax)
    expect(taxes).toEqual([...taxes].sort((a, b) => a - b))
    expect(taxes[1]).toBeGreaterThan(0)
    // never more than the pay itself
    for (const g of [500, 2000, 9000]) expect(pay(g).tax + pay(g).cpp + pay(g).ei).toBeLessThan(g)
  })

  it('uses the claim amounts, the extra tax and the exemptions set for a person', () => {
    const base = pay(2500)
    expect(pay(2500, { claimFed: 0, claimProv: 0 }).tax).toBeGreaterThan(base.tax)
    expect(pay(2500, { claimFed: 40000, claimProv: 40000 }).tax).toBeLessThan(base.tax)
    expect(pay(2500, { extraTax: 50 }).tax).toBe(Math.round((base.tax + 50) * 100) / 100)
    expect(pay(2500, { cppExempt: true, eiExempt: true })).toMatchObject({ cpp: 0, cpp2: 0, ei: 0 })
  })

  it('follows figures the restaurant changed', () => {
    expect(pay(2000, { overrides: { eiRate: 0.02 } }).ei).toBe(40)
    expect(ratesFor('ON', { ympe: 80000 }).cppMax).toBe(Math.round((80000 - FEDERAL.cpp.exemption) * FEDERAL.cpp.rate * 100) / 100)
  })

  it('works federal tax alone where the province has no table', () => {
    const d = pay(3000, { province: 'QC' })
    expect(d.provTax).toBe(0)
    expect(d.fedTax).toBeGreaterThan(0)
    expect(ratesFor('QC').provincial).toBe(false)
  })

  it('has a usable table for every province listed', () => {
    for (const [code, t] of Object.entries(PROVINCES)) {
      expect(t.bpa, code).toBeGreaterThan(5000)
      expect(t.brackets.at(-1)![0], code).toBeNull()
      const limits = t.brackets.slice(0, -1).map((b) => b[0] as number)
      expect(limits, code).toEqual([...limits].sort((a, b) => a - b))
      expect(pay(3000, { province: code }).provTax, code).toBeGreaterThan(0)
    }
  })

  it('matches a pay worked by hand (Ontario, $2,000 every two weeks)', () => {
    // annual pay 52,000; CPP (2,000 − 3,500/26) × 5.95% = 110.99 a pay, EI 32.60
    const d = pay(2000)
    expect(d.cpp).toBe(110.99)
    expect(d.ei).toBe(32.6)
    // taxable income = 52,000 − enhanced CPP (2,885.74 × 1/5.95 = 485.00) = 51,515.00
    // federal: 51,515 × 14% = 7,212.10; credits 14% × (16,452 + 2,400.74 + 847.60 + 1,501) = 2,968.19 → 4,243.91 → 163.23 a pay
    expect(d.fedTax).toBeCloseTo(163.23, 1)
    // Ontario: 51,515 × 5.05% = 2,601.51; credits 5.05% × (12,989 + 2,400.74 + 847.60) = 819.99 → 1,781.52;
    // no surtax, no reduction (600 − 1,781.52 < 0), health premium 450 + 25% × 3,515 capped at 600 → 2,381.52 → 91.60 a pay
    expect(d.provTax).toBeCloseTo(91.6, 1)
  })

  it('applies each province\'s own rules', () => {
    // British Columbia's reduction stops at its income limit
    const bc = (g: number) => pay(g, { province: 'BC' }).provTax
    expect(bc(900)).toBe(0)
    expect(bc(1800)).toBeGreaterThan(0)
    // Manitoba's basic amount is gone by $400,000, Alberta gets its supplemental credit, Yukon follows the federal amount
    expect(pay(16000, { province: 'MB' }).provTax).toBeGreaterThan(pay(16000, { province: 'MB', claimProv: 15780 }).provTax)
    expect(pay(3000, { province: 'AB' }).provTax).toBeLessThan(pay(3000, { province: 'SK' }).provTax + 200)
    expect(pay(3000, { province: 'YT' }).provTax).toBeGreaterThan(0)
  })

  it('leaves out what the restaurant switched off', () => {
    const all = pay(2000)
    expect(pay(2000, { on: { cpp: true, ei: true, tax: true } })).toEqual(all)
    expect(pay(2000, { on: {} })).toEqual(all)

    const noTax = pay(2000, { on: { tax: false }, extraTax: 50 })
    expect(noTax).toMatchObject({ cpp: all.cpp, ei: all.ei, fedTax: 0, provTax: 0, tax: 0 })

    const noCpp = pay(2000, { on: { cpp: false } })
    expect(noCpp).toMatchObject({ cpp: 0, cpp2: 0, ei: all.ei })
    // with no CPP credit there is a little more tax, never less
    expect(noCpp.tax).toBeGreaterThanOrEqual(all.tax)

    expect(pay(2000, { on: { cpp: false, ei: false, tax: false } })).toEqual({ cpp: 0, cpp2: 0, ei: 0, fedTax: 0, provTax: 0, tax: 0 })
  })
})
