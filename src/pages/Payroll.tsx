import { Bank, CheckCircle, DownloadSimple, Printer, Warning } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Stat } from '../components/charts'
import { useNow } from '../lib/hooks'
import { Avatar, Badge, Button, Card, Modal, Page, PageHeader, Select, TableCard, td, th, tr } from '../components/ui'
import { sum } from '../lib/analytics'
import { dateKey, downloadCsv, fmtDate, money, money0, round2 } from '../lib/format'
import { useT } from '../lib/i18n'
import { PAY_FREQUENCIES, SALARY_SUFFIX, computePayLine, daysInPeriod, getPayPeriods, isLocked, needsApproval, payRules, periodLabel } from '../lib/payroll'
import type { PayLine } from '../lib/payroll'
import { TAX_YEAR } from '../data/payrollTax'
import type { YearToDate } from '../lib/deductions'
import { useStore } from '../store'

/** Tips one person earned between two dates (inclusive). */
const tipsIn = (byDay: Record<string, number> | undefined, from: string, to: string) =>
  round2(Object.entries(byDay ?? {}).reduce((s, [d, v]) => (d >= from && d <= to ? s + v : s), 0))

export default function Payroll() {
  const t = useT()
  const employees = useStore((s) => s.employees)
  const attendance = useStore((s) => s.attendance)
  const settings = useStore((s) => s.settings)
  const runs = useStore((s) => s.payrollRuns)
  // tips recorded on paid cheques, per server per day
  const tips = useStore((s) => s.tips)
  const { setPayrollRun, approveAttendance, toast } = useStore.getState()

  const rules = payRules(settings)
  // shorter periods: show more of them, so about two months are always within reach
  const periods = useMemo(
    () => getPayPeriods(settings.payFrequency === 'Weekly' ? 9 : settings.payFrequency === 'Monthly' ? 3 : 5, undefined, settings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.payFrequency, settings.payWeekStart, settings.payDelayDays],
  )
  const [picked, setKey] = useState<string | null>(null)
  // open on the last finished period — the one waiting to be run
  const key = periods.some((p) => p.key === picked) ? picked! : periods[1].key
  const [stub, setStub] = useState<PayLine | null>(null)
  const [confirm, setConfirm] = useState(false)

  const idx = Math.max(0, periods.findIndex((p) => p.key === key))
  const period = periods[idx]
  const run = runs[key]
  const days = daysInPeriod(period)
  const last = days[days.length - 1]
  // after a change of pay schedule, a period may reach into days already paid under the old one
  const overlaps = !run && days.some((d) => isLocked(runs, d))
  const status = (period.isCurrent ? 'open' : (run?.status ?? (overlaps ? 'overlap' : 'ready'))) as 'open' | 'ready' | 'approved' | 'paid' | 'overlap'
  const now = new Date(useNow(60000))
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const todayKey = dateKey(now)
  const elapsed = period.isCurrent ? Math.min(1, (days.indexOf(todayKey) + 1) / days.length) : 1

  // what each person was paid and had deducted in runs earlier in the same calendar year: CPP and EI stop at their yearly maximums
  const ytd = useMemo(() => {
    const year = last.slice(0, 4)
    const out: Record<string, YearToDate> = {}
    for (const [k, r] of Object.entries(runs)) {
      const end = r.end ?? k
      if (end.slice(0, 4) !== year || end >= days[0]) continue
      for (const l of r.lines) {
        const y = (out[l.employee.id] ??= { gross: 0, cpp: 0, cpp2: 0, ei: 0 })
        y.gross += l.gross
        y.cpp += l.cpp
        y.cpp2 += l.cpp2 ?? 0
        y.ei += l.ei
      }
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, key])

  const live = useMemo(() => {
    const inPeriod = attendance.filter((a) => a.date >= days[0] && a.date <= last)
    const workedIds = new Set(inPeriod.filter((a) => a.clockIn != null).map((a) => a.employeeId))
    return (
      employees
        // everyone active, plus anyone since put on leave who has time in this period
        .filter((e) => e.status === 'active' || inPeriod.some((a) => a.employeeId === e.id))
        .map((e) => computePayLine(e, attendance, period, settings, workedIds.has(e.id) || tips[e.id] ? tipsIn(tips[e.id], days[0], last) : 0, nowMin, ytd[e.id]))
    )
    // `days` and `period` follow from `key`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employees, attendance, key, settings, tips, nowMin, ytd])
  // once approved, a run shows the figures it was approved with — later edits cannot change them
  const lines = run?.lines.length ? run.lines : live
  const unapproved = run ? [] : attendance.filter((a) => a.date >= days[0] && a.date <= last && needsApproval(a, todayKey, nowMin))

  const gross = sum(lines, (l) => l.gross)
  const net = sum(lines, (l) => l.net)
  const employerCost = gross + sum(lines, (l) => l.cpp + (l.cpp2 ?? 0)) + sum(lines, (l) => l.ei) * 1.4
  const hours = sum(lines, (l) => l.regHours + l.otHours)
  const ot = sum(lines, (l) => l.otHours)

  const exportCsv = () =>
    downloadCsv(`payroll-${key}.csv`, [
      ['Employee', 'Role', 'Regular hours', 'OT hours', 'Regular pay', 'OT pay', 'Vacation pay', 'Gross', 'CPP', 'EI', 'Income tax', 'Tips', 'Net pay'],
      ...lines.map((l) => [l.employee.name, l.employee.role, l.regHours, l.otHours, l.regPay, l.otPay, l.vacationPay, l.gross, round2(l.cpp + (l.cpp2 ?? 0)), l.ei, l.tax, l.tips, l.net]),
    ])

  return (
    <Page>
      <PageHeader title={t('Payroll')} sub={`${settings.payFrequency} · pay date ${fmtDate(period.payDate, { weekday: 'short', month: 'short', day: 'numeric' })} · calculated from approved attendance`}>
        <Select value={key} onChange={(e) => setKey(e.target.value)} aria-label="Pay period" className="w-full sm:w-64">
          {periods.map((p) => (
            <option key={p.key} value={p.key}>
              {periodLabel(p)} {p.isCurrent ? '(in progress)' : ''}
            </option>
          ))}
        </Select>
        <Button onClick={exportCsv}>
          <DownloadSimple size={16} /> Export CSV
        </Button>
        {status === 'ready' && (
          <Button variant="primary" onClick={() => setConfirm(true)}>
            <CheckCircle size={16} weight="fill" /> Approve payroll
          </Button>
        )}
        {status === 'approved' && (
          <Button
            variant="primary"
            onClick={() => {
              setPayrollRun(key, 'paid', lines, last)
              toast(`Pay run marked as paid — ${money(net)}`)
            }}
          >
            <Bank size={16} /> Mark as paid
          </Button>
        )}
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-surface px-4 py-3 shadow-card sm:mb-4 sm:px-5">
        <Badge tone={status === 'paid' ? 'good' : status === 'approved' ? 'info' : status === 'ready' ? 'warn' : status === 'overlap' ? 'bad' : 'neutral'}>
          {status === 'paid' ? 'Paid' : status === 'approved' ? 'Approved — awaiting payment' : status === 'ready' ? 'Ready to run' : status === 'overlap' ? 'Already paid in part' : 'Period in progress'}
        </Badge>
        <p className="min-w-0 flex-1 basis-60 text-[13px] text-ink-2 sm:text-sm">
          {status === 'open'
            ? `Live preview — day ${Math.round(elapsed * days.length)} of ${days.length}. Figures update with every punch.`
            : status === 'overlap'
              ? 'Some of these days were approved under the previous pay schedule, so this period cannot be run. The next full period can.'
              : status === 'ready'
              ? 'Period closed. Review the figures below, then approve to lock the timesheets.'
              : status === 'approved'
                ? 'Figures and timesheets are locked as approved. Mark the run as paid once staff have been paid.'
                : 'This pay run is complete.'}
        </p>
        {unapproved.length > 0 && status !== 'paid' && (
          <span className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-warn lg:ml-auto">
            <Warning size={16} weight="fill" />
            {unapproved.length} shifts not yet approved
            <button
              className="h-8 rounded-md bg-warn-soft px-2.5 font-semibold hover:brightness-95"
              onClick={() => {
                approveAttendance(unapproved.map((a) => a.id))
                toast(`${unapproved.length} shifts approved`)
              }}
            >
              Approve all
            </button>
            <Link to="/attendance" className="font-semibold underline">
              Review
            </Link>
          </span>
        )}
      </div>

      <div className="mb-3 grid grid-cols-2 gap-3 sm:mb-4 sm:gap-4 xl:grid-cols-4">
        <Stat label="Gross payroll" value={money(gross)} hint={`${lines.length} employees`} />
        <Stat label="Net pay to employees" value={money(net)} hint={`Includes ${money0(sum(lines, (l) => l.tips))} in tips`} />
        <Stat label="Total employer cost" value={money(employerCost)} hint="Gross + employer CPP & EI" />
        <Stat label="Hours worked" value={hours.toFixed(1)} hint={`${ot.toFixed(1)} h overtime at ${settings.otMultiplier}×`} />
      </div>

      <TableCard>
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Employee</th>
                <th className={`${th} hidden xl:table-cell`}>Attendance</th>
                <th className={`${th} hidden text-right md:table-cell`}>Reg. hours</th>
                <th className={`${th} hidden text-right md:table-cell`}>OT hours</th>
                <th className={`${th} hidden text-right sm:table-cell`}>Gross</th>
                <th className={`${th} hidden text-right lg:table-cell`}>Deductions</th>
                <th className={`${th} hidden text-right lg:table-cell`}>Tips</th>
                <th className={`${th} text-right`}>Net pay</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.employee.id} className={`${tr} cursor-pointer`} title="Open pay stub" onClick={() => setStub(l)}>
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <Avatar name={l.employee.name} hue={l.employee.hue} size={34} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{l.employee.name}</p>
                        <p className="tnum truncate text-xs text-ink-2">
                          {l.employee.role} · {l.employee.payType === 'hourly' ? `${money(l.employee.rate)}/h` : `${money0(l.employee.rate)}${SALARY_SUFFIX[l.employee.salaryPer ?? 'year']}`}
                          <span className="md:hidden"> · {(l.regHours + l.otHours).toFixed(1)} h</span>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${td} hidden xl:table-cell`}>
                    <div className="flex gap-1">
                      <Badge>{l.shifts} shifts</Badge>
                      {l.lates > 0 && <Badge tone="warn">{l.lates} late</Badge>}
                      {l.absences > 0 && <Badge tone="bad">{l.absences} absent</Badge>}
                      {l.leaveDays > 0 && <Badge tone="info">{l.leaveDays} leave</Badge>}
                    </div>
                  </td>
                  <td className={`${td} tnum hidden text-right md:table-cell`}>{l.employee.payType === 'hourly' ? l.regHours.toFixed(2) : '—'}</td>
                  <td className={`${td} tnum hidden text-right md:table-cell`}>{l.otHours > 0 ? <span className="font-semibold text-warn">{l.otHours.toFixed(2)}</span> : '—'}</td>
                  <td className={`${td} tnum hidden text-right sm:table-cell`}>{money(l.gross)}</td>
                  <td className={`${td} tnum hidden text-right text-ink-2 lg:table-cell`}>-{money(l.deductions)}</td>
                  <td className={`${td} tnum hidden text-right text-ink-2 lg:table-cell`}>{l.tips ? money(l.tips) : '—'}</td>
                  <td className={`${td} tnum text-right font-semibold`}>{money(l.net)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-surface-2/60 font-semibold">
                <td className={td}>Totals</td>
                <td className={`${td} hidden xl:table-cell`} />
                <td className={`${td} tnum hidden text-right md:table-cell`}>{sum(lines, (l) => l.regHours).toFixed(2)}</td>
                <td className={`${td} tnum hidden text-right md:table-cell`}>{ot.toFixed(2)}</td>
                <td className={`${td} tnum hidden text-right sm:table-cell`}>{money(gross)}</td>
                <td className={`${td} tnum hidden text-right lg:table-cell`}>-{money(sum(lines, (l) => l.deductions))}</td>
                <td className={`${td} tnum hidden text-right lg:table-cell`}>{money(sum(lines, (l) => l.tips))}</td>
                <td className={`${td} tnum text-right`}>{money(net)}</td>
              </tr>
            </tfoot>
          </table>
      </TableCard>

      <Card className="mt-3 sm:mt-4">
        <div>
          <div className="max-w-[90ch] text-[13px] leading-relaxed text-ink-2">
            <p className="font-semibold text-ink">How pay is calculated</p>
            <p className="mt-1">Select an employee to open their pay stub.</p>
            <p className="mt-1">
              {PAY_FREQUENCIES.find((f) => f.id === rules.frequency)?.about}. Hourly staff are paid for approved clocked time, less a {settings.unpaidBreakMin}-minute unpaid meal break on shifts over 5 hours.{' '}
              {rules.otRule === 'none'
                ? 'Overtime is not paid at a premium.'
                : `Overtime is paid at ${settings.otMultiplier}× ${rules.otRule === 'weekly' ? `after ${settings.otThreshold} hours in a week` : rules.otRule === 'daily' ? `after ${rules.otDaily} hours in a day` : `after ${rules.otDaily} hours in a day or ${settings.otThreshold} in a week, whichever gives more`}.`}{' '}
              Vacation pay accrues at {settings.vacationPct}% of earnings. Salaried staff receive 1/{rules.perYear} of their yearly salary each period
              {rules.salaryDeduction === 'none' ? ', with nothing taken off for absences' : `, less one ${rules.salaryDeduction === 'working' ? 'working' : 'calendar'} day's pay for each unpaid day`}
              {rules.prorate ? ', and only for the days since they were hired' : ''}. Leave days are {rules.paidLeave ? 'paid' : 'unpaid'}. Late arrivals are tracked for performance but pay is never docked beyond time not worked.{' '}
              {(() => {
                const on = { cpp: true, ei: true, tax: true, ...settings.payrollOn }
                const taken = [on.cpp && 'CPP', on.ei && 'EI', on.tax && 'income tax'].filter(Boolean) as string[]
                const skipped = [!on.cpp && 'CPP', !on.ei && 'EI', !on.tax && 'income tax'].filter(Boolean) as string[]
                const list = (a: string[]) => a.join(', ').replace(/, ([^,]*)$/, ' and $1')
                if (!taken.length) return 'No source deductions are taken off: CPP, EI and income tax are all switched off in Settings, so net pay equals gross pay plus tips.'
                return `${list(taken)} ${taken.length === 1 ? 'follows' : 'follow'} CRA's payroll formulas with the ${TAX_YEAR} rates for ${settings.province}, each person's TD1 set-up and the yearly maximums.${skipped.length ? ` ${list(skipped)} ${skipped.length === 1 ? 'is' : 'are'} switched off in Settings and not taken off.` : ''} Check a pay or two against CRA's online payroll calculator before the first remittance.`
              })()}{' '}
              Change these rules under <Link to="/settings" className="font-semibold text-brand underline">Settings → Payroll</Link>.
            </p>
          </div>
        </div>
      </Card>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Approve payroll run?"
        sub={periodLabel(period)}
        width={460}
        footer={
          <>
            <Button onClick={() => setConfirm(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={unapproved.length > 0}
              onClick={() => {
                setPayrollRun(key, 'approved', lines, last)
                toast('Payroll approved — timesheets locked')
                setConfirm(false)
              }}
            >
              Approve {money(net)}
            </Button>
          </>
        }
      >
        <dl className="tnum space-y-2 text-sm">
          {[
            ['Employees', String(lines.length)],
            ['Gross payroll', money(gross)],
            ['Source deductions (CPP, EI, tax)', `-${money(sum(lines, (l) => l.deductions))}`],
            ['Tips paid out', money(sum(lines, (l) => l.tips))],
          ].map(([l, v]) => (
            <div key={l} className="flex justify-between text-ink-2">
              <dt>{l}</dt>
              <dd className="text-ink">{v}</dd>
            </div>
          ))}
          <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
            <dt>Net deposits</dt>
            <dd>{money(net)}</dd>
          </div>
        </dl>
        {unapproved.length > 0 && (
          <p className="mt-4 flex items-start gap-2 text-[13px] font-medium text-warn">
            <Warning size={16} weight="fill" /> Approve the {unapproved.length} outstanding shifts before running payroll.
          </p>
        )}
      </Modal>

      {stub && (
        <Modal
          open
          onClose={() => setStub(null)}
          width={520}
          title="Pay stub"
          sub={`${periodLabel(period)} · pay date ${fmtDate(period.payDate, { month: 'short', day: 'numeric', year: 'numeric' })}`}
          footer={
            <Button onClick={() => window.print()}>
              <Printer size={16} /> Print
            </Button>
          }
        >
          <div className="print-area">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={stub.employee.name} hue={stub.employee.hue} size={40} />
                <div>
                  <p className="text-base font-semibold">{stub.employee.name}</p>
                  <p className="text-[13px] text-ink-2">
                    {stub.employee.role} · {settings.restaurantName}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-ink-2">Net pay</p>
                <p className="tnum text-2xl font-semibold">{money(stub.net)}</p>
              </div>
            </div>
            <StubSection
              title="Earnings"
              rows={
                stub.employee.payType === 'hourly'
                  ? [
                      [`Regular · ${stub.regHours.toFixed(2)} h × ${money(stub.employee.rate)}`, stub.regPay],
                      [`Overtime · ${stub.otHours.toFixed(2)} h × ${money(stub.employee.rate * settings.otMultiplier)}`, stub.otPay],
                      [`Vacation pay · ${settings.vacationPct}%`, stub.vacationPay],
                    ]
                  : stub.periodSalary == null
                    ? [[`Salary · ${money0(stub.employee.rate)}${SALARY_SUFFIX[stub.employee.salaryPer ?? 'year']}${stub.absences ? ` less ${stub.absences} unpaid day(s)` : ''}`, stub.regPay]]
                    : [
                        [`Salary for the period · ${money0(stub.employee.rate)}${SALARY_SUFFIX[stub.employee.salaryPer ?? 'year']}`, stub.periodSalary],
                        [`Hired part-way · paid for ${Math.round((stub.employedShare ?? 1) * 100)}% of the period`, round2(stub.periodSalary * ((stub.employedShare ?? 1) - 1))],
                        [`Unpaid days · ${stub.unpaidDays ?? 0} × ${money(stub.dayRate ?? 0)}`, round2(stub.regPay - stub.periodSalary * (stub.employedShare ?? 1))],
                      ]
              }
              total={['Gross pay', stub.gross]}
            />
            <StubSection
              title="Deductions"
              rows={[
                ['Canada Pension Plan (CPP)', -stub.cpp],
                ...(stub.cpp2 ? [['Second CPP contribution (CPP2)', -stub.cpp2] as [string, number]] : []),
                ['Employment Insurance (EI)', -stub.ei],
                ...(stub.fedTax != null && stub.provTax != null
                  ? [
                      ['Federal income tax', -stub.fedTax] as [string, number],
                      ['Provincial income tax', -stub.provTax] as [string, number],
                      ...(round2(stub.tax - stub.fedTax - stub.provTax) > 0 ? [['Additional tax requested', -round2(stub.tax - stub.fedTax - stub.provTax)] as [string, number]] : []),
                    ]
                  : [['Income tax (federal + provincial)', -stub.tax] as [string, number]]),
              ]}
              total={['Total deductions', -stub.deductions]}
            />
            <StubSection title="Other" rows={[['Tips & gratuities paid out', stub.tips]]} />
            <p className="mt-4 text-xs text-ink-3">
              {stub.shifts} shifts · {stub.lates} late · {stub.absences} absent · {stub.leaveDays} paid leave day(s)
            </p>
          </div>
        </Modal>
      )}
    </Page>
  )
}

function StubSection({ title, rows, total }: { title: string; rows: [string, number][]; total?: [string, number] }) {
  return (
    <div className="mt-5">
      <p className="mb-1 text-xs font-semibold text-ink-2">{title}</p>
      <div className="tnum divide-y divide-line border-y border-line text-sm">
        {rows
          .filter(([, v]) => v !== 0)
          .map(([l, v]) => (
            <div key={l} className="flex justify-between gap-4 py-2">
              <span className="text-ink-2">{l}</span>
              <span>{money(v)}</span>
            </div>
          ))}
        {total && (
          <div className="flex justify-between gap-4 py-2 font-semibold">
            <span>{total[0]}</span>
            <span>{money(total[1])}</span>
          </div>
        )}
      </div>
    </div>
  )
}
