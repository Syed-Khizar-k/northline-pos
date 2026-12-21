import type { AttendanceRecord, Employee, Settings } from '../types'
import { BREAK_AFTER_MIN, MAX_SHIFT_MIN } from '../config'
import { deductionsFor, type YearToDate } from './deductions'
import { addDays, dateKey, parseKey, round2 } from './format'

/**
 * Hours actually worked on a record (open shifts count up to "now").
 * A clock-out earlier than the clock-in means the shift ran past midnight (a bar closing at 2 a.m.);
 * anything that would make a shift longer than MAX_SHIFT_MIN is a bad punch and counts as zero
 * until a manager corrects it.
 */
export function workedHours(r: AttendanceRecord, s: Pick<Settings, 'unpaidBreakMin'>, nowMin?: number): number {
  if (r.clockIn == null) return 0
  const out = r.clockOut ?? nowMin
  if (out == null) return 0
  let raw = out - r.clockIn
  if (raw < 0) raw += 24 * 60
  if (raw > MAX_SHIFT_MIN) return 0
  const brk = raw > BREAK_AFTER_MIN ? Math.max(0, s.unpaidBreakMin) : 0
  return Math.max(0, (raw - brk) / 60)
}

/** A shift still open from an earlier day — someone forgot to punch out. Needs a manager before payroll. */
export const isStaleOpen = (r: AttendanceRecord, todayKey: string, nowMin: number) =>
  r.clockIn != null &&
  r.clockOut == null &&
  r.date < todayKey &&
  !(r.date === dateKey(addDays(parseKey(todayKey), -1)) && nowMin < r.clockIn && nowMin + 1440 - r.clockIn <= MAX_SHIFT_MIN)

/** Paid hours on a record as of now: live for today's open shift and for last night's still running. */
export const hoursAt = (r: AttendanceRecord, s: Pick<Settings, 'unpaidBreakMin'>, todayKey: string, nowMin: number) =>
  workedHours(r, s, r.clockOut == null && r.clockIn != null && (r.date === todayKey || !isStaleOpen(r, todayKey, nowMin)) && r.date <= todayKey ? nowMin : undefined)

/** What must be reviewed before a period can be paid: finished shifts, absences, leave and forgotten punch-outs. */
export const needsApproval = (r: AttendanceRecord, todayKey: string, nowMin: number) =>
  !r.approved && (r.clockOut != null || r.status === 'absent' || r.status === 'leave' || isStaleOpen(r, todayKey, nowMin))

export interface PayPeriod {
  key: string
  start: Date
  end: Date
  payDate: Date
  isCurrent: boolean
}

export type PayFrequency = 'Weekly' | 'Bi-weekly' | 'Semi-monthly' | 'Monthly'
export const PAY_FREQUENCIES: { id: PayFrequency; perYear: number; about: string }[] = [
  { id: 'Weekly', perYear: 52, about: 'Every week — 52 pay days a year' },
  { id: 'Bi-weekly', perYear: 26, about: 'Every two weeks — 26 pay days a year' },
  { id: 'Semi-monthly', perYear: 24, about: 'The 1st–15th and the 16th–month end — 24 pay days a year' },
  { id: 'Monthly', perYear: 12, about: 'Each calendar month — 12 pay days a year' },
]
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const SALARY_PER = { year: 1, month: 12, week: 52 } as const
export type SalaryPer = keyof typeof SALARY_PER

type RuleSettings = Partial<Pick<Settings, 'payFrequency' | 'payWeekStart' | 'payDelayDays' | 'workDaysPerWeek' | 'otRule' | 'otDailyThreshold' | 'salaryDeduction' | 'salaryProrate' | 'paidLeave'>>

/** The pay rules of a restaurant with every gap filled, so a restaurant set up before a rule existed keeps its old behaviour. */
export function payRules(s: RuleSettings = {}) {
  const int = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d)
  const freq = PAY_FREQUENCIES.find((f) => f.id === s.payFrequency) ?? PAY_FREQUENCIES[1]
  return {
    frequency: freq.id,
    perYear: freq.perYear,
    weekStart: int(s.payWeekStart, 0, 6, 1),
    payDelay: int(s.payDelayDays, 0, 31, 5),
    workDays: int(s.workDaysPerWeek, 1, 7, 5),
    otRule: (['weekly', 'daily', 'both', 'none'] as const).find((x) => x === s.otRule) ?? 'weekly',
    otDaily: typeof s.otDailyThreshold === 'number' && s.otDailyThreshold > 0 ? s.otDailyThreshold : 8,
    salaryDeduction: (['working', 'calendar', 'none'] as const).find((x) => x === s.salaryDeduction) ?? 'working',
    prorate: s.salaryProrate !== false,
    paidLeave: s.paidLeave !== false,
  }
}
export type PayRules = ReturnType<typeof payRules>

