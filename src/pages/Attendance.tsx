import { CheckCircle, DownloadSimple } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { Stat } from '../components/charts'
import { useNow } from '../lib/hooks'
import { Avatar, Badge, Button, Card, CardTitle, Field, Input, Modal, Page, PageHeader, Segmented, Select, td, th, tr } from '../components/ui'
import { MAX_SHIFT_MIN, can } from '../config'
import { dateKey, downloadCsv, fmtDate, fmtMin, fmtTime, parseKey } from '../lib/format'
import { useT } from '../lib/i18n'
import { daysInPeriod, getPayPeriods, hoursAt, isLocked, isStaleOpen, needsApproval, periodLabel } from '../lib/payroll'
import { useCurrentUser, useStore } from '../store'
import type { AttendanceRecord, AttendanceStatus } from '../types'

const STATUS: Record<AttendanceStatus, { label: string; tone: 'good' | 'warn' | 'bad' | 'info' | 'neutral'; cell: string }> = {
  present: { label: 'On time', tone: 'good', cell: 'bg-good-soft text-good' },
  late: { label: 'Late', tone: 'warn', cell: 'bg-warn-soft text-warn' },
  absent: { label: 'Absent', tone: 'bad', cell: 'bg-bad-soft text-bad' },
  leave: { label: 'Paid leave', tone: 'info', cell: 'bg-info-soft text-info' },
  scheduled: { label: 'Scheduled', tone: 'neutral', cell: 'bg-surface-2 text-ink-3' },
}
const toHHMM = (m: number | null) => (m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
const fromHHMM = (s: string) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) : null)

