import { ArrowSquareOut, ArrowsClockwise, Copy, X } from '@phosphor-icons/react'
import { useState } from 'react'
import { can } from '../config'
import { confirm } from '../lib/confirm'
import { fmtDate } from '../lib/format'
import { WEEKDAYS } from '../lib/payroll'
import { bookingLink, copyText } from '../lib/share'
import { useCurrentUser, useStore } from '../store'
import type { Booking } from '../types'
import { Button, Field, Input, Modal, Select, Switch } from './ui'

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const mins = (v: string) => {
  const [h, m] = v.split(':').map(Number)
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null
}

/** The restaurant's public booking link, and the rules that decide which times guests are offered. */
export function BookingSetup({ onClose }: { onClose: () => void }) {
  const b = useStore((s) => s.settings.booking)
  const code = useStore((s) => s.bookingCode)
  const seats = useStore((s) => s.tables.reduce((n, t) => n + t.seats, 0))
  const user = useCurrentUser()
  const { updateSettings, newBookingLink, toast } = useStore.getState()
  const [closeDay, setCloseDay] = useState('')
  const editable = can(user?.role, 'manageSettings')
  const link = bookingLink(code)
  const set = (p: Partial<Booking>) => updateSettings({ booking: { ...useStore.getState().settings.booking, ...p } })
  const setHours = (i: number, p: Partial<Booking['hours'][number]>) => {
    const next = { ...b.hours[i], ...p }
    // a day must close after it opens; an impossible entry is not saved
    if (next.close > next.open) set({ hours: b.hours.map((h, j) => (j === i ? next : h)) })
  }
  const replaceLink = async () => {
    if (!(await confirm({ title: 'Make a new booking link?', body: 'The current link stops working at once, wherever it has been shared or printed. Bookings already made are kept.', confirmLabel: 'Make new link', danger: true }))) return
    if (await newBookingLink()) toast('New booking link made')
  }
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname)

  return (
    <Modal open onClose={onClose} title="Online booking" sub="Guests pick a free time and book a table themselves. Bookings appear here and in the notification bell." width={720} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="flex items-start justify-between gap-4 rounded-xl bg-surface-2 p-3.5">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{b.enabled ? 'Your booking link is live' : 'Online booking is off'}</p>
          <p className="mt-0.5 text-[13px] text-ink-2">{b.enabled ? 'Put it on your website, Google profile, Instagram or a QR code on the door.' : 'Turn it on to let guests book through your link.'}</p>
        </div>
        {editable && <Switch checked={b.enabled} onChange={(v) => set({ enabled: v })} label="Online booking" />}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Booking link" className="tnum min-w-0 flex-1 basis-64 !bg-surface-2 text-[13px]" />
        <Button onClick={async () => toast((await copyText(link)) ? 'Booking link copied' : 'Select the link and copy it by hand', 'info')}>
          <Copy size={16} /> Copy
        </Button>
        <Button onClick={() => window.open(link, '_blank', 'noopener')} disabled={!b.enabled} title={b.enabled ? undefined : 'Turn online booking on first'}>
          <ArrowSquareOut size={16} /> Open
        </Button>
      </div>
      {local && <p className="mt-2 text-xs text-warn">This address only works on this computer or network. Guests can use the link once the system is running on a public web address.</p>}

      {!editable ? (
        <p className="mt-4 text-[13px] text-ink-2">Opening hours and booking rules are changed by someone who may change restaurant settings.</p>
      ) : (
        <>
          <h3 className="mt-6 mb-2 text-[13px] font-semibold text-ink-2">Hours guests can book</h3>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {b.hours.map((h, i) => (
              <li key={i} className="flex items-center gap-3 px-3 py-2">
                <span className="w-24 shrink-0 text-sm font-medium">{WEEKDAYS[i]}</span>
                <Switch checked={!h.closed} onChange={(v) => setHours(i, { closed: !v })} label={`Open on ${WEEKDAYS[i]}`} />
                {h.closed ? (
                  <span className="text-[13px] text-ink-3">Closed for bookings</span>
                ) : (
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-ink-2">
                    <Input type="time" step={900} aria-label={`${WEEKDAYS[i]} opens`} value={hhmm(h.open)} onChange={(e) => { const m = mins(e.target.value); if (m != null) setHours(i, { open: m }) }} className="!h-9 w-[118px]" />
                    to
                    <Input type="time" step={900} aria-label={`${WEEKDAYS[i]} closes`} value={hhmm(h.close)} onChange={(e) => { const m = mins(e.target.value); if (m != null) setHours(i, { close: m || 1440 }) }} className="!h-9 w-[118px]" />
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-ink-3">The last table offered each day is one sitting ({b.durationMin} minutes) before closing.</p>

          <h3 className="mt-6 mb-2 text-[13px] font-semibold text-ink-2">Booking rules</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Offer a table every">
              <Select value={b.slotMin} onChange={(e) => set({ slotMin: Number(e.target.value) })}>
                {[15, 20, 30, 45, 60].map((n) => (
                  <option key={n} value={n}>{n} minutes</option>
                ))}
              </Select>
            </Field>
            <Field label="A party keeps its table for" hint="A table is not offered again until this time has passed">
              <Select value={b.durationMin} onChange={(e) => set({ durationMin: Number(e.target.value) })}>
                {[45, 60, 75, 90, 105, 120, 150, 180].map((n) => (
                  <option key={n} value={n}>{n < 60 ? `${n} minutes` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`}</option>
                ))}
              </Select>
            </Field>
            <Field label="Largest party online" hint="Bigger groups are asked to call">
              <Select value={b.maxParty} onChange={(e) => set({ maxParty: Number(e.target.value) })}>
                {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>
                ))}
              </Select>
            </Field>
            <Field label="Guests booked at the same time" hint={`Leave at 0 to use every seat on the floor plan (${seats}). Lower it to keep tables for walk-ins.`}>
              <Input type="number" min={0} max={2000} value={b.maxCovers} onChange={(e) => set({ maxCovers: Math.max(0, Math.min(2000, Math.floor(Number(e.target.value)) || 0)) })} />
            </Field>
            <Field label="Shortest notice">
              <Select value={b.minNoticeMin} onChange={(e) => set({ minNoticeMin: Number(e.target.value) })}>
                {[[0, 'None — up to the minute'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [720, '12 hours'], [1440, '1 day']].map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </Select>
            </Field>
            <Field label="How far ahead">
              <Select value={b.maxDaysAhead} onChange={(e) => set({ maxDaysAhead: Number(e.target.value) })}>
                {[7, 14, 30, 60, 90].map((n) => (
                  <option key={n} value={n}>{n} days</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="mt-4 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-ink">Confirm bookings automatically</p>
              <p className="mt-0.5 text-xs text-ink-3">On: a free time is booked at once. Off: each booking arrives as a request and waits for someone to confirm or decline it.</p>
            </div>
            <Switch checked={b.autoConfirm} onChange={(v) => set({ autoConfirm: v })} label="Confirm bookings automatically" />
          </div>

          <Field label="Message shown to guests" hint="For example: patio tables are first come, first served" className="mt-4">
            <Input maxLength={300} value={b.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>

          <h3 className="mt-6 mb-2 text-[13px] font-semibold text-ink-2">Days closed for bookings</h3>
          <div className="flex flex-wrap items-center gap-2">
            {b.closedDates.map((d) => (
              <span key={d} className="inline-flex h-9 items-center gap-1 rounded-lg bg-surface-2 pr-1 pl-3 text-[13px] font-medium">
                {fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                <button aria-label={`Reopen ${d}`} onClick={() => set({ closedDates: b.closedDates.filter((x) => x !== d) })} className="flex h-7 w-7 items-center justify-center rounded-md text-ink-2 hover:bg-surface-3">
                  <X size={13} weight="bold" />
                </button>
              </span>
            ))}
            <Input type="date" aria-label="Day to close" value={closeDay} onChange={(e) => setCloseDay(e.target.value)} className="w-[150px]" />
            <Button disabled={!closeDay || b.closedDates.includes(closeDay) || b.closedDates.length >= 60} onClick={() => { set({ closedDates: [...b.closedDates, closeDay].sort() }); setCloseDay('') }}>
              Close this day
            </Button>
          </div>

          <button onClick={replaceLink} className="mt-6 inline-flex h-9 items-center gap-1.5 text-[13px] font-semibold text-bad hover:underline">
            <ArrowsClockwise size={14} /> Make a new link (the current one stops working)
          </button>
        </>
      )}
    </Modal>
  )
}