const ANCHOR = new Date(2026, 0, 5) // a Monday
// calendar days, not elapsed hours: a day is 23 or 25 hours long when the clocks change
const dayDiff = (a: Date, b: Date) => Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86400000)

/** First and last day of the pay period a day belongs to (the server draws the same lines: core/state.py). */
function boundsOf(d: Date, r: PayRules): [Date, Date] {
  const y = d.getFullYear()
  const m = d.getMonth()
  if (r.frequency === 'Monthly') return [new Date(y, m, 1), new Date(y, m + 1, 0)]
  if (r.frequency === 'Semi-monthly') return d.getDate() <= 15 ? [new Date(y, m, 1), new Date(y, m, 15)] : [new Date(y, m, 16), new Date(y, m + 1, 0)]
  const len = r.frequency === 'Weekly' ? 7 : 14
  const anchor = addDays(ANCHOR, (r.weekStart + 6) % 7)
  const start = addDays(anchor, Math.floor(dayDiff(d, anchor) / len) * len)
  return [start, addDays(start, len - 1)]
}

/** The latest pay periods, newest first. Index 0 is the one in progress. */
export function getPayPeriods(count = 4, now = new Date(), settings?: RuleSettings): PayPeriod[] {
  const r = payRules(settings)
  const out: PayPeriod[] = []
  let day = now
  for (let i = 0; i < count; i++) {
    const [start, end] = boundsOf(day, r)
    out.push({ key: dateKey(start), start, end, payDate: addDays(end, r.payDelay), isCurrent: i === 0 })
    day = addDays(start, -1)
  }
  return out
}

/** Key of the pay period a date belongs to. */
export const periodKeyOf = (date: string, settings?: RuleSettings) => dateKey(boundsOf(parseKey(date), payRules(settings))[0])

/** Is this day inside a pay period that has been approved? Approved periods keep their own end date. */
export const isLocked = (runs: Record<string, { end?: string }>, date: string) =>
  Object.entries(runs).some(([key, run]) => key <= date && date <= (run.end ?? dateKey(addDays(parseKey(key), 13))))

/** A salary as an amount per year, whichever way it was entered. */
export const annualSalary = (e: Pick<Employee, 'rate' | 'salaryPer'>) => (Number.isFinite(e.rate) ? Math.max(0, e.rate) : 0) * SALARY_PER[e.salaryPer ?? 'year']
/** What one working day of a salaried person costs — used for labour cost on the dashboard. */
export const salaryPerDay = (e: Pick<Employee, 'rate' | 'salaryPer'>, settings?: RuleSettings) => annualSalary(e) / (payRules(settings).workDays * 52)

const isWorkDay = (d: Date, r: PayRules) => (d.getDay() - r.weekStart + 7) % 7 < r.workDays
/** Days from `from` to `to` inclusive that count for salary: working days, or every day. */
function countDays(from: Date, to: Date, r: PayRules, workingOnly: boolean) {
  let n = 0
  for (let d = from; dayDiff(d, to) <= 0; d = addDays(d, 1)) if (!workingOnly || isWorkDay(d, r)) n++
  return n
}

export interface PayLine {
  employee: Employee
  shifts: number
  lates: number
  absences: number
  leaveDays: number
  regHours: number
  otHours: number
  regPay: number
  otPay: number
  vacationPay: number
  gross: number
  tips: number
  cpp: number
  /** second CPP contribution, on earnings above the first ceiling (absent in runs approved before it existed) */
  cpp2?: number
  ei: number
  /** income tax: federal + provincial + any extra the person asked for */
  tax: number
  fedTax?: number
  provTax?: number
  deductions: number
  net: number
  /** salaried staff: the full amount for the period, and what was taken off it (absent in runs approved before these existed) */
  periodSalary?: number
  unpaidDays?: number
  dayRate?: number
  /** share of the period the person was employed for (1 unless hired part-way through) */
  employedShare?: number
}

