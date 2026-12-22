import { useState } from 'react'
import type { ReactNode } from 'react'
import { CardTerminal, CashDrawer, DeliveryApps } from '../components/Connections'
import { QrCode } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { Button, Card, Field, Input, Page, PageHeader, Segmented, Select, Switch } from '../components/ui'
import { TAX_YEAR } from '../data/payrollTax'
import { ratesFor, type TaxOverrides } from '../lib/deductions'
import { fmtDate, money, money0, toNumber } from '../lib/format'
import { PAY_FREQUENCIES, SALARY_PER, WEEKDAYS, getPayPeriods, payRules, periodLabel } from '../lib/payroll'
import { useT } from '../lib/i18n'
import { useNetworkLabel } from '../lib/platform'
import { PROVINCES, calcTotals, getProvince, taxCode, taxLabel } from '../lib/tax'
import { useStore } from '../store'
import type { OrderLine, Settings as SettingsData, TaxClass } from '../types'

const SAMPLE: OrderLine[] = [
  { id: 'a', itemId: 'x', name: 'Food', emoji: '', unitPrice: 80, qty: 1, modifiers: [], note: '', taxClass: 'food', station: 'Grill', sent: true },
  { id: 'b', itemId: 'y', name: 'Wine', emoji: '', unitPrice: 20, qty: 1, modifiers: [], note: '', taxClass: 'alcohol', station: 'Bar', sent: true },
]

