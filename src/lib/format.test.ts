import { describe, expect, it } from 'vitest'
import { addDays, dateKey, fmtMin, initials, money, parseKey, round2, roundCash, toCsv } from './format'

describe('money', () => {
  it('rounds to the cent without binary drift', () => {
    expect(round2(1.005)).toBe(1.01)
    expect(round2(0.1 + 0.2)).toBe(0.3)
    expect(round2(-1.005)).toBe(-1)
  })
  it('rounds cash to the nearest 5 cents (penny retired in 2013)', () => {
    expect(roundCash(10.01)).toBe(10)
    expect(roundCash(10.02)).toBe(10)
    expect(roundCash(10.03)).toBe(10.05)
    expect(roundCash(10.07)).toBe(10.05)
    expect(roundCash(10.08)).toBe(10.1)
    expect(roundCash(85.15)).toBe(85.15)
  })
  it('formats Canadian dollars', () => {
    expect(money(1234.5)).toBe('$1,234.50')
  })
})

describe('dates', () => {
  it('round-trips a date key in local time', () => {
    expect(dateKey(parseKey('2026-03-08'))).toBe('2026-03-08')
  })
  it('adds days across a month end and a clock change', () => {
    expect(dateKey(addDays(parseKey('2026-01-31'), 1))).toBe('2026-02-01')
    expect(dateKey(addDays(parseKey('2026-03-07'), 2))).toBe('2026-03-09')
  })
  it('formats minutes from midnight', () => {
    expect(fmtMin(null)).toBe('—')
    expect(fmtMin(16 * 60 + 30)).toMatch(/^4:30/)
  })
})

describe('text', () => {
  it('builds initials from any name', () => {
    expect(initials('Sophie Tremblay')).toBe('ST')
    expect(initials('  madonna ')).toBe('M')
    expect(initials('')).toBe('?')
  })
  it('escapes CSV cells and neutralises spreadsheet formulas', () => {
    expect(toCsv([['a', 'b,c', 'say "hi"'], [1, 2.5, '=SUM(A1)']])).toBe('a,"b,c","say ""hi"""\n1,2.5,\'=SUM(A1)')
  })
})
