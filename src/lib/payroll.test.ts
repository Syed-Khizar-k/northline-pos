import { describe, expect, it } from 'vitest'
import type { AttendanceRecord, Employee, Settings } from '../types'
import { addDays, dateKey } from './format'
import { computePayLine, daysInPeriod, getPayPeriods, workedHours } from './payroll'

const settings = { unpaidBreakMin: 30, otThreshold: 44, otMultiplier: 1.5, vacationPct: 4, lateGraceMin: 5 } as Settings
const hourly: Employee = { id: 'e9', name: 'Test Cook', role: 'Cook', roleId: 1, payType: 'hourly', rate: 20, email: '', phone: '', hireDate: '2025-01-01', status: 'active', hue: 0 }
const salaried: Employee = { ...hourly, id: 'e8', payType: 'salary', rate: 52000 }
// a closed period well in the past so "today" never falls inside it
const period = getPayPeriods(1, new Date(2026, 1, 20))[0]
const days = daysInPeriod(period)

let n = 0
const shift = (employeeId: string, date: string, clockIn: number | null, clockOut: number | null, status: AttendanceRecord['status'] = 'present'): AttendanceRecord => ({
  id: `a${n++}`,
  employeeId,
  date,
  schedStart: 9 * 60,
  schedEnd: 17 * 60,
  clockIn,
  clockOut,
  status,
  approved: true,
  note: '',
})

describe('workedHours', () => {
  it('deducts the unpaid break only on shifts over 5 hours', () => {
    expect(workedHours(shift('e9', days[0], 540, 540 + 300), settings)).toBe(5)
    expect(workedHours(shift('e9', days[0], 540, 540 + 480), settings)).toBe(7.5)
  })
  it('is zero without a clock-in and never negative', () => {
    expect(workedHours(shift('e9', days[0], null, null), settings)).toBe(0)
    expect(workedHours(shift('e9', days[0], 600, 540), settings)).toBe(0)
  })
  it('counts an open shift up to now', () => {
    expect(workedHours(shift('e9', days[0], 540, null), settings, 540 + 120)).toBe(2)
  })
  it('handles a shift that ends after midnight', () => {
    // in at 6 p.m., out at 2 a.m. the next day
    expect(workedHours(shift('e9', days[0], 18 * 60, 2 * 60), settings)).toBe(7.5)
  })
})

describe('pay periods', () => {
  it('are 14 days, Monday to Sunday, and contain the date asked for', () => {
    const now = new Date(2026, 5, 17)
    const [cur, prev] = getPayPeriods(2, now)
    expect(cur.start.getDay()).toBe(1)
    expect(dateKey(cur.end)).toBe(dateKey(addDays(cur.start, 13)))
    expect(cur.start <= now && now <= addDays(cur.end, 1)).toBe(true)
    expect(dateKey(addDays(prev.end, 1))).toBe(dateKey(cur.start))
    expect(daysInPeriod(cur)).toHaveLength(14)
  })
})

describe('computePayLine', () => {
  it('pays overtime per week, not per period', () => {
    // week 1: 6 × 8.5 h paid = 51 h (7 h overtime); week 2: 2 × 8.5 h = 17 h
    const recs = [
      ...days.slice(0, 6).map((d) => shift('e9', d, 480, 480 + 540)),
      ...days.slice(7, 9).map((d) => shift('e9', d, 480, 480 + 540)),
    ]
    const p = computePayLine(hourly, recs, period, settings, 0)
    expect(p.regHours).toBe(61)
    expect(p.otHours).toBe(7)
    expect(p.regPay).toBe(1220)
    expect(p.otPay).toBe(210)
    expect(p.vacationPay).toBe(57.2)
    expect(p.gross).toBe(1487.2)
  })

  it('shows deductions and net pay that add up on the stub', () => {
    const recs = days.slice(0, 5).map((d) => shift('e9', d, 480, 480 + 517))
    const p = computePayLine(hourly, recs, period, settings, 83.37)
    expect(p.deductions).toBe(Math.round((p.cpp + p.ei + p.tax) * 100) / 100)
    expect(p.gross).toBe(Math.round((p.regPay + p.otPay + p.vacationPay) * 100) / 100)
    expect(p.net).toBe(Math.round((p.gross - p.deductions + p.tips) * 100) / 100)
  })

  it('pays salaried staff 1/26 of salary less unpaid absences, with no overtime', () => {
    const full = computePayLine(salaried, [], period, settings, 0)
    expect(full.gross).toBe(2000)
    const recs = [shift('e8', days[0], null, null, 'absent'), shift('e8', days[1], null, null, 'leave'), ...days.slice(2, 8).map((d) => shift('e8', d, 420, 420 + 700))]
    const p = computePayLine(salaried, recs, period, settings, 0)
    expect(p.absences).toBe(1)
    expect(p.leaveDays).toBe(1)
    expect(p.gross).toBe(1800)
    expect(p.otHours).toBe(0)
    expect(p.otPay).toBe(0)
  })

  it('pays hourly paid leave at scheduled hours and never goes negative', () => {
    const p = computePayLine(hourly, [shift('e9', days[0], null, null, 'leave')], period, settings, 0)
    expect(p.regPay).toBe(150)
    const odd = { ...shift('e9', days[1], null, null, 'leave'), schedStart: 600, schedEnd: 610 }
    expect(computePayLine(hourly, [odd], period, settings, 0).regPay).toBeGreaterThanOrEqual(0)
  })

  it('ignores other employees and other periods', () => {
    const recs = [shift('other', days[0], 480, 960), shift('e9', dateKey(addDays(period.start, -1)), 480, 960)]
    expect(computePayLine(hourly, recs, period, settings, 0).gross).toBe(0)
  })

  it('never produces NaN for a zero or empty pay rate', () => {
    const p = computePayLine({ ...hourly, rate: 0 }, [shift('e9', days[0], 480, 960)], period, settings, 0)
    expect(Object.values(p).filter((v) => typeof v === 'number').every(Number.isFinite)).toBe(true)
    expect(p.net).toBe(0)
  })
})

