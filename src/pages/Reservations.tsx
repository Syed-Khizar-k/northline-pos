import { CalendarBlank, Check, Clock, Globe, Plus, UsersThree, X } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNow } from '../lib/hooks'
import { BookingSetup } from '../components/BookingSetup'
import { Badge, Button, Card, CardTitle, Empty, Field, Input, Modal, Page, PageHeader, Segmented, Select } from '../components/ui'
import { uuid } from '../lib/api'
import { addDays, dateKey, fmtDate, fmtTime, minsSince, parseKey, startOfDay } from '../lib/format'
import { useT } from '../lib/i18n'
import { useStore } from '../store'
import type { Reservation } from '../types'

const TONE = { confirmed: 'good', pending: 'warn', seated: 'info', cancelled: 'neutral', 'no-show': 'bad' } as const

export default function Reservations() {
  const t = useT()
  const now = useNow()
  const reservations = useStore((s) => s.reservations)
  const waitlist = useStore((s) => s.waitlist)
  const tables = useStore((s) => s.tables)
  const online = useStore((s) => s.settings.booking?.enabled)
  const { setReservationStatus, setReservationTable, seatReservation, addReservation, removeWaitlist, addWaitlist, toast } = useStore.getState()
  // the day on screen; bookings made through the link can be weeks ahead, so any date can be opened
  const [picked, setPicked] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [setup, setSetup] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', party: 2, time: '19:00', note: '', tableId: '' })
  const [walkIn, setWalkIn] = useState('')

  const today = dateKey(now)
  const tomorrow = dateKey(addDays(startOfDay(now), 1))
  const target = picked ?? today
  const day = target === today ? '0' : target === tomorrow ? '1' : 'x'
  // requests made through the booking link wait here until someone answers, whatever day they are for
  const requests = reservations.filter((r) => r.status === 'pending' && r.time > now - 3600000).sort((a, b) => a.time - b.time)
  const list = reservations.filter((r) => dateKey(r.time) === target).sort((a, b) => a.time - b.time)
  const covers = list.filter((r) => ['confirmed', 'pending', 'seated'].includes(r.status)).reduce((s, r) => s + r.party, 0)

  const timeOk = /^\d{2}:\d{2}/.test(form.time)
  const partyOk = Number.isInteger(form.party) && form.party >= 1 && form.party <= 30
  const save = () => {
    if (!timeOk || !partyOk || !form.name.trim()) return
    const [h, m] = form.time.split(':').map(Number)
    const d = parseKey(target)
    d.setHours(h, m, 0, 0)
    addReservation({ id: uuid(), name: form.name.trim(), phone: form.phone.trim(), party: form.party, time: d.getTime(), tableId: form.tableId || null, status: 'confirmed', note: form.note.trim(), channel: 'Phone' })
    toast(`Reservation booked for ${form.name.trim()}`)
    setOpen(false)
    setForm({ name: '', phone: '', party: 2, time: '19:00', note: '', tableId: '' })
  }

  const seat = (r: Reservation) => {
    if (seatReservation(r.id) === 'busy') return toast(`Table ${r.tableId} is not free yet — clear it or seat the party elsewhere`, 'error')
    toast(`${r.name} seated${r.tableId ? ` at ${r.tableId}` : ''}`)
  }

  return (
    <Page>
      <PageHeader title={t('Reservations')} sub={`${list.length} bookings · ${covers} covers expected`}>
        <Segmented
          value={day}
          onChange={(v) => setPicked(v === '0' ? null : v === '1' ? tomorrow : target)}
          options={[
            { value: '0', label: 'Today' },
            { value: '1', label: 'Tomorrow' },
            ...(day === 'x' ? [{ value: 'x' as const, label: fmtDate(target, { weekday: 'short', month: 'short', day: 'numeric' }) }] : []),
          ]}
        />
        <Input type="date" aria-label="Go to date" min={today} value={target} onChange={(e) => setPicked(e.target.value && e.target.value !== today ? e.target.value : null)} className="w-[150px]" />
        <Button onClick={() => setSetup(true)}>
          <Globe size={16} /> Online booking
          <span className={`h-2 w-2 rounded-full ${online ? 'bg-good' : 'bg-ink-3'}`} aria-label={online ? 'on' : 'off'} />
        </Button>
        <Button variant="primary" onClick={() => setOpen(true)}>
          <Plus size={16} weight="bold" /> New reservation
        </Button>
      </PageHeader>

      {requests.length > 0 && (
        <Card className="mb-3 sm:mb-4">
          <CardTitle title="Waiting for your answer" sub="Requests made through the booking link. The guest's page updates as soon as you confirm or decline." />
          <ul className="divide-y divide-line">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-medium">
                    {r.name} <span className="font-normal text-ink-2">· party of {r.party}</span>
                  </p>
                  <p className="tnum text-[13px] text-ink-2">
                    {fmtDate(r.time, { weekday: 'short', month: 'short', day: 'numeric' })} at {fmtTime(r.time)}
                    {r.phone && ` · ${r.phone}`}
                    {r.tableId && ` · table ${r.tableId}`}
                    {r.note && <span className="font-medium text-warn"> · {r.note}</span>}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => { setReservationStatus(r.id, 'cancelled'); toast(`${r.name}'s request declined`, 'info') }}>
                    Decline
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => { setReservationStatus(r.id, 'confirmed'); toast(`${r.name}'s booking confirmed`) }}>
                    <Check size={14} weight="bold" /> Confirm
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-3 sm:gap-4 xl:grid-cols-[1fr_360px]">
        <Card pad={false}>
          {list.length === 0 && <Empty icon={<CalendarBlank size={26} />} title="No reservations" sub="Bookings taken by phone, in person or through your booking link appear here." />}
          <ul className="divide-y divide-line">
            {list.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3.5 sm:px-5">
                <div className="w-[76px] shrink-0 whitespace-nowrap sm:w-24">
                  <p className="tnum text-[15px] font-semibold">{fmtTime(r.time)}</p>
                  <p className="text-xs text-ink-2">{r.channel}</p>
                </div>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                    {r.name}
                    <Badge tone={TONE[r.status]} className="capitalize">
                      {r.status}
                    </Badge>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[13px] text-ink-2">
                    <span className="inline-flex items-center gap-1">
                      <UsersThree size={14} /> {r.party}
                    </span>
                    {r.status === 'pending' || r.status === 'confirmed' ? (
                      <select
                        aria-label={`Table for ${r.name}`}
                        value={r.tableId ?? ''}
                        onChange={(e) => setReservationTable(r.id, e.target.value || null)}
                        className="!h-7 rounded-md border border-line bg-surface !py-0 pr-7 pl-2 text-[13px] text-ink"
                      >
                        <option value="">No table yet</option>
                        {tables.map((x) => (
                          <option key={x.id} value={x.id}>
                            Table {x.name} · {x.seats} seats
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{r.tableId ? `Table ${r.tableId}` : 'No table assigned'}</span>
                    )}
                    {r.note && <span className="font-medium text-warn">{r.note}</span>}
                  </p>
                </div>
                <div className="flex gap-2 max-sm:w-full max-sm:pl-[92px]">
                  {r.status === 'pending' && (
                    <Button size="sm" variant="soft" onClick={() => { setReservationStatus(r.id, 'confirmed'); toast('Reservation confirmed') }}>
                      <Check size={14} weight="bold" /> Confirm
                    </Button>
                  )}
                  {r.status === 'confirmed' && day === '0' && (
                    <>
                      <Button size="sm" variant="primary" onClick={() => seat(r)}>
                        Seat
                      </Button>
                      <Button size="sm" onClick={() => setReservationStatus(r.id, 'no-show')}>
                        No-show
                      </Button>
                    </>
                  )}
                  {['pending', 'confirmed'].includes(r.status) && (
                    <Button size="sm" variant="ghost" onClick={() => setReservationStatus(r.id, 'cancelled')} aria-label="Cancel reservation">
                      <X size={14} weight="bold" />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardTitle title="Waitlist" sub={`${waitlist.length} parties waiting`} />
          <ul className="space-y-3">
            {waitlist.map((w) => {
              const waited = minsSince(w.addedAt, now)
              return (
                <li key={w.id} className="border-t border-line pt-3 first:border-0 first:pt-0">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">
                      {w.name} <span className="font-normal text-ink-2">· party of {w.party}</span>
                    </p>
                    <span className={`tnum inline-flex items-center gap-1 text-[13px] font-semibold ${waited > w.quoted ? 'text-bad' : 'text-ink-2'}`}>
                      <Clock size={14} /> {waited}m / {w.quoted}m
                    </span>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <Button size="sm" variant="primary" className="flex-1" onClick={() => { removeWaitlist(w.id); toast(`${w.name} seated`) }}>
                      Seat
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!walkIn.trim()) return
              addWaitlist({ id: uuid(), name: walkIn.trim(), party: 2, addedAt: Date.now(), quoted: 15 + waitlist.length * 10, phone: '' })
              setWalkIn('')
            }}
          >
            <Input value={walkIn} onChange={(e) => setWalkIn(e.target.value)} placeholder="Add walk-in party name" />
            <Button type="submit" aria-label="Add to waitlist">
              <Plus size={16} weight="bold" />
            </Button>
          </form>
          <p className="mt-3 text-xs text-ink-3">
            {tables.filter((x) => x.status === 'available').length} tables free now · quote times adjust to the queue.
          </p>
        </Card>
      </div>

      {setup && <BookingSetup onClose={() => setSetup(false)} />}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`New reservation · ${fmtDate(target, { weekday: 'short', month: 'short', day: 'numeric' })}`}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!form.name.trim() || !timeOk || !partyOk} onClick={save}>
              Book table
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Field label="Guest name" className="col-span-2">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="(416) 555-0100" />
          </Field>
          <Field label="Party size" hint={partyOk ? undefined : '1 to 30 guests'}>
            <Input type="number" min={1} max={30} value={form.party || ''} onChange={(e) => setForm({ ...form, party: Math.floor(Number(e.target.value)) || 0 })} />
          </Field>
          <Field label="Time" className="col-span-2 sm:col-span-1" hint={timeOk ? undefined : 'Choose a time'}>
            <Input type="time" step={900} value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          </Field>
          <Field label="Table" className="col-span-2 sm:col-span-1">
            <Select value={form.tableId} onChange={(e) => setForm({ ...form, tableId: e.target.value })}>
              <option value="">Assign later</option>
              {tables
                .filter((x) => x.seats >= form.party)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.zone} · {x.seats} seats
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Notes (allergies, occasion)" className="col-span-2">
            <Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </Page>
  )
}