export default function Settings() {
  const t = useT()
  const s = useStore((x) => x.settings)
  const set = useStore((x) => x.updateSettings)
  const theme = useStore((x) => x.theme)
  const toggleTheme = useStore((x) => x.toggleTheme)
  const lang = useStore((x) => x.lang)
  const setLang = useStore((x) => x.setLang)
  const network = useNetworkLabel(s.networkName)
  const rules = payRules(s)
  const [current, previous] = getPayPeriods(2, undefined, s)
  const weekBased = rules.frequency === 'Weekly' || rules.frequency === 'Bi-weekly'
  const lastWorkDay = WEEKDAYS[(rules.weekStart + rules.workDays - 1) % 7]
  // a worked example in the restaurant's own terms: what a salary pays each period and what a missed day costs
  const basis = s.salaryBasis ?? 'year'
  const exampleSalary = { year: 52000, month: 4500, week: 1000 }[basis]
  const perPeriod = (exampleSalary * SALARY_PER[basis]) / rules.perYear
  const periodDays = Math.round((current.end.getTime() - current.start.getTime()) / 86400000) + 1
  const salaryDays = rules.salaryDeduction === 'calendar' ? periodDays : Math.max(1, Array.from({ length: periodDays }, (_, i) => (current.start.getDay() + i) % 7).filter((d) => (d - rules.weekStart + 7) % 7 < rules.workDays).length)

  return (
    <Page className="max-w-[1100px]">
      <PageHeader title={t('Settings')} sub="Changes are saved as you make them and reach every device within a couple of seconds." />
      <div className="space-y-3 sm:space-y-4">
        <Section title="Restaurant profile" sub="Printed on every receipt.">
          <Field label="Business name">
            <Input value={s.restaurantName} onChange={(e) => set({ restaurantName: e.target.value })} />
          </Field>
          <Field label="Phone">
            <Input value={s.phone} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <Input value={s.address} onChange={(e) => set({ address: e.target.value })} />
          </Field>
          <Field label="GST/HST registration number" hint="Required on receipts of $30 or more">
            <Input value={s.taxNumber} onChange={(e) => set({ taxNumber: e.target.value })} />
          </Field>
          <Field label="Receipt footer">
            <Input value={s.receiptFooter} onChange={(e) => set({ receiptFooter: e.target.value })} />
          </Field>
        </Section>

        <SalesTax />

        <Section title="Tipping" sub="Shown to guests on the payment screen, calculated on the pre-tax amount.">
          {s.tipPresets.map((p, i) => (
            <Field key={i} label={`Tip option ${i + 1} (%)`}>
              <NumField min={0} max={50} value={p} onCommit={(v) => set({ tipPresets: s.tipPresets.map((x, j) => (j === i ? v : x)) })} />
            </Field>
          ))}
          <Field label="Auto-gratuity for parties of">
            <NumField min={2} max={50} step={1} value={s.autoGratuityParty} onCommit={(v) => set({ autoGratuityParty: Math.round(v) })} />
          </Field>
          <Field label="Auto-gratuity (%)">
            <NumField min={0} max={30} value={s.autoGratuityPct} onCommit={(v) => set({ autoGratuityPct: v })} />
          </Field>
        </Section>

        <Section title="Pay schedule" sub="How often staff are paid. Timesheets and payroll are cut into these periods.">
          <Field label="Pay frequency" hint={PAY_FREQUENCIES.find((f) => f.id === rules.frequency)?.about}>
            <Select value={rules.frequency} onChange={(e) => set({ payFrequency: e.target.value })}>
              {PAY_FREQUENCIES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.id}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Work week starts on" hint={weekBased ? 'Pay periods and weekly overtime both start on this day' : 'Weekly overtime is counted from this day'}>
            <Select value={rules.weekStart} onChange={(e) => set({ payWeekStart: Number(e.target.value) })}>
              {WEEKDAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Working days per week" hint={`${WEEKDAYS[rules.weekStart]} to ${lastWorkDay} count as working days for salaries`}>
            <Select value={rules.workDays} onChange={(e) => set({ workDaysPerWeek: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'day' : 'days'}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Pay date" hint="Days after a period ends that staff are paid">
            <NumField min={0} max={31} step={1} value={rules.payDelay} onCommit={(v) => set({ payDelayDays: Math.round(v) })} />
          </Field>
          <Preview className="sm:col-span-2">
            <b className="text-ink">Current period:</b> {periodLabel(current)}, paid {fmtDate(current.payDate, { weekday: 'short', month: 'short', day: 'numeric' })}. <b className="text-ink">Last period:</b> {periodLabel(previous)}.
            Periods already approved keep the dates they were approved with if you change the schedule.
          </Preview>
        </Section>

        <Section title="Hourly staff & overtime" sub="How clocked time turns into pay.">
          <Field label="Overtime is paid" hint={rules.otRule === 'both' ? 'Whichever rule gives the employee more overtime' : undefined}>
            <Select value={rules.otRule} onChange={(e) => set({ otRule: e.target.value as SettingsData['otRule'] })}>
              <option value="weekly">After a number of hours in a week</option>
              <option value="daily">After a number of hours in a day</option>
              <option value="both">Daily or weekly, whichever is greater</option>
              <option value="none">Never — all hours at the regular rate</option>
            </Select>
          </Field>
          <Field label="Overtime multiplier">
            <NumField min={1} max={3} step={0.25} value={s.otMultiplier} onCommit={(v) => set({ otMultiplier: v })} />
          </Field>
          {(rules.otRule === 'weekly' || rules.otRule === 'both') && (
            <Field label="Weekly overtime threshold (hours)" hint="44 in Ontario · 40 in BC, QC and most others">
              <NumField min={1} max={168} value={s.otThreshold} onCommit={(v) => set({ otThreshold: v })} />
            </Field>
          )}
          {(rules.otRule === 'daily' || rules.otRule === 'both') && (
            <Field label="Daily overtime threshold (hours)" hint="8 in BC, Alberta and most provinces with a daily rule">
              <NumField min={1} max={24} step={0.5} value={rules.otDaily} onCommit={(v) => set({ otDailyThreshold: v })} />
            </Field>
          )}
          <Field label="Vacation pay (%)" hint="4% minimum; 6% after 5 years in most provinces">
            <NumField min={0} max={20} step={0.5} value={s.vacationPct} onCommit={(v) => set({ vacationPct: v })} />
          </Field>
          <Field label="Unpaid meal break (minutes)" hint="Deducted on shifts longer than 5 hours">
            <NumField min={0} max={120} step={5} value={s.unpaidBreakMin} onCommit={(v) => set({ unpaidBreakMin: Math.round(v) })} />
          </Field>
        </Section>

        <Section title="Salaried staff" sub="How a fixed salary is paid out and what a missed day costs.">
          <Field label="Salaries are entered" hint="The default when someone is made salaried — each person can still be set differently on the Staff page">
            <Select value={basis} onChange={(e) => set({ salaryBasis: e.target.value as SettingsData['salaryBasis'] })}>
              <option value="year">Per year</option>
              <option value="month">Per month</option>
              <option value="week">Per week</option>
            </Select>
          </Field>
          <Field label="An unpaid day takes off" hint="Applies to absences, and to leave when leave is unpaid">
            <Select value={rules.salaryDeduction} onChange={(e) => set({ salaryDeduction: e.target.value as SettingsData['salaryDeduction'] })}>
              <option value="working">One working day's pay</option>
              <option value="calendar">One calendar day's pay</option>
              <option value="none">Nothing — salary is never reduced</option>
            </Select>
          </Field>
          <Toggle label="Pay new hires from their hire date" sub="Someone who starts part-way through a period is paid for the days since they started, not the whole period." on={rules.prorate} onChange={(v) => set({ salaryProrate: v })} />
          <Preview className="sm:col-span-2">
            <b className="text-ink">Example:</b> a salary of {money(exampleSalary)} per {basis} pays <b className="text-ink">{money(perPeriod)}</b> each {rules.frequency.toLowerCase()} period (1/{rules.perYear} of {money(exampleSalary * SALARY_PER[basis])} a year).{' '}
            {rules.salaryDeduction === 'none' ? 'An absence does not reduce it.' : (
              <>
                This period has {salaryDays} {rules.salaryDeduction === 'working' ? 'working' : 'calendar'} days, so each unpaid day takes off <b className="text-ink">{money(perPeriod / salaryDays)}</b>.
              </>
            )}
          </Preview>
        </Section>

        <Section title="Attendance & leave" sub="Rules applied when a manager marks attendance.">
          <Field label="Late grace period (minutes)" hint="Clock-ins after this are flagged late">
            <NumField min={0} max={120} step={1} value={s.lateGraceMin} onCommit={(v) => set({ lateGraceMin: Math.round(v) })} />
          </Field>
          <Toggle label="Leave days are paid" sub="Hourly staff are paid their scheduled hours on a leave day; salaried staff keep their full pay. Turn off to treat leave as unpaid." on={rules.paidLeave} onChange={(v) => set({ paidLeave: v })} />
        </Section>

        <PayrollDeductions />

        <Section title="Targets & cash" sub="Used on the dashboard, labour reports and the end-of-day cash count.">
          <Field label="Labour cost target (% of net sales)">
            <NumField min={1} max={100} value={s.labourTargetPct} onCommit={(v) => set({ labourTargetPct: v })} />
          </Field>
          <Field label="Opening cash float (CAD)">
            <NumField min={0} max={100000} step={10} value={s.cashFloat} onCommit={(v) => set({ cashFloat: v })} />
          </Field>
        </Section>

        <Section title="QR codes & online ordering" sub="Table QR codes, today's code, the menu link and takeout hours now have their own screen.">
          <Link to="/qr" className="inline-flex h-10 items-center gap-2 justify-self-start rounded-lg bg-surface-2 px-3.5 text-sm font-semibold text-ink hover:bg-surface-3">
            <QrCode size={17} /> Open QR Codes
          </Link>
        </Section>
        <DeliveryApps />
        <CardTerminal />
        <CashDrawer />

        <Section title="Appearance & language">
          <Field label="Theme">
            <Segmented value={theme} onChange={(v) => v !== theme && toggleTheme()} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          </Field>
          <Field label="Language" hint="French covers navigation, order entry and guest receipts">
            <Segmented value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'fr', label: 'Français' }]} />
          </Field>
        </Section>

        <Section title="Network" sub="Shown in the menu and on the sign-in screen of this device. Browsers do not let a web page read the Wi-Fi name, so type it once here.">
          <Field label="Wi-Fi network name" hint="Exactly as it appears in this device's Wi-Fi list">
            <Input value={s.networkName ?? ''} maxLength={32} placeholder="e.g. Northline-Staff" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => set({ networkName: e.target.value })} />
          </Field>
          <div className="text-[13px]">
            <p className="mb-1.5 font-medium text-ink-2">This device shows</p>
            <p className="font-medium">{network}</p>
          </div>
        </Section>
      </div>
    </Page>
  )
}

