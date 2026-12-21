import { FEDERAL, PROVINCES, TAX_YEAR, type Bracket, type ProvinceTable } from '../data/payrollTax'
import { round2 } from './format'

/**
 * Source deductions for one pay, worked out the way CRA's payroll formulas (guide T4127, option 1)
 * do it: the pay is annualised, tax is taken from the federal and provincial brackets less the
 * non-refundable credits, and CPP and EI stop at their yearly maximums using what the person has
 * already paid this year.
 *
 * The figures come from src/data/payrollTax.ts. A restaurant can replace the headline ones
 * (Settings → Payroll deductions) when CRA publishes new rates.
 */

/** Figures a restaurant may have changed from the built-in tables. */
export interface TaxOverrides {
  cppRate?: number
  cppExemption?: number
  ympe?: number
  cpp2Rate?: number
  yampe?: number
  eiRate?: number
  mie?: number
  fedBpa?: number
  provBpa?: number
}

/** What the person has been paid, and has had deducted, earlier in the calendar year. */
export interface YearToDate {
  gross: number
  cpp: number
  cpp2: number
  ei: number
}

export interface DeductionInput {
  /** taxable pay this period (tips paid out directly by guests are not part of it) */
  gross: number
  /** pay periods in a year: 52, 26, 24 or 12 */
  perYear: number
  province: string
  ytd?: YearToDate
  /** total claim amounts from the TD1 forms; empty = the basic personal amount */
  claimFed?: number | null
  claimProv?: number | null
  /** extra tax the person asked to have taken off each pay */
  extraTax?: number
  cppExempt?: boolean
  eiExempt?: boolean
  overrides?: TaxOverrides
  /** the restaurant's own choice of what payroll takes off; anything left out is on */
  on?: { cpp?: boolean; ei?: boolean; tax?: boolean }
}

export interface Deductions {
  cpp: number
  /** second CPP contribution, on earnings above the first ceiling */
  cpp2: number
  ei: number
  fedTax: number
  provTax: number
  tax: number
}

export const NO_YTD: YearToDate = { gross: 0, cpp: 0, cpp2: 0, ei: 0 }

/** The figures in force: the built-in table with the restaurant's own changes on top. */
export function ratesFor(province: string, o: TaxOverrides = {}) {
  const prov: ProvinceTable | undefined = PROVINCES[province]
  const pick = (v: number | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d)
  const cppRate = pick(o.cppRate, FEDERAL.cpp.rate)
  const cppExemption = pick(o.cppExemption, FEDERAL.cpp.exemption)
  const ympe = pick(o.ympe, FEDERAL.cpp.ympe)
  const cpp2Rate = pick(o.cpp2Rate, FEDERAL.cpp.rate2)
  const yampe = Math.max(ympe, pick(o.yampe, FEDERAL.cpp.yampe))
  const eiRate = pick(o.eiRate, FEDERAL.ei.rate)
  const mie = pick(o.mie, FEDERAL.ei.mie)
  return {
    year: TAX_YEAR,
    cppRate,
    cppExemption,
    ympe,
    cppMax: round2((ympe - cppExemption) * cppRate),
    cpp2Rate,
    yampe,
    cpp2Max: round2((yampe - ympe) * cpp2Rate),
    eiRate,
    mie,
    eiMax: round2(mie * eiRate),
    fedBpa: pick(o.fedBpa, FEDERAL.bpa),
    fedBpaChanged: typeof o.fedBpa === 'number',
    provBpa: pick(o.provBpa, prov?.bpa ?? 0),
    /** false where provincial tax is not collected through CRA (Quebec) or the province is unknown */
    provincial: !!prov,
    prov,
  }
}

function bracketTax(income: number, brackets: Bracket[]) {
  let tax = 0
  let from = 0
  for (const [limit, rate] of brackets) {
    const to = limit ?? Infinity
    if (income > from) tax += (Math.min(income, to) - from) * rate
    from = to
  }
  return tax
}

/** The federal basic personal amount shrinks from its full value to its minimum across the top bracket. */
function federalBpa(income: number, full: number) {
  const { bpaMin, bpaFrom, bpaTo, bpa } = FEDERAL
  if (full !== bpa || income <= bpaFrom) return full
  if (income >= bpaTo) return bpaMin
  return full - ((income - bpaFrom) * (full - bpaMin)) / (bpaTo - bpaFrom)
}

