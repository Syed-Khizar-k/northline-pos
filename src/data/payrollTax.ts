/**
 * Payroll deduction figures for one tax year, as CRA publishes them in guide T4127
 * ("Payroll Deductions Formulas"). Replace this file's numbers each January (and in July when CRA
 * issues a mid-year edition). src/lib/deductions.ts holds the arithmetic and does not change.
 *
 * These are from the 123rd edition, in force from 1 July 2026. For British Columbia, Newfoundland
 * and Labrador and Prince Edward Island that edition gives catch-up values for pays from July to
 * December (their rates changed mid-year); the full-year figures are noted beside each.
 * Quebec is not here: its provincial deductions go to Revenu Québec under separate rules.
 *
 * Amounts are dollars a year; rates are fractions (0.0595 = 5.95%).
 */
export const TAX_YEAR = 2026

/** [upper limit of the bracket (null = no limit), rate] */
export type Bracket = [number | null, number]

export interface ProvinceTable {
  brackets: Bracket[]
  /** basic personal amount, used when a person has no provincial claim amount entered */
  bpa: number
  /** surtax on the basic provincial tax: [tax above this, rate] */
  surtax?: [number, number][]
  /**
   * low-income tax reduction.
   *  income: `amount` off the tax, shrinking by `rate` of the income above `from`, nothing above `to` (British Columbia)
   *  ontario: twice `amount` less the tax, never more than the tax
   */
  reduction?: { kind: 'income'; amount: number; from: number; rate: number; to: number } | { kind: 'ontario'; amount: number }
  /** the basic personal amount shrinks to nothing between these incomes (Manitoba) */
  bpaPhaseOut?: { from: number; to: number }
  /** the basic personal amount is the federal one, and the Canada employment amount earns a credit too (Yukon) */
  followsFederal?: boolean
  /** an extra credit of `rate` of the credits above `over` (Alberta) */
  supplement?: { over: number; rate: number }
  /** a premium charged on income in bands: [income above, premium at that point, rate on the excess, most it reaches in the band] */
  healthPremium?: [number, number, number, number][]
}

export const FEDERAL = {
  cpp: {
    rate: 0.0595,
    /** the part of the rate that earns a tax credit; the rest (the enhancement) is deducted from income */
    baseRate: 0.0495,
    exemption: 3500,
    ympe: 74600,
    rate2: 0.04,
    yampe: 85000,
  },
  ei: { rate: 0.0163, mie: 68900 },
  brackets: [
    [58523, 0.14],
    [117045, 0.205],
    [181440, 0.26],
    [258482, 0.29],
    [null, 0.33],
  ] as Bracket[],
  /** basic personal amount: full below `bpaFrom`, shrinking to `bpaMin` at `bpaTo` */
  bpa: 16452,
  bpaMin: 14829,
  bpaFrom: 181440,
  bpaTo: 258482,
  /** Canada employment amount */
  employmentAmount: 1501,
}

export const PROVINCES: Record<string, ProvinceTable> = {
  ON: {
    brackets: [
      [53891, 0.0505],
      [107785, 0.0915],
      [150000, 0.1116],
      [220000, 0.1216],
      [null, 0.1316],
    ],
    bpa: 12989,
    surtax: [
      [5818, 0.2],
      [7446, 0.36],
    ],
    reduction: { kind: 'ontario', amount: 300 },
    healthPremium: [
      [20000, 0, 0.06, 300],
      [36000, 300, 0.06, 450],
      [48000, 450, 0.25, 600],
      [72000, 600, 0.25, 750],
      [200000, 750, 0.25, 900],
    ],
  },
  AB: {
    brackets: [[61200, 0.08], [154259, 0.1], [185111, 0.12], [246813, 0.13], [370220, 0.14], [null, 0.15]],
    bpa: 22769,
    supplement: { over: 4896, rate: 0.25 },
  },
  // July–December pays. Full-year: lowest rate 0.056, reduction 690.
  BC: {
    brackets: [[50363, 0.0614], [100728, 0.077], [115648, 0.105], [140430, 0.1229], [190405, 0.147], [265545, 0.168], [null, 0.205]],
    bpa: 13216,
    reduction: { kind: 'income', amount: 805, from: 25570, rate: 0.0356, to: 44952 },
  },
  MB: {
    brackets: [[47000, 0.108], [100000, 0.1275], [null, 0.174]],
    bpa: 15780,
    bpaPhaseOut: { from: 200000, to: 400000 },
  },
  NB: { brackets: [[52333, 0.094], [104666, 0.14], [193861, 0.16], [null, 0.195]], bpa: 13664 },
  // July–December pays. Full-year basic personal amount: 13,094.
  NL: {
    brackets: [[44678, 0.087], [89354, 0.145], [159528, 0.158], [223340, 0.178], [285319, 0.198], [570638, 0.208], [1141275, 0.213], [null, 0.218]],
    bpa: 15000,
  },
  NS: { brackets: [[30995, 0.0879], [61991, 0.1495], [97417, 0.1667], [157124, 0.175], [null, 0.21]], bpa: 11932 },
  NT: { brackets: [[53003, 0.059], [106009, 0.086], [172346, 0.122], [null, 0.1405]], bpa: 18198 },
  NU: { brackets: [[55801, 0.04], [111602, 0.07], [181439, 0.09], [null, 0.115]], bpa: 19659 },
  // July–December pays. Full-year top rate: 0.20.
  PE: { brackets: [[33928, 0.095], [65820, 0.1347], [106890, 0.166], [142520, 0.1762], [200000, 0.19], [null, 0.21]], bpa: 15000 },
  SK: { brackets: [[54532, 0.105], [155805, 0.125], [null, 0.145]], bpa: 20381 },
  YT: {
    brackets: [[58523, 0.064], [117045, 0.09], [181440, 0.109], [500000, 0.128], [null, 0.15]],
    bpa: 16452,
    followsFederal: true,
  },
}