/**
 * A number setting is only saved once it is a valid value: clearing the box to retype it must
 * never store 0 (an overtime multiplier of 0 would stop paying overtime). Out-of-range entries
 * are brought back into range when the field is left.
 */
function NumField({ value, min, max, step, onCommit }: { value: number; min: number; max: number; step?: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null)
  const commit = () => {
    if (text != null && text.trim() !== '') {
      const v = toNumber(text, value, min, max)
      if (v !== value) onCommit(v)
    }
    setText(null)
  }
  return (
    <Input
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      value={text ?? value}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )
}

const TAX_FIELDS: { key: keyof TaxOverrides; label: string; pct?: boolean; hint: string }[] = [
  { key: 'cppRate', label: 'CPP rate (%)', pct: true, hint: 'Employee contribution rate' },
  { key: 'cppExemption', label: 'CPP basic exemption ($)', hint: 'Per year' },
  { key: 'ympe', label: 'CPP earnings ceiling ($)', hint: "Year's maximum pensionable earnings" },
  { key: 'cpp2Rate', label: 'CPP2 rate (%)', pct: true, hint: 'On earnings between the two ceilings' },
  { key: 'yampe', label: 'CPP2 earnings ceiling ($)', hint: "Year's additional maximum pensionable earnings" },
  { key: 'eiRate', label: 'EI rate (%)', pct: true, hint: 'Employee premium rate' },
  { key: 'mie', label: 'EI earnings ceiling ($)', hint: 'Maximum insurable earnings' },
  { key: 'fedBpa', label: 'Federal basic personal amount ($)', hint: 'Used when a person has no claim amount entered' },
  { key: 'provBpa', label: 'Provincial basic personal amount ($)', hint: 'Used when a person has no claim amount entered' },
]