export default function Attendance() {
  const t = useT()
  const now = useNow()
  const user = useCurrentUser()!
  const manager = can(user.role, 'editAttendance')
  const marker = can(user.role, 'markAttendance')
  const allEmployees = useStore((s) => s.employees)
  const attendance = useStore((s) => s.attendance)
  const settings = useStore((s) => s.settings)
  const runs = useStore((s) => s.payrollRuns)
  const { approveAttendance, updateAttendance, toast } = useStore.getState()

  const periods = useMemo(
    () => getPayPeriods(settings.payFrequency === 'Weekly' ? 9 : settings.payFrequency === 'Monthly' ? 3 : 5, undefined, settings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.payFrequency, settings.payWeekStart],
  )
  const [view, setView] = useState<'today' | 'timesheet'>('today')
  // a period that has only just begun is mostly empty — open on the last full one instead
  const [periodKey, setPeriodKey] = useState(() => (new Date().getTime() - periods[0].start.getTime() < 4 * 86400000 ? periods[1].key : periods[0].key))
  const [edit, setEdit] = useState<AttendanceRecord | null>(null)

  const d = new Date(now)
  const nowMin = d.getHours() * 60 + d.getMinutes()
  const todayKey = dateKey(d)
  const hoursOf = (r: AttendanceRecord) => hoursAt(r, settings, todayKey, nowMin)

  const period = periods.find((p) => p.key === periodKey) ?? periods[0]
  const days = daysInPeriod(period)
  const visible = manager ? attendance : attendance.filter((a) => a.employeeId === user.id)
  const inPeriod = visible.filter((a) => a.date >= days[0] && a.date <= days[13])
  // someone on leave today still appears for the shifts they worked earlier in the period
  const employees = (manager ? allEmployees : allEmployees.filter((e) => e.id === user.id)).filter((e) => e.status === 'active' || inPeriod.some((a) => a.employeeId === e.id))
  // today's shifts, plus last night's that are still on the clock after midnight
  const today = visible.filter((a) => a.date === todayKey || (a.date < todayKey && a.clockIn != null && a.clockOut == null && !isStaleOpen(a, todayKey, nowMin)))
  const pending = inPeriod.filter((a) => needsApproval(a, todayKey, nowMin))
  const forgotten = visible.filter((a) => isStaleOpen(a, todayKey, nowMin))
  const locked = (a: AttendanceRecord) => isLocked(runs, a.date)
  const nameOf = (id: string) => allEmployees.find((x) => x.id === id)

  const exportCsv = () =>
    downloadCsv(`timesheet-${period.key}.csv`, [
      ['Employee', 'Role', 'Date', 'Scheduled in', 'Scheduled out', 'Clock in', 'Clock out', 'Hours', 'Status', 'Approved', 'Note'],
      ...inPeriod.map((a) => {
        const e = nameOf(a.employeeId)
        return [e?.name ?? 'Former employee', e?.role ?? '', a.date, toHHMM(a.schedStart), toHHMM(a.schedEnd), toHHMM(a.clockIn), toHHMM(a.clockOut), hoursOf(a).toFixed(2), a.status, a.approved ? 'yes' : 'no', a.note]
      }),
    ])

  // ---- edit form checks -------------------------------------------------------
  const worked = edit != null && (edit.status === 'present' || edit.status === 'late')
  const span = edit?.clockIn != null && edit.clockOut != null ? (edit.clockOut - edit.clockIn + 1440) % 1440 : null
  const editError = !edit
    ? null
    : locked(edit)
      ? 'This pay period has been approved. Its timesheets are locked.'
      : worked && edit.clockIn == null
        ? 'Enter the clock-in time.'
        : worked && edit.clockOut == null && edit.date < todayKey
          ? 'Enter the clock-out time.'
          : worked && span != null && (span === 0 || span > MAX_SHIFT_MIN)
            ? `A shift must be between 1 minute and ${MAX_SHIFT_MIN / 60} hours long.`
            : null
  const overnight = worked && edit?.clockIn != null && edit.clockOut != null && edit.clockOut < edit.clockIn
  const saveEdit = () => {
    if (!edit || editError) return
    // on time or late is worked out from the punch, so it can never disagree with the clock-in
    const status: AttendanceStatus = worked ? (edit.clockIn! > edit.schedStart + settings.lateGraceMin ? 'late' : 'present') : edit.status
    if (updateAttendance(edit.id, { ...edit, status, approved: status !== 'scheduled' })) toast('Shift updated and approved')
    else toast('This pay period is locked', 'error')
    setEdit(null)
  }

  return (
    <Page>
      <PageHeader title={t('Attendance')} sub={manager ? 'Attendance marked by managers feeds straight into payroll.' : 'Your shifts and hours for the current pay period.'}>
        <Segmented value={view} onChange={setView} options={[{ value: 'today', label: 'Today' }, { value: 'timesheet', label: 'Timesheet' }]} />
        {manager && (
          <Button onClick={exportCsv}>
            <DownloadSimple size={16} /> Export CSV
          </Button>
        )}
      </PageHeader>

      {manager && (
        <div className="mb-3 grid grid-cols-2 gap-3 sm:mb-4 sm:gap-4 xl:grid-cols-4">
          <Stat label="On the clock" value={String(today.filter((a) => a.clockIn != null && a.clockOut == null).length)} hint={`${today.length} shifts today`} />
          <Stat label="Late arrivals today" value={String(today.filter((a) => a.status === 'late').length)} hint={`Grace period ${settings.lateGraceMin} min`} />
          <Stat label="Absences this period" value={String(inPeriod.filter((a) => a.status === 'absent').length)} hint={periodLabel(period)} />
          <Stat label="Awaiting approval" value={String(pending.length)} hint="Shifts to review before payroll" />
        </div>
      )}

      {manager && forgotten.length > 0 && (
        <div role="alert" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-warn-soft px-4 py-3 text-sm sm:mb-4">
          <p className="min-w-0 flex-1 basis-60 font-medium text-ink">
            {forgotten.length === 1 ? '1 shift was never clocked out' : `${forgotten.length} shifts were never clocked out`} and {forgotten.length === 1 ? 'is' : 'are'} being paid 0 hours until corrected.
          </p>
          <div className="flex flex-wrap gap-2">
            {forgotten.slice(0, 4).map((a) => (
              <Button key={a.id} size="sm" onClick={() => setEdit(a)}>
                {nameOf(a.employeeId)?.name.split(' ')[0] ?? 'Shift'} · {fmtDate(a.date)}
              </Button>
            ))}
          </div>
        </div>
      )}

      {view === 'today' ? (
        <div className="grid gap-3 sm:gap-4 xl:grid-cols-[1fr_320px]">
          <Card pad={false}>
            <div className="flex items-center justify-between px-4 pt-4 pb-3 sm:px-5">
              <div>
                <h3 className="text-[15px] font-semibold">Today's shifts</h3>
                <p className="text-[13px] text-ink-2">{fmtDate(now, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={th}>Employee</th>
                    <th className={`${th} hidden md:table-cell`}>Scheduled</th>
                    <th className={`${th} hidden sm:table-cell`}>Clock in</th>
                    <th className={`${th} hidden sm:table-cell`}>Clock out</th>
                    <th className={`${th} text-right sm:text-left`}>Hours</th>
                    <th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[...today]
                    .sort((a, b) => a.schedStart - b.schedStart)
                    .map((a) => {
                      const e = nameOf(a.employeeId)
                      if (!e) return null
                      const working = a.clockIn != null && a.clockOut == null
                      return (
                        <tr key={a.id} className={clsx(tr, manager && 'cursor-pointer')} onClick={() => manager && setEdit(a)}>
                          <td className={td}>
                            <div className="flex items-center gap-3">
                              <Avatar name={e.name} hue={e.hue} size={34} />
                              <div className="min-w-0">
                                <p className="truncate font-medium">{e.name}</p>
                                <p className="text-xs whitespace-nowrap text-ink-2">
                                  <span className="hidden sm:inline">{e.role}</span>
                                  <span className="tnum sm:hidden">
                                    {a.clockIn != null ? `${fmtMin(a.clockIn)} – ${working ? 'now' : fmtMin(a.clockOut)}` : `Due ${fmtMin(a.schedStart)}`}
                                  </span>
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className={`${td} tnum hidden whitespace-nowrap text-ink-2 md:table-cell`}>
                            {fmtMin(a.schedStart)} – {fmtMin(a.schedEnd)}
                          </td>
                          <td className={`${td} tnum hidden whitespace-nowrap sm:table-cell`}>{fmtMin(a.clockIn)}</td>
                          <td className={`${td} tnum hidden whitespace-nowrap sm:table-cell`}>{working ? <span className="font-medium text-brand">Working</span> : fmtMin(a.clockOut)}</td>
                          <td className={`${td} tnum text-right font-medium sm:text-left`}>{a.clockIn != null ? hoursOf(a).toFixed(2) : '—'}</td>
                          <td className={td}>
                            <Badge tone={STATUS[a.status].tone}>
                              {STATUS[a.status].label}
                              {a.status === 'late' && a.clockIn != null && a.clockIn > a.schedStart && ` · ${a.clockIn - a.schedStart} min`}
                            </Badge>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
            {today.length === 0 && <p className="px-5 py-8 text-center text-sm text-ink-2">Nobody has been marked in today.</p>}
          </Card>
          {marker ? <MarkAttendance today={today} /> : <MyShift today={today.filter((a) => a.employeeId === user.id)} />}
        </div>
      ) : (
        <Card pad={false}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-4 sm:px-5">
            <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-auto">
              <Select value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} aria-label="Pay period" className="w-full sm:w-64">
                {periods.map((p) => (
                  <option key={p.key} value={p.key}>
                    {periodLabel(p)} {p.isCurrent ? '(current)' : ''}
                  </option>
                ))}
              </Select>
              <div className="hidden flex-wrap items-center gap-3 text-xs text-ink-2 lg:flex">
                {(Object.keys(STATUS) as AttendanceStatus[]).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <span className={clsx('inline-block h-3 w-3 rounded', STATUS[s].cell)} /> {STATUS[s].label}
                  </span>
                ))}
              </div>
            </div>
            {manager && (
              <Button
                variant="primary"
                disabled={!pending.length}
                onClick={() => {
                  approveAttendance(pending.map((p) => p.id))
                  toast(`${pending.length} shifts approved for payroll`)
                }}
              >
                <CheckCircle size={16} weight="fill" /> Approve {pending.length || 'all'} shifts
              </Button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className={`${th} sticky left-0 z-10 bg-surface`}>Employee</th>
                  {days.map((k) => (
                    <th key={k} className={clsx('px-1 py-2 text-center text-[11px] font-semibold', k === todayKey ? 'text-brand' : 'text-ink-3')}>
                      <span className="block uppercase">{fmtDate(k, { weekday: 'short' }).slice(0, 2)}</span>
                      <span className="tnum block text-xs text-ink-2">{parseKey(k).getDate()}</span>
                    </th>
                  ))}
                  <th className={`${th} text-right`}>Hours</th>
                  <th className={`${th} text-right`}>Late</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => {
                  const mine = inPeriod.filter((a) => a.employeeId === e.id)
                  const total = mine.reduce((s, a) => s + hoursOf(a), 0)
                  return (
                    <tr key={e.id}>
                      <td className="sticky left-0 z-10 border-t border-line bg-surface px-3 py-2 sm:px-4">
                        <div className="flex items-center gap-2.5">
                          <span className="hidden sm:block"><Avatar name={e.name} hue={e.hue} size={30} /></span>
                          <div className="leading-tight">
                            <p className="max-w-[92px] truncate text-[13px] font-medium whitespace-nowrap sm:max-w-none">{e.name}</p>
                            <p className="text-[11px] text-ink-2">{e.role}</p>
                          </div>
                        </div>
                      </td>
                      {days.map((k) => {
                        // a split shift is two records on one day: show the day's total, open the one that needs attention
                        const recs = mine.filter((x) => x.date === k)
                        const a = recs.find((x) => isStaleOpen(x, todayKey, nowMin)) ?? recs.find((x) => !x.approved) ?? recs[0]
                        const stale = recs.some((x) => isStaleOpen(x, todayKey, nowMin))
                        return (
                          <td key={k} className="border-t border-line p-[3px] text-center">
                            {a ? (
                              <button
                                disabled={!manager}
                                onClick={() => setEdit(a)}
                                title={`${stale ? 'Never clocked out · ' : ''}${STATUS[a.status].label}${a.clockIn != null ? ` · ${fmtMin(a.clockIn)} – ${fmtMin(a.clockOut)}` : ''}${recs.length > 1 ? ` · ${recs.length} shifts` : ''}${a.approved ? ' · approved' : ''}`}
                                className={clsx('tnum relative flex h-9 w-full min-w-10 items-center justify-center rounded-md text-xs font-medium enabled:hover:ring-2 enabled:hover:ring-ink/20', stale ? 'bg-bad-soft text-bad' : STATUS[a.status].cell)}
                              >
                                {stale ? '!' : recs.some((x) => x.clockIn != null) ? recs.reduce((s, x) => s + hoursOf(x), 0).toFixed(1) : a.status === 'absent' ? 'A' : a.status === 'leave' ? 'PL' : '·'}
                                {recs.some((x) => !x.approved && x.status !== 'scheduled') && <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-current" />}
                              </button>
                            ) : (
                              <span className="text-xs text-ink-3">–</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="tnum border-t border-line px-4 text-right text-sm font-semibold">{total.toFixed(1)}</td>
                      <td className="tnum border-t border-line px-4 text-right text-sm text-ink-2">{mine.filter((a) => a.status === 'late').length}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-4 py-3 text-xs text-ink-2 sm:px-5">
            Cells show paid hours after the {settings.unpaidBreakMin}-minute unpaid break. A dot marks shifts not yet approved. {manager && 'Select any cell to correct a shift.'}
          </p>
        </Card>
      )}

      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title="Edit shift"
          sub={`${nameOf(edit.employeeId)?.name ?? 'Former employee'} · ${fmtDate(edit.date, { weekday: 'long', month: 'long', day: 'numeric' })}`}
          width={460}
          footer={
            <>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button variant="primary" disabled={!!editError} onClick={saveEdit}>
                Save & approve
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Status" className="col-span-2">
              <Select
                value={worked ? 'present' : edit.status}
                disabled={locked(edit)}
                onChange={(e) => {
                  const status = e.target.value as AttendanceStatus
                  const on = status === 'present'
                  setEdit({ ...edit, status, clockIn: on ? (edit.clockIn ?? edit.schedStart) : null, clockOut: on ? (edit.clockOut ?? (edit.date < todayKey ? edit.schedEnd : null)) : null })
                }}
              >
                <option value="present">Worked</option>
                <option value="absent">{STATUS.absent.label}</option>
                <option value="leave">{STATUS.leave.label}</option>
                <option value="scheduled">{STATUS.scheduled.label}</option>
              </Select>
            </Field>
            <Field label="Clock in" hint={`Scheduled ${fmtMin(edit.schedStart)}`}>
              <Input type="time" value={toHHMM(edit.clockIn)} disabled={!worked || locked(edit)} onChange={(e) => setEdit({ ...edit, clockIn: fromHHMM(e.target.value) })} />
            </Field>
            <Field label="Clock out" hint={overnight ? 'Ends after midnight, the next day' : `Scheduled ${fmtMin(edit.schedEnd)}`}>
              <Input type="time" value={toHHMM(edit.clockOut)} disabled={!worked || locked(edit)} onChange={(e) => setEdit({ ...edit, clockOut: fromHHMM(e.target.value) })} />
            </Field>
            <Field label="Manager note" className="col-span-2">
              <Input value={edit.note} disabled={locked(edit)} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="e.g. left early — confirmed with the shift lead" />
            </Field>
          </div>
          {editError ? (
            <p role="alert" className="mt-4 text-[13px] font-medium text-bad">{editError}</p>
          ) : (
            <p className="mt-4 text-xs text-ink-3">
              {worked && edit.clockIn != null && `On time or late is set from the clock-in (grace ${settings.lateGraceMin} min). `}Edits are stamped with your name and kept in the audit log.
            </p>
          )}
        </Modal>
      )}
    </Page>
  )
}

/**
 * Attendance is marked by a manager, not by the team member: someone arrives, asks the manager,
 * and the manager records it here. The server stamps the time and the manager's name.
 */
function MarkAttendance({ today }: { today: AttendanceRecord[] }) {
  const now = useNow(10000)
  const employees = useStore((s) => s.employees)
  const { markAttendance, toast } = useStore.getState()
  const [busy, setBusy] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const active = employees.filter((e) => e.status === 'active' && e.name.toLowerCase().includes(q.trim().toLowerCase()))

  const mark = async (id: string, name: string, action: 'in' | 'out' | 'absent' | 'leave') => {
    setBusy(id)
    const ok = await markAttendance(id, action)
    setBusy(null)
    const first = name.split(' ')[0]
    if (ok) toast(action === 'in' || action === 'out' ? `${first} clocked ${action} at ${fmtTime(Date.now())}` : `${first} marked ${action === 'absent' ? 'absent' : 'on paid leave'} today`)
  }

  return (
    <Card>
      <CardTitle title="Mark attendance" sub="Record a team member as they arrive or leave" />
      <p className="tnum mb-3 text-center text-3xl font-semibold tracking-tight">{fmtTime(now)}</p>
      {employees.length > 8 && <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a team member" className="mb-3" />}
      <ul className="-mx-1 max-h-[440px] divide-y divide-line overflow-y-auto px-1">
        {active.map((e) => {
          const mine = today.filter((a) => a.employeeId === e.id)
          const running = mine.find((a) => a.clockIn != null && a.clockOut == null)
          const off = mine.find((a) => a.status === 'absent' || a.status === 'leave')
          const worked = mine.some((a) => a.clockIn != null)
          return (
            <li key={e.id} className="flex items-center gap-2.5 py-2.5">
              <Avatar name={e.name} hue={e.hue} size={32} />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-medium">{e.name}</p>
                <p className="truncate text-xs text-ink-2">
                  {running ? <span className="font-medium text-brand">In since {fmtMin(running.clockIn)}</span> : off ? STATUS[off.status].label : worked ? 'Finished for today' : e.role}
                </p>
              </div>
              {running ? (
                <Button size="sm" disabled={busy === e.id} onClick={() => void mark(e.id, e.name, 'out')}>
                  Clock out
                </Button>
              ) : (
                <>
                  {!worked && !off && (
                    <Select aria-label={`Mark ${e.name} as`} className="h-8 w-[84px] text-xs" value="" disabled={busy === e.id} onChange={(ev) => ev.target.value && void mark(e.id, e.name, ev.target.value as 'absent' | 'leave')}>
                      <option value="">Other…</option>
                      <option value="absent">Absent</option>
                      <option value="leave">Paid leave</option>
                    </Select>
                  )}
                  <Button size="sm" variant="primary" disabled={busy === e.id} onClick={() => void mark(e.id, e.name, 'in')}>
                    Clock in
                  </Button>
                </>
              )}
            </li>
          )
        })}
      </ul>
      {active.length === 0 && <p className="py-6 text-center text-sm text-ink-2">No active team members.</p>}
    </Card>
  )
}

/** What a team member sees instead: their own status, and who to ask. */
function MyShift({ today }: { today: AttendanceRecord[] }) {
  const now = useNow(10000)
  const running = today.find((a) => a.clockIn != null && a.clockOut == null)
  const done = today.filter((a) => a.clockIn != null && a.clockOut != null)
  return (
    <Card>
      <CardTitle title="Your attendance" sub="A manager marks you in and out" />
      <p className="tnum text-center text-3xl font-semibold tracking-tight">{fmtTime(now)}</p>
      <p role="status" className={clsx('mt-4 rounded-lg px-4 py-3 text-center text-sm font-medium', running ? 'bg-good-soft text-good' : 'bg-surface-2 text-ink-2')}>
        {running ? `Clocked in at ${fmtMin(running.clockIn)}` : done.length ? `Clocked out at ${fmtMin(done[done.length - 1].clockOut)}` : 'Not marked in yet today'}
      </p>
      <p className="mt-3 text-center text-xs text-ink-3">{running ? 'Ask a manager to clock you out when you leave.' : 'Ask a manager to mark your attendance when you arrive.'}</p>
    </Card>
  )
}