function provincialTax(prov: ProvinceTable, income: number, claim: number, cppEi: number) {
  const lowest = prov.brackets[0][1]
  let credits = lowest * claim + lowest * cppEi
  if (prov.supplement) credits += Math.max(0, credits - prov.supplement.over) * prov.supplement.rate
  if (prov.followsFederal) credits += lowest * Math.min(income, FEDERAL.employmentAmount)
  let tax = Math.max(0, bracketTax(income, prov.brackets) - credits)
  // a surtax is charged on the basic tax itself, above each threshold
  if (prov.surtax) tax += prov.surtax.reduce((s, [over, rate]) => s + Math.max(0, tax - over) * rate, 0)
  // a low-income reduction: the full amount below `from`, shrinking by `rate` of the income above it
  if (prov.reduction) {
    const r = prov.reduction
    if (r.kind === 'income') tax = Math.max(0, tax - (income > r.to ? 0 : Math.max(0, r.amount - Math.max(0, income - r.from) * r.rate)))
    // Ontario: the reduction is twice the personal amount less the tax, and never more than the tax
    else tax = Math.max(0, tax - Math.max(0, Math.min(tax, r.amount * 2 - tax)))
  }
  // a health premium charged on income, in bands
  if (prov.healthPremium) {
    let hp = 0
    for (const [from, base, rate, cap] of prov.healthPremium) if (income > from) hp = Math.min(cap, base + (income - from) * rate)
    tax += hp
  }
  return tax
}

export function deductionsFor(input: DeductionInput): Deductions {
  const P = Math.max(1, input.perYear)
  const gross = Math.max(0, input.gross)
  const ytd = input.ytd ?? NO_YTD
  const r = ratesFor(input.province, input.overrides)
  if (gross === 0) return { cpp: 0, cpp2: 0, ei: 0, fedTax: 0, provTax: 0, tax: 0 }

  // CPP: on this pay less the period's share of the exemption, until the year's maximum is reached
  const noCpp = input.cppExempt || input.on?.cpp === false
  const noEi = input.eiExempt || input.on?.ei === false
  const cpp = noCpp ? 0 : round2(Math.max(0, Math.min(r.cppMax - ytd.cpp, (gross - r.cppExemption / P) * r.cppRate)))
  // CPP2: only on the part of the year's earnings between the two ceilings
  const before = Math.min(Math.max(ytd.gross, r.ympe), r.yampe)
  const after = Math.min(Math.max(ytd.gross + gross, r.ympe), r.yampe)
  const cpp2 = noCpp ? 0 : round2(Math.max(0, Math.min(r.cpp2Max - ytd.cpp2, (after - before) * r.cpp2Rate)))
  const ei = noEi ? 0 : round2(Math.max(0, Math.min(r.eiMax - ytd.ei, gross * r.eiRate)))

  // the enhanced part of CPP (and all of CPP2) is a deduction from income, the base part a credit
  const baseShare = FEDERAL.cpp.baseRate / FEDERAL.cpp.rate
  const annualCpp = Math.min(r.cppMax, cpp * P)
  const income = Math.max(0, P * (gross - cpp2) - annualCpp * (1 - baseShare))
  const creditBase = annualCpp * baseShare + Math.min(r.eiMax, ei * P)

  // income tax switched off by the restaurant: nothing is withheld, not even extra tax asked for on a TD1
  if (input.on?.tax === false) return { cpp, cpp2, ei, fedTax: 0, provTax: 0, tax: 0 }

  const fedLowest = FEDERAL.brackets[0][1]
  const fedClaim = input.claimFed ?? federalBpa(income, r.fedBpa)
  const fed = Math.max(0, bracketTax(income, FEDERAL.brackets) - fedLowest * (fedClaim + creditBase + Math.min(income, FEDERAL.employmentAmount)))
  let provClaim = input.claimProv ?? r.provBpa
  if (input.claimProv == null && r.prov && input.overrides?.provBpa == null) {
    const po = r.prov.bpaPhaseOut
    if (r.prov.followsFederal) provClaim = federalBpa(income, FEDERAL.bpa)
    else if (po && income > po.from) provClaim = income >= po.to ? 0 : r.provBpa * (1 - (income - po.from) / (po.to - po.from))
  }
  const prov = r.prov ? provincialTax(r.prov, income, provClaim, creditBase) : 0

  const fedTax = round2(fed / P)
  const provTax = round2(prov / P)
  return { cpp, cpp2, ei, fedTax, provTax, tax: round2(fedTax + provTax + Math.max(0, input.extraTax ?? 0)) }
}
