import { CalendarCheck, CheckCircle, Clock, HourglassMedium, MapPin, Phone, UsersThree, XCircle } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Field, Input } from '../components/ui'
import { APP_NAME } from '../config'
import { ApiError, request } from '../lib/api'
import { addDays, dateKey, fmtDate, fmtMin, parseKey } from '../lib/format'
import { useNow } from '../lib/hooks'
import { safeStorage } from '../lib/platform'

/**
 * The restaurant's public booking page (/book/<code>). Anyone with the link can see the free
 * times and book a table; no account is needed. Times are shown in the restaurant's own time
 * zone, whatever the guest's device is set to.
 */
interface Page {
  restaurant: { name: string; address: string; phone: string }
  rules: { maxParty: number; maxDaysAhead: number; durationMin: number; autoConfirm: boolean; note: string; closedWeekdays: number[]; closedDates: string[] }
  today: string
  date: string
  party: number
  slots: { min: number; at: number; free: boolean }[]
}
interface Mine {
  id: string
  status: 'pending' | 'confirmed' | 'seated' | 'cancelled' | 'no-show'
  name: string
  party: number
  at: number
  date: string
  min: number
}

const longDate = (iso: string) => fmtDate(iso, { weekday: 'long', month: 'long', day: 'numeric' })

export default function Booking() {
  const code = useLocation().pathname.split('/')[2] ?? ''
  const saved = `nl-booking-${code}`
  const [page, setPage] = useState<Page | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [party, setParty] = useState(2)
  const [date, setDate] = useState<string | null>(null)
  const [slot, setSlot] = useState<Page['slots'][number] | null>(null)
  const [f, setF] = useState({ name: '', phone: '', email: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [mine, setMine] = useState<Mine | null>(null)
  // a guest who comes back to the link (or reloads) sees the booking they made
  const [mineId, setMineId] = useState(() => new URLSearchParams(location.search).get('r') ?? safeStorage.get(saved))
  const formRef = useRef<HTMLFormElement>(null)
  const now = useNow(60000)

  const load = useCallback(
    (d: string | null, p: number) =>
      request<Page>('GET', `public/booking/${code}?party=${p}${d ? `&date=${d}` : ''}`).then(
        (x) => {
          setPage(x)
          setError(null)
        },
        (e) => setError(e instanceof ApiError ? e.message : 'Something went wrong'),
      ),
    [code],
  )
  useEffect(() => {
    void load(date, party)
  }, [load, date, party])

  useEffect(() => {
    if (!mineId) return
    let stop = false
    const check = () =>
      request<Mine>('GET', `public/booking/${code}/${mineId}`).then(
        (x) => !stop && setMine(x),
        (e) => {
          // the booking is gone (or the id was mistyped): show the booking page again
          if (!stop && e instanceof ApiError && e.status !== 0) {
            safeStorage.remove(saved)
            setMineId(null)
          }
        },
      )
    void check()
    // a request waits for the restaurant: the page updates by itself when they answer
    const timer = setInterval(check, 20000)
    return () => {
      stop = true
      clearInterval(timer)
    }
  }, [code, mineId, saved])

  useEffect(() => {
    document.title = page ? `Book a table — ${page.restaurant.name}` : 'Book a table'
  }, [page])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!slot || busy) return
    setBusy(true)
    setFormError(null)
    try {
      const x = await request<Mine>('POST', `public/booking/${code}`, { ...f, party, at: slot.at })
      safeStorage.set(saved, x.id)
      history.replaceState(null, '', `${location.pathname}?r=${x.id}`)
      setMine(x)
      setMineId(x.id)
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Something went wrong')
      if (err instanceof ApiError && err.code === 'taken') {
        setSlot(null)
        void load(date, party)
      }
    } finally {
      setBusy(false)
    }
  }
  const cancel = async () => {
    if (!mine || !window.confirm('Cancel this booking?')) return
    try {
      setMine(await request<Mine>('POST', `public/booking/${code}/${mine.id}`, {}))
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Something went wrong')
    }
  }
  const again = () => {
    safeStorage.remove(saved)
    history.replaceState(null, '', location.pathname)
    setMine(null)
    setMineId(null)
    setSlot(null)
    void load(date, party)
  }

  if (error && !page)
    return (
      <Shell>
        <div className="py-10 text-center">
          <XCircle size={40} className="mx-auto text-ink-3" />
          <p className="mt-3 font-semibold">{error}</p>
          <p className="mt-1 text-sm text-ink-2">Please contact the restaurant directly to book a table.</p>
        </div>
      </Shell>
    )
  if (!page || (mineId && !mine)) return <Shell>{<div role="status" aria-label="Loading" className="h-64 animate-pulse rounded-xl bg-surface-3/50" />}</Shell>

  const r = page.restaurant
  if (mine) {
    const tone = { pending: 'warn', confirmed: 'good', seated: 'good', cancelled: 'bad', 'no-show': 'bad' }[mine.status]
    const Icon = mine.status === 'pending' ? HourglassMedium : mine.status === 'cancelled' || mine.status === 'no-show' ? XCircle : CheckCircle
    return (
      <Shell restaurant={r}>
        <div className="text-center">
          <Icon size={46} weight="fill" className={clsx('mx-auto', tone === 'good' ? 'text-good' : tone === 'warn' ? 'text-warn' : 'text-bad')} />
          <h2 className="mt-2 text-xl font-semibold">
            {mine.status === 'pending' ? 'Request received' : mine.status === 'cancelled' ? 'Booking cancelled' : mine.status === 'no-show' ? 'Booking closed' : 'Your table is booked'}
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            {mine.status === 'pending'
              ? `${r.name} will confirm shortly. Keep this page — it updates by itself when they answer.`
              : mine.status === 'cancelled'
                ? 'This booking is no longer held.'
                : mine.status === 'no-show'
                  ? 'This booking was not used.'
                  : `See you at ${r.name}.`}
          </p>
        </div>
        <dl className="mt-5 divide-y divide-line rounded-xl bg-surface-2 px-4 text-sm">
          {[
            ['Name', mine.name],
            ['Date', longDate(mine.date)],
            ['Time', fmtMin(mine.min)],
            ['Guests', String(mine.party)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-2">{k}</dt>
              <dd className="tnum font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {formError && <p className="mt-3 text-sm font-medium text-bad">{formError}</p>}
        <div className="mt-5 grid gap-2">
          {(mine.status === 'pending' || mine.status === 'confirmed') && mine.at > now && (
            <Button size="lg" variant="danger" onClick={cancel}>
              Cancel booking
            </Button>
          )}
          <Button size="lg" onClick={again}>
            Make another booking
          </Button>
        </div>
      </Shell>
    )
  }

  const days = Array.from({ length: Math.min(page.rules.maxDaysAhead, 59) + 1 }, (_, i) => dateKey(addDays(parseKey(page.today), i)))
  const closed = (d: string) => page.rules.closedWeekdays.includes(parseKey(d).getDay()) || page.rules.closedDates.includes(d)
  const open = page.slots.some((s) => s.free)
  return (
    <Shell restaurant={r}>
      {page.rules.note && <p className="mb-4 rounded-lg bg-brand-soft px-3 py-2.5 text-[13px] text-brand">{page.rules.note}</p>}

      <Step n={1} title="Party size" icon={<UsersThree size={16} />}>
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {Array.from({ length: page.rules.maxParty }, (_, i) => i + 1).map((n) => (
            <button key={n} aria-pressed={party === n} onClick={() => { setParty(n); setSlot(null) }} className={clsx(chip, 'w-11', party === n ? on : off)}>
              {n}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-ink-3">More than {page.rules.maxParty}? Please call the restaurant.</p>
      </Step>

      <Step n={2} title="Date" icon={<CalendarCheck size={16} />}>
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {days.map((d, i) => (
            <button
              key={d}
              disabled={closed(d)}
              aria-pressed={page.date === d}
              onClick={() => { setDate(d); setSlot(null) }}
              className={clsx(chip, 'h-[58px] w-[62px] flex-col gap-0 leading-tight disabled:opacity-35', page.date === d ? on : off)}
            >
              <span className="text-[11px] font-medium opacity-80">{i === 0 ? 'Today' : fmtDate(d, { weekday: 'short' })}</span>
              <span className="text-[15px]">{fmtDate(d, { day: 'numeric' })}</span>
              <span className="text-[10px] font-medium opacity-70">{fmtDate(d, { month: 'short' })}</span>
            </button>
          ))}
        </div>
      </Step>

      <Step n={3} title={`Time · ${longDate(page.date)}`} icon={<Clock size={16} />}>
        {page.slots.length === 0 ? (
          <p className="rounded-lg bg-surface-2 px-3 py-4 text-center text-sm text-ink-2">Closed for bookings on this day — please choose another date.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
              {page.slots.map((s) => (
                <button
                  key={s.min}
                  disabled={!s.free}
                  aria-pressed={slot?.min === s.min}
                  onClick={() => {
                    setSlot(s)
                    setFormError(null)
                    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50)
                  }}
                  className={clsx(chip, 'tnum h-11 disabled:line-through disabled:opacity-35', slot?.min === s.min ? on : off)}
                >
                  {fmtMin(s.min)}
                </button>
              ))}
            </div>
            {!open && <p className="mt-2 text-[13px] text-ink-2">No tables left for {party} on this day. Try another date or a smaller party.</p>}
          </>
        )}
      </Step>

      {slot && (
        <form ref={formRef} onSubmit={submit} className="mt-5 border-t border-line pt-5">
          <p className="mb-3 text-[15px] font-semibold">
            Table for {party} · {longDate(page.date)} at {fmtMin(slot.min)}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Your name">
              <Input required maxLength={80} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <Field label="Phone">
              <Input required type="tel" maxLength={30} autoComplete="tel" placeholder="(416) 555-0100" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            </Field>
            <Field label="Email (optional)">
              <Input type="email" maxLength={120} autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            </Field>
            <Field label="Anything we should know? (optional)">
              <Input maxLength={200} placeholder="Allergies, occasion, high chair…" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
            </Field>
          </div>
          {formError && <p role="alert" className="mt-3 text-sm font-medium text-bad">{formError}</p>}
          <Button type="submit" variant="primary" size="xl" className="mt-4 w-full" disabled={busy}>
            {busy ? 'Booking…' : page.rules.autoConfirm ? 'Book table' : 'Request booking'}
          </Button>
          <p className="mt-2 text-center text-xs text-ink-3">
            {page.rules.autoConfirm ? 'Your table is confirmed at once.' : 'The restaurant confirms each request.'} Tables are held for about {page.rules.durationMin} minutes.
          </p>
        </form>
      )}
    </Shell>
  )
}

const chip = 'flex shrink-0 items-center justify-center rounded-lg text-sm font-semibold transition-colors h-11'
const on = 'bg-brand text-on-brand'
const off = 'bg-surface-2 text-ink hover:bg-surface-3'

function Step({ n, title, icon, children }: { n: number; title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-5 first:mt-0">
      <h2 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
        <span className="sr-only">Step {n}:</span>
        {icon} {title}
      </h2>
      {children}
    </section>
  )
}

function Shell({ restaurant, children }: { restaurant?: Page['restaurant']; children: React.ReactNode }) {
  return (
    <div className="h-full overflow-y-auto bg-bg">
      <div className="mx-auto w-full max-w-[560px] px-3 py-6 sm:py-10">
        {restaurant && (
          <header className="mb-4 px-1">
            <p className="text-[13px] font-medium text-brand">Book a table</p>
            <h1 className="text-2xl font-semibold tracking-tight">{restaurant.name}</h1>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
              {restaurant.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={14} /> {restaurant.address}
                </span>
              )}
              {restaurant.phone && (
                <a href={`tel:${restaurant.phone}`} className="inline-flex items-center gap-1 hover:text-ink">
                  <Phone size={14} /> {restaurant.phone}
                </a>
              )}
            </p>
          </header>
        )}
        <main className="rounded-2xl bg-surface p-4 shadow-card sm:p-6">{children}</main>
        <p className="mt-4 text-center text-xs text-ink-3">Powered by {APP_NAME}</p>
      </div>
    </div>
  )
}