describe('pay schedule', () => {
  const on = new Date(2026, 1, 18) // Wednesday 18 Feb 2026
  const span = (s: Partial<Settings>) => {
    const p = getPayPeriods(1, on, s)[0]
    return [dateKey(p.start), dateKey(p.end)]
  }
  it('cuts periods by the pay frequency, the same way the server does', () => {
    expect(span({})).toEqual(['2026-02-16', '2026-03-01'])
    expect(span({ payFrequency: 'Weekly' })).toEqual(['2026-02-16', '2026-02-22'])
    expect(span({ payFrequency: 'Weekly', payWeekStart: 0 })).toEqual(['2026-02-15', '2026-02-21'])
    expect(span({ payFrequency: 'Semi-monthly' })).toEqual(['2026-02-16', '2026-02-28'])
    expect(span({ payFrequency: 'Monthly' })).toEqual(['2026-02-01', '2026-02-28'])
  })
  it('lists consecutive periods with no gap or overlap', () => {
    for (const payFrequency of ['Weekly', 'Bi-weekly', 'Semi-monthly', 'Monthly']) {
      const ps = getPayPeriods(6, on, { payFrequency })
      for (let i = 1; i < ps.length; i++) expect(dateKey(addDays(ps[i].end, 1))).toBe(dateKey(ps[i - 1].start))
    }
  })
})

describe('salary and overtime rules', () => {
  const monthly = { ...settings, payFrequency: 'Monthly' } as Settings
  const feb = getPayPeriods(1, new Date(2026, 1, 20), monthly)[0] // February 2026: 28 days, 20 working days
  const febDays = daysInPeriod(feb)

  it('pays a salary entered per month or per week as the same yearly amount', () => {
    expect(computePayLine({ ...salaried, rate: 4000, salaryPer: 'month' }, [], feb, monthly, 0).regPay).toBe(4000)
    expect(computePayLine({ ...salaried, rate: 1000, salaryPer: 'week' }, [], period, settings, 0).regPay).toBe(2000)
    expect(computePayLine({ ...salaried, rate: 1000, salaryPer: 'week' }, [], getPayPeriods(1, new Date(2026, 1, 20), { payFrequency: 'Weekly' })[0], { ...settings, payFrequency: 'Weekly' } as Settings, 0).regPay).toBe(1000)
  })
  it('takes a working day, a calendar day or nothing off a salary for an absence', () => {
    const absent = [shift('e8', febDays[2], null, null, 'absent')]
    const pay = (s: Partial<Settings>) => computePayLine({ ...salaried, rate: 4000, salaryPer: 'month' }, absent, feb, { ...monthly, ...s } as Settings, 0).regPay
    expect(pay({})).toBe(3800) // 4000 / 20 working days
    expect(pay({ salaryDeduction: 'calendar' })).toBe(3857.14) // 4000 / 28 days
    expect(pay({ salaryDeduction: 'none' })).toBe(4000)
    expect(pay({ workDaysPerWeek: 6 })).toBe(3833.33) // 24 working days
  })
  it('treats leave as unpaid when the restaurant says so', () => {
    const leave = [shift('e8', febDays[2], null, null, 'leave')]
    expect(computePayLine({ ...salaried, rate: 4000, salaryPer: 'month' }, leave, feb, monthly, 0).regPay).toBe(4000)
    expect(computePayLine({ ...salaried, rate: 4000, salaryPer: 'month' }, leave, feb, { ...monthly, paidLeave: false } as Settings, 0).regPay).toBe(3800)
    expect(computePayLine(hourly, [shift('e9', febDays[2], null, null, 'leave')], feb, { ...monthly, paidLeave: false } as Settings, 0).gross).toBe(0)
  })
  it('pays someone hired part-way through a period for the days employed', () => {
    const late = { ...salaried, rate: 4000, salaryPer: 'month' as const, hireDate: '2026-02-16' } // 10 of 20 working days
    expect(computePayLine(late, [], feb, monthly, 0).regPay).toBe(2000)
    expect(computePayLine(late, [], feb, { ...monthly, salaryProrate: false } as Settings, 0).regPay).toBe(4000)
    expect(computePayLine({ ...late, hireDate: '2026-03-02' }, [], feb, monthly, 0).regPay).toBe(0)
  })
  it('applies daily overtime, weekly overtime, the greater of the two, or none', () => {
    // one 12-hour day (11.5 paid) in an otherwise empty week
    const recs = [shift('e9', days[0], 480, 480 + 720)]
    const ot = (s: Partial<Settings>) => computePayLine(hourly, recs, period, { ...settings, ...s } as Settings, 0).otHours
    expect(ot({})).toBe(0)
    expect(ot({ otRule: 'daily', otDailyThreshold: 8 })).toBe(3.5)
    expect(ot({ otRule: 'both', otDailyThreshold: 8 })).toBe(3.5)
    expect(ot({ otRule: 'none' })).toBe(0)
    const p = computePayLine(hourly, recs, period, { ...settings, otRule: 'daily', otDailyThreshold: 8 } as Settings, 0)
    expect([p.regHours, p.regPay, p.otPay]).toEqual([8, 160, 105])
  })
})