export function computePayLine(
  employee: Employee,
  records: AttendanceRecord[],
  period: PayPeriod,
  settings: Settings,
  tips: number,
  nowMin?: number,
  /** what the person was paid and had deducted earlier this calendar year, so CPP and EI stop at their yearly maximums */
  ytd?: YearToDate,
): PayLine {
  const rules = payRules(settings)
  const startK = dateKey(period.start)
  const endK = dateKey(period.end)
  const todayK = dateKey(new Date())
  const yesterdayK = dateKey(addDays(new Date(), -1))
  const rate = Number.isFinite(employee.rate) ? Math.max(0, employee.rate) : 0
  const mine = records.filter((r) => r.employeeId === employee.id && r.date >= startK && r.date <= endK)

  // hours per work week (weeks start on the restaurant's own first day) and per day
  const byWeek = new Map<string, number>()
  const byDay = new Map<string, number>()
  let shifts = 0
  let lates = 0
  let absences = 0
  let leaveDays = 0
  let total = 0
  for (const r of mine) {
    if (r.status === 'absent') absences++
    if (r.status === 'leave') leaveDays++
    if (r.status === 'late') lates++
    if (r.clockIn != null) {
      shifts++
      // an open shift is live today, or last night's close still running past midnight
      const live = r.date === todayK || (r.date === yesterdayK && nowMin != null && nowMin < r.clockIn)
      const h = workedHours(r, settings, live ? nowMin : undefined)
      const d = parseKey(r.date)
      const week = dateKey(addDays(d, -((d.getDay() - rules.weekStart + 7) % 7)))
      byWeek.set(week, (byWeek.get(week) ?? 0) + h)
      byDay.set(r.date, (byDay.get(r.date) ?? 0) + h)
      total += h
    }
  }

  const over = (m: Map<string, number>, limit: number) => [...m.values()].reduce((s, h) => s + Math.max(0, h - limit), 0)
  const weeklyOt = over(byWeek, settings.otThreshold)
  const dailyOt = over(byDay, rules.otDaily)
  // "both": whichever rule gives the employee more overtime, never the two added together
  let otHours = rules.otRule === 'weekly' ? weeklyOt : rules.otRule === 'daily' ? dailyOt : rules.otRule === 'both' ? Math.max(weeklyOt, dailyOt) : 0
  let regHours = total - otHours

  let regPay: number
  let otPay = 0
  let salary: Pick<PayLine, 'periodSalary' | 'unpaidDays' | 'dayRate' | 'employedShare'> = {}
  if (employee.payType === 'salary') {
    // Salaried: the same amount every period, less unpaid days, and only for the days employed.
    const perPeriod = annualSalary(employee) / rules.perYear
    const workingOnly = rules.salaryDeduction !== 'calendar'
    const days = Math.max(1, countDays(period.start, period.end, rules, workingOnly))
    const dayRate = rules.salaryDeduction === 'none' ? 0 : perPeriod / days
    const unpaidDays = absences + (rules.paidLeave ? 0 : leaveDays)
    let share = 1
    if (rules.prorate && employee.hireDate && employee.hireDate > startK) share = employee.hireDate > endK ? 0 : countDays(parseKey(employee.hireDate), period.end, rules, workingOnly) / days
    regPay = Math.max(0, perPeriod * share - dayRate * unpaidDays)
    salary = { periodSalary: round2(perPeriod), unpaidDays, dayRate: round2(dayRate), employedShare: share }
    otHours = 0
    regHours = total
  } else {
    regPay = regHours * rate
    otPay = otHours * rate * Math.max(1, settings.otMultiplier)
    // paid sick / personal leave at scheduled hours
    if (rules.paidLeave)
      regPay += mine
        .filter((r) => r.status === 'leave')
        .reduce((s, r) => s + (Math.max(0, r.schedEnd - r.schedStart - settings.unpaidBreakMin) / 60) * rate, 0)
  }

  // Every amount is rounded to the cent once, and the totals are built from the rounded amounts,
  // so the lines printed on a pay stub always add up to the totals beside them.
  regPay = round2(regPay)
  otPay = round2(otPay)
  const vacationPay = employee.payType === 'hourly' ? round2(((regPay + otPay) * settings.vacationPct) / 100) : 0
  const gross = round2(regPay + otPay + vacationPay)
  const { cpp, cpp2, ei, tax, fedTax, provTax } = deductionsFor({
    gross,
    perYear: rules.perYear,
    province: settings.province,
    ytd,
    claimFed: employee.taxClaimFed,
    claimProv: employee.taxClaimProv,
    extraTax: employee.extraTax,
    cppExempt: employee.cppExempt,
    eiExempt: employee.eiExempt,
    overrides: settings.payrollTax,
    on: settings.payrollOn,
  })
  const deductions = round2(cpp + cpp2 + ei + tax)
  tips = round2(Math.max(0, tips))

  return {
    employee,
    shifts,
    lates,
    absences,
    leaveDays,
    regHours: round2(regHours),
    otHours: round2(otHours),
    regPay,
    otPay,
    vacationPay,
    gross,
    tips,
    cpp,
    cpp2,
    ei,
    tax,
    fedTax,
    provTax,
    deductions,
    net: round2(gross - deductions + tips),
    ...salary,
  }
}

export const periodLabel = (p: PayPeriod) => {
  const f = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' })
  return `${f.format(p.start)} – ${f.format(p.end)}, ${p.end.getFullYear()}`
}

export const daysInPeriod = (p: PayPeriod) => Array.from({ length: dayDiff(p.end, p.start) + 1 }, (_, i) => dateKey(addDays(p.start, i)))
export const isWeekend = (k: string) => [0, 6].includes(parseKey(k).getDay())
/** How a pay rate reads on screen: "$18.00/h", "$55,000/yr", "$1,100/wk". */
export const SALARY_SUFFIX: Record<SalaryPer, string> = { year: '/yr', month: '/mo', week: '/wk' }