/** The figures source deductions are worked out with: the built-in table for the year, and the restaurant's own changes. */
type OwnTax = { name: string; rate: number; appliesTo: 'all' | TaxClass }

/** What a list of the restaurant's own taxes still needs before it can be saved; '' when it is fine. */
function ownTaxProblem(rows: OwnTax[]): string {
  if (!rows.length) return 'Add at least one tax, or choose "No sales tax".'
  const names = rows.map((r) => r.name.trim().toLowerCase())
  if (names.some((n) => !n)) return 'Give every tax a name.'
  if (rows.some((r) => /[|;:]/.test(r.name))) return 'A tax name cannot hold | ; or :'
  if (new Set(names).size !== names.length) return 'Two taxes have the same name.'
  if (rows.some((r) => !Number.isFinite(r.rate) || r.rate < 0 || r.rate > 100)) return 'A rate must be between 0 and 100.'
  return ''
}

/**
 * Sales tax is the owner's choice: the province's taxes, the restaurant's own list, or none at all.
 * The own-tax rows are edited here and saved only while they are complete, so a half-typed row
 * never reaches a cheque.
 */
function SalesTax() {
  const s = useStore((x) => x.settings)
  const { updateSettings } = useStore.getState()
  const mode = s.salesTax?.mode ?? 'province'
  const saved = s.salesTax?.taxes ?? []
  const [rows, setRows] = useState<OwnTax[]>(saved)
  const prov = getProvince(s.province)
  const problem = mode === 'custom' ? ownTaxProblem(rows) : ''
  const code = taxCode(s)
  const sample = calcTotals(SAMPLE, null, code)

  const save = (next: OwnTax[]) => {
    setRows(next)
    if (!ownTaxProblem(next)) updateSettings({ salesTax: { mode: 'custom', taxes: next.map((r) => ({ ...r, name: r.name.trim() })) } })
  }
  const pick = (m: 'province' | 'custom' | 'none') => {
    if (m === mode) return
    if (m !== 'custom') return updateSettings({ salesTax: { mode: m, taxes: saved } })
    // start from what is charged today, so switching over changes nothing until a row is edited
    const start = rows.length && !ownTaxProblem(rows) ? rows : prov.taxes.map((x) => ({ name: x.name, rate: x.rate, appliesTo: x.appliesTo }))
    setRows(start)
    updateSettings({ salesTax: { mode: 'custom', taxes: start } })
  }

  return (
    <Section title="Sales tax" sub="Choose what is added to every cheque: the taxes of your province, your own taxes, or no tax at all.">
      <div className="sm:col-span-2">
        <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Tax on cheques</span>
        <Segmented
          value={mode}
          onChange={pick}
          options={[
            { value: 'province', label: 'By province' },
            { value: 'custom', label: 'My own taxes' },
            { value: 'none', label: 'No sales tax' },
          ]}
        />
      </div>

      <Field label="Province or territory" hint={mode === 'province' ? undefined : 'Still used for payroll deductions and the legal drinking age'}>
        <Select value={s.province} onChange={(e) => updateSettings({ province: e.target.value })}>
          {PROVINCES.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>

      {mode === 'custom' && (
        <div className="space-y-2.5 sm:col-span-2">
          {rows.length > 0 && (
            <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_auto] gap-2 text-[13px] font-medium text-ink-2">
              <span>Tax name</span>
              <span>Rate (%)</span>
              <span>Charged on</span>
              <span className="invisible px-3.5">Remove</span>
            </div>
          )}
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_auto] items-center gap-2">
                <Input value={r.name} maxLength={24} placeholder="e.g. GST" aria-label={`Tax ${i + 1} name`} onChange={(e) => save(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <Input type="number" min={0} max={100} step={0.1} value={Number.isFinite(r.rate) ? r.rate : ''} aria-label={`Tax ${i + 1} rate`} onChange={(e) => save(rows.map((x, j) => (j === i ? { ...x, rate: e.target.value === '' ? NaN : Number(e.target.value) } : x)))} />
                <Select value={r.appliesTo} aria-label={`Tax ${i + 1} charged on`} onChange={(e) => save(rows.map((x, j) => (j === i ? { ...x, appliesTo: e.target.value as OwnTax['appliesTo'] } : x)))}>
                  <option value="all">Everything</option>
                  <option value="food">Food only</option>
                  <option value="alcohol">Alcohol only</option>
                </Select>
              <Button onClick={() => save(rows.filter((_, j) => j !== i))} aria-label={`Remove tax ${i + 1}`}>
                Remove
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            {rows.length < 5 && <Button onClick={() => setRows([...rows, { name: '', rate: 0, appliesTo: 'all' }])}>Add a tax</Button>}
            {problem && <p className="text-[13px] font-medium text-warn">{problem} Not saved yet.</p>}
          </div>
        </div>
      )}

      <div className={`text-[13px] ${mode === 'custom' ? 'sm:col-span-2' : ''}`}>
        <p className="mb-1.5 font-medium text-ink-2">{mode === 'province' ? `Applied in ${prov.name}` : mode === 'custom' ? 'Applied to every cheque' : 'Nothing is added to cheques'}</p>
        <p className="tnum font-medium">{taxLabel(code)}</p>
        <p className="tnum mt-1.5 text-ink-2">
          Example: $80 food + $20 wine → {sample.taxes.length ? `${sample.taxes.map((x) => `${x.name} ${money(x.amount)}`).join(' + ')} = ` : 'no tax, guest pays '}
          <b className="text-ink">{money(sample.total)}</b>
        </p>
      </div>
      <p className="text-xs text-ink-3 sm:col-span-2">
        A change applies to new cheques; a cheque that already has a payment keeps the tax it was charged. Cash totals are rounded to the nearest 5¢. Whether you must charge tax is a question for your accountant — a registered business normally has to.
      </p>
    </Section>
  )
}

function PayrollDeductions() {
  const s = useStore((x) => x.settings)
  const { updateSettings } = useStore.getState()
  const own = s.payrollTax ?? {}
  const builtIn = ratesFor(s.province)
  const now = ratesFor(s.province, own)
  const value = (k: keyof TaxOverrides, r: ReturnType<typeof ratesFor>) => r[k]
  const changed = Object.keys(own).length
  const set = (k: keyof TaxOverrides, v: number | null) => {
    const next = { ...own }
    if (v == null) delete next[k]
    else next[k] = v
    updateSettings({ payrollTax: next })
  }
  const rate = (n: number) => `${(Math.round(n * 1000000) / 10000).toString()}%`
  const on = { cpp: true, ei: true, tax: true, ...s.payrollOn }
  const flip = (k: 'cpp' | 'ei' | 'tax', v: boolean) => updateSettings({ payrollOn: { ...on, [k]: v } })
  const off = [!on.cpp && 'CPP', !on.ei && 'EI', !on.tax && 'income tax'].filter(Boolean) as string[]
  const shown = (k: keyof TaxOverrides) => (k === 'eiRate' || k === 'mie' ? on.ei : k === 'fedBpa' || k === 'provBpa' ? on.tax : on.cpp)
  return (
    <Section title="Payroll deductions" sub={`CPP, EI and income tax are worked out with CRA's payroll formulas. These are the ${TAX_YEAR} figures for ${s.province}; change one only when CRA publishes a new rate.`}>
      {!now.provincial && <p className="col-span-full rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] font-medium text-warn">Provincial income tax for {s.province} is not built in (Quebec deductions go to Revenu Québec under their own rules). Only federal tax, CPP and EI are worked out.</p>}
      <div className="col-span-full space-y-3.5 rounded-xl border border-line px-3.5 py-3">
        <p className="text-[13px] font-semibold">What payroll takes off each pay</p>
        <Toggle label="Canada Pension Plan (CPP)" sub="Includes the second contribution (CPP2) on higher earnings" on={on.cpp} onChange={(v) => flip('cpp', v)} />
        <Toggle label="Employment Insurance (EI)" sub="Premiums on insurable pay" on={on.ei} onChange={(v) => flip('ei', v)} />
        <Toggle label="Income tax" sub="Federal and provincial tax, and any extra tax asked for on a TD1" on={on.tax} onChange={(v) => flip('tax', v)} />
      </div>
      {off.length > 0 && (
        <p className="col-span-full rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] font-medium text-warn">
          Payroll is not taking off {off.join(', ').replace(/, ([^,]*)$/, ' or $1')}. Staff are paid that money in full, and nothing is set aside to send to CRA. Use this only if another payroll service handles the deductions or your accountant has confirmed they do not apply.
        </p>
      )}
      {TAX_FIELDS.filter((f) => (f.key !== 'provBpa' || now.provincial) && shown(f.key)).map((f) => {
        const base = value(f.key, builtIn)
        const cur = value(f.key, now)
        const isOwn = own[f.key] != null
        return (
          <Field key={f.key} label={f.label} hint={isOwn ? `Changed — built-in figure is ${f.pct ? rate(base) : money0(base)}` : f.hint}>
            <div className="flex gap-2">
              <NumField min={0} max={f.pct ? 20 : 500000} step={f.pct ? 0.01 : 100} value={f.pct ? Math.round(cur * 1000000) / 10000 : cur} onCommit={(v) => set(f.key, f.pct ? v / 100 : v)} />
              {isOwn && (
                <Button onClick={() => set(f.key, null)} aria-label={`Reset ${f.label}`}>
                  Reset
                </Button>
              )}
            </div>
          </Field>
        )
      })}
      <p className="col-span-full text-xs text-ink-3">
        Yearly maximums that follow from these: CPP {money(now.cppMax)}, CPP2 {money(now.cpp2Max)}, EI {money(now.eiMax)} per person. Tax brackets are built in for each province and are not edited here.
        {changed > 0 && ` ${changed} ${changed === 1 ? 'figure is' : 'figures are'} changed from the built-in table.`} Each person's own claim amounts are set on the Staff page.
      </p>
    </Section>
  )
}

function Toggle({ label, sub, on, onChange }: { label: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-xs text-ink-3">{sub}</p>
      </div>
      <Switch checked={on} onChange={onChange} label={label} />
    </div>
  )
}

/** What the rules above work out to, in plain figures. */
function Preview({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={`tnum rounded-lg bg-surface-2 px-3 py-2.5 text-[13px] leading-relaxed text-ink-2 ${className ?? ''}`}>{children}</p>
}

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <Card>
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {sub && <p className="mt-0.5 text-[13px] text-ink-2">{sub}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  )
}
