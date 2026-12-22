import { CheckCircle, CookingPot, ForkKnife, HourglassMedium, LockKey, MapPin, Minus, Phone, Plus, ShoppingBag, Trash, Warning, XCircle } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Dish } from '../components/Dish'
import { Button, Field, Input, Modal } from '../components/ui'
import { photoUrl } from '../lib/api'
import { APP_NAME } from '../config'
import { ApiError, request } from '../lib/api'
import { money, round2 } from '../lib/format'
import { safeStorage } from '../lib/platform'
import { calcTotals } from '../lib/tax'
import type { ModifierGroup, OrderLine, TaxClass } from '../types'

/**
 * What a guest sees on their own phone.
 *   /t/<key>  — opened by the QR code on a table: the menu, and ordering to that table
 *   /m/<code> — the restaurant's menu link: the menu, and takeout orders only
 * Prices shown here are for the guest's eyes; the server prices every order from the menu itself.
 */
interface Item {
  id: string
  name: string
  category: string
  price: number
  emoji: string
  photo?: string | null
  taxClass: TaxClass
  description: string
  modifierGroups: string[]
  allergens: string[]
  dietary: string[]
  available: boolean
  popular: boolean
}
interface PageData {
  restaurant: { name: string; address: string; phone: string; province: string }
  menu: Item[]
  groups: ModifierGroup[]
  categories?: string[]
  // table
  table?: string
  ordering?: boolean
  autoAccept?: boolean
  needs?: { code: boolean; location: boolean }
  unlocked?: boolean
  // menu link
  takeout?: boolean
  prepMin?: number
  note?: string
  /** takeout is being taken at this moment */
  open?: boolean
  closesAt?: number | null
  next?: { inDays: number; at: number; date: string } | null
  closedToday?: boolean
  /** coming days with no takeout orders (YYYY-MM-DD) */
  closedDates?: string[]
  /** set when takeout keeps to opening hours: minutes from midnight, Sunday first */
  hours?: { open: number; close: number; closed: boolean }[] | null
  today?: number
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const clock = (minute: number) => {
  const h = Math.floor((minute % 1440) / 60)
  const m = minute % 60
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'a.m.' : 'p.m.'}`
}
const dayText = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00`).toLocaleDateString('en-CA', opts)
const opensText = (p: PageData) => {
  const n = p.next
  if (!n) return ''
  const day = n.inDays === 0 ? 'today' : n.inDays === 1 ? 'tomorrow' : `on ${dayText(n.date, n.inDays > 6 ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'long' })}`
  return n.at ? ` Ordering opens ${day} at ${clock(n.at)}` : ` Ordering opens ${day}.`
}
interface Mine {
  id: string
  kind: 'table' | 'takeout'
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired'
  reason: string
  items: number
  createdAt: number
  lines: { name: string; qty: number; modifiers: string[] }[]
  number?: number
  kitchen?: 'none' | 'new' | 'preparing' | 'ready' | 'served'
  closed?: boolean
}
interface CartLine {
  key: string
  item: Item
  qty: number
  modifiers: string[]
  note: string
  unit: number
}

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong')
const errorCode = (e: unknown) => (e instanceof ApiError ? e.code : '')
const readIds = (key: string): string[] => {
  try {
    const v = JSON.parse(safeStorage.get(key) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(-6) : []
  } catch {
    return []
  }
}
/** Still worth watching: waiting for an answer, or accepted and not yet at the table. */
const live = (m: Mine) => m.status === 'pending' || (m.status === 'accepted' && !m.closed && m.kitchen !== 'served')

function whereAmI(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('This browser cannot share its location. Please order with your server.'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'Allow this page to use your location, then try again — it is only used to check you are at the restaurant.' : 'Your phone could not find its location. Try again near a window, or order with your server.')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    )
  })
}

export default function GuestOrder() {
  const [, kind, key = ''] = useLocation().pathname.split('/')
  const atTable = kind === 't'
  const api = atTable ? `public/table/${key}` : `public/menu/${key}`
  const passKey = `nl-pass-${key}`
  const idsKey = `nl-orders-${key}`

  const [page, setPage] = useState<PageData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pass, setPass] = useState(() => (atTable ? safeStorage.get(passKey) : null))
  const [cat, setCat] = useState<string | null>(null)
  const [cart, setCart] = useState<CartLine[]>([])
  const [picking, setPicking] = useState<Item | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [code, setCode] = useState('')
  const [f, setF] = useState({ name: '', phone: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [ids, setIds] = useState(() => readIds(idsKey))
  const [mine, setMine] = useState<Mine[]>([])

  const load = useCallback(
    () =>
      request<PageData>('GET', atTable && pass ? `${api}?pass=${encodeURIComponent(pass)}` : api).then(
        (x) => {
          setPage(x)
          setError(null)
          // a pass that ran out (or a table that was cleared) is forgotten: the guest is asked again when they order
          if (atTable && pass && !x.unlocked) {
            safeStorage.remove(passKey)
            setPass(null)
          }
        },
        (e) => setError(errorText(e)),
      ),
    [api, atTable, pass, passKey],
  )
  useEffect(() => {
    void load()
  }, [load])
  // takeout with opening hours: the page opens and closes by itself while it is left open
  const timed = !atTable && (!!page?.hours || !!page?.closedDates?.length)
  useEffect(() => {
    if (!timed) return
    const timer = setInterval(() => void load(), 60_000)
    return () => clearInterval(timer)
  }, [timed, load])
  useEffect(() => {
    document.title = page ? `${page.restaurant.name} — ${atTable ? `Table ${page.table}` : 'Menu'}` : 'Menu'
  }, [page, atTable])

  // follow the orders sent from this phone; the page updates by itself when the restaurant answers
  useEffect(() => {
    if (!ids.length) return
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    const check = async () => {
      const got = await Promise.all(ids.map((id) => request<Mine>('GET', `public/order/${id}`).catch(() => null)))
      if (stop) return
      const list = got.filter((x): x is Mine => x !== null)
      setMine(list)
      if (list.some(live)) timer = setTimeout(check, 5000)
    }
    void check()
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [ids])

  // the restaurant's own order of categories; one with nothing in it is left out
  const categories = useMemo(() => {
    const used = new Set((page?.menu ?? []).map((m) => m.category))
    return [...(page?.categories ?? []).filter((c) => used.has(c)), ...[...used].filter((c) => !(page?.categories ?? []).includes(c))]
  }, [page])
  const shown = useMemo(() => (page?.menu ?? []).filter((m) => !cat || m.category === cat), [page, cat])
  const lines: OrderLine[] = cart.map((c) => ({ id: c.key, itemId: c.item.id, name: c.item.name, emoji: c.item.emoji, unitPrice: c.unit, qty: c.qty, modifiers: c.modifiers, note: c.note, taxClass: c.item.taxClass, station: 'Grill', sent: false }))
  const totals = calcTotals(lines, null, page?.restaurant.province ?? 'ON')
  const count = cart.reduce((n, c) => n + c.qty, 0)
  const inCart = (id: string) => cart.reduce((n, c) => n + (c.item.id === id ? c.qty : 0), 0)

  const add = (item: Item, modifiers: string[], note: string, qty: number, unit: number) =>
    setCart((list) => {
      const same = list.find((c) => c.item.id === item.id && c.note === note && c.modifiers.join('|') === modifiers.join('|'))
      if (same) return list.map((c) => (c === same ? { ...c, qty: Math.min(20, c.qty + qty) } : c))
      return [...list, { key: `${item.id}-${list.length}-${modifiers.join('|')}-${note}`, item, qty, modifiers, note, unit }]
    })
  const step = (k: string, by: number) => setCart((list) => list.flatMap((c) => (c.key !== k ? [c] : c.qty + by <= 0 ? [] : [{ ...c, qty: Math.min(20, c.qty + by) }])))
  const tap = (item: Item) => {
    if (!item.available) return
    if (item.modifierGroups.length) setPicking(item)
    else add(item, [], '', 1, item.price)
  }

  const canOrder = !!page && (atTable ? !!page.ordering : !!page.takeout && page.open !== false)

  const send = async (withPass: string | null) => {
    setBusy(true)
    setFormError(null)
    try {
      const body = { lines: cart.map((c) => ({ itemId: c.item.id, qty: c.qty, modifiers: c.modifiers, note: c.note })), name: f.name.trim(), note: f.note.trim() }
      const x = await request<Mine>('POST', `${api}/orders`, atTable ? { ...body, pass: withPass } : { ...body, phone: f.phone.trim() })
      const next = [...ids.filter((i) => i !== x.id), x.id].slice(-6)
      safeStorage.set(idsKey, JSON.stringify(next))
      setMine((m) => [...m, x])
      setIds(next)
      setCart([])
      setCartOpen(false)
      setUnlocking(false)
      setF((v) => ({ ...v, note: '' }))
    } catch (e) {
      if (errorCode(e) === 'pass') {
        // the pass ran out, or the table was cleared since: ask for today's code again
        safeStorage.remove(passKey)
        setPass(null)
        setCartOpen(false)
        setUnlocking(true)
        setFormError(null)
      } else {
        setFormError(errorText(e))
        if (errorCode(e) === 'unavailable' || errorCode(e) === 'closed') void load()
      }
    } finally {
      setBusy(false)
    }
  }

  const unlock = async () => {
    if (!page?.needs) return
    setBusy(true)
    setFormError(null)
    try {
      const here = page.needs.location ? await whereAmI() : {}
      const x = await request<{ pass: string }>('POST', `${api}/unlock`, { code: code.trim(), ...here })
      safeStorage.set(passKey, x.pass)
      setPass(x.pass)
      setCode('')
      setBusy(false)
      if (cart.length) await send(x.pass)
      else setUnlocking(false)
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Something went wrong')
      setBusy(false)
    }
  }

  const place = (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || !cart.length) return
    if (!atTable) return void send(null)
    if (pass) return void send(pass)
    setFormError(null)
    // nothing to prove: the phone is let in without a question
    if (!page?.needs?.code && !page?.needs?.location) return void unlock()
    setCartOpen(false)
    setUnlocking(true)
  }

  const takeBack = async (m: Mine) => {
    if (!window.confirm('Cancel this order?')) return
    try {
      const x = await request<Mine>('POST', `public/order/${m.id}`, {})
      setMine((list) => list.map((y) => (y.id === x.id ? x : y)))
    } catch {
      // the restaurant answered in the meantime: show what they decided
      setIds((v) => [...v])
    }
  }
  const forget = (id: string) => {
    const next = ids.filter((i) => i !== id)
    safeStorage.set(idsKey, JSON.stringify(next))
    setIds(next)
    setMine((m) => m.filter((x) => x.id !== id))
  }

  if (error && !page)
    return (
      <div className="flex h-full items-center justify-center bg-bg p-6 text-center">
        <div>
          <XCircle size={44} className="mx-auto text-ink-3" />
          <p className="mt-3 font-semibold">{error}</p>
          <p className="mt-1 text-sm text-ink-2">{atTable ? 'Please order with your server.' : 'Please contact the restaurant directly.'}</p>
        </div>
      </div>
    )
  if (!page)
    return (
      <div role="status" aria-label="Loading" className="h-full space-y-3 bg-bg p-4">
        <div className="h-16 animate-pulse rounded-xl bg-surface-3/60" />
        <div className="h-72 animate-pulse rounded-xl bg-surface-3/40" />
      </div>
    )

  const r = page.restaurant
  return (
    <div className="h-full overflow-y-auto bg-bg">
      <div className="mx-auto w-full max-w-[640px] px-3 pt-5 pb-32">
        <header className="px-1">
          <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">
            {atTable ? <ForkKnife size={15} weight="fill" /> : <ShoppingBag size={15} weight="fill" />}
            {atTable ? `Table ${page.table}` : canOrder ? 'Menu · order for pickup' : 'Menu'}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{r.name}</h1>
          {!atTable && (
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
              {r.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={14} /> {r.address}
                </span>
              )}
              {r.phone && (
                <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1 hover:text-ink">
                  <Phone size={14} /> {r.phone}
                </a>
              )}
            </p>
          )}
        </header>

        {mine.length > 0 && (
          <section aria-label="Your orders" className="mt-4 space-y-2">
            {[...mine].reverse().map((m) => (
              <Status key={m.id} m={m} table={atTable} prepMin={page.prepMin} onCancel={() => void takeBack(m)} onForget={() => forget(m.id)} />
            ))}
          </section>
        )}

        {!canOrder && (
          <p className="mt-4 flex gap-2 rounded-xl bg-warn-soft px-3.5 py-3 text-[13px] font-medium text-warn">
            <Warning size={16} weight="fill" className="mt-0.5 shrink-0" />
            {atTable ? 'Ordering from the table is switched off right now — please order with your server. You can still look through the menu.' : `Online ordering is closed ${page.closedToday ? 'today' : 'right now'}.${opensText(page)} You can look through the menu${r.phone ? ` or call ${r.phone}` : ''}.`}
          </p>
        )}
        {!atTable && canOrder && page.closesAt != null && <p className="mt-4 px-1 text-[13px] text-ink-2">Taking orders for pickup until {page.closesAt === 0 ? 'midnight' : clock(page.closesAt)}.</p>}
        {!atTable && page.hours && (
          <details className="mt-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[13px]">
            <summary className="cursor-pointer font-semibold text-ink-2">Online ordering hours</summary>
            <ul className="mt-2 space-y-1">
              {page.hours.map((h, i) => (
                <li key={i} className={clsx('flex justify-between gap-4', i === page.today ? 'font-semibold text-ink' : 'text-ink-2')}>
                  <span>{DAYS[i]}</span>
                  <span className="tnum">{h.closed ? 'Closed' : `${clock(h.open)} – ${h.close % 1440 === 0 ? 'midnight' : clock(h.close)}`}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {!atTable && !!page.closedDates?.length && (
          <p className="mt-2 px-1 text-xs text-ink-3">No online orders on {page.closedDates.map((d) => dayText(d, { weekday: 'short', month: 'short', day: 'numeric' })).join(' · ')}.</p>
        )}
        {!atTable && page.takeout && page.note && <p className="mt-4 rounded-xl bg-brand-soft px-3.5 py-3 text-[13px] text-brand">{page.note}</p>}

        <nav aria-label="Menu sections" className="no-scrollbar sticky top-0 z-10 -mx-3 mt-4 flex gap-1.5 overflow-x-auto bg-bg px-3 py-2">
          {[null, ...categories].map((c) => (
            <button
              key={c ?? 'all'}
              aria-pressed={cat === c}
              onClick={() => setCat(c)}
              className={clsx('h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors', cat === c ? 'bg-brand text-on-brand' : 'bg-surface text-ink-2 shadow-[0_0_0_1px_var(--border)] hover:text-ink')}
            >
              {c ?? 'All'}
            </button>
          ))}
        </nav>

        {(cat ? [cat] : categories).map((c) => (
          <section key={c} className="mt-3">
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-ink-2">{c}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface shadow-card">
              {shown
                .filter((m) => m.category === c)
                .map((m) => {
                  const n = inCart(m.id)
                  return (
                    <li key={m.id}>
                      <button
                        disabled={!m.available || !canOrder}
                        onClick={() => tap(m)}
                        className={clsx('flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors', m.available && canOrder && 'hover:bg-surface-2', !m.available && 'opacity-50')}
                      >
                        <Dish item={m} className={clsx('rounded-xl text-xl', m.photo ? 'h-20 w-20' : 'h-11 w-11 bg-surface-2')} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="text-[15px] leading-snug font-semibold">{m.name}</span>
                            <span className="tnum shrink-0 text-[15px] font-semibold">{money(m.price)}</span>
                          </span>
                          {m.description && <span className="mt-0.5 line-clamp-2 block text-[13px] text-ink-2">{m.description}</span>}
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-3">
                            {!m.available && <b className="text-bad">Sold out</b>}
                            {m.popular && m.available && <span className="font-semibold text-brand">Popular</span>}
                            {m.dietary.length > 0 && <span>{m.dietary.join(' · ')}</span>}
                            {m.allergens.length > 0 && <span>Contains {m.allergens.join(', ').toLowerCase()}</span>}
                          </span>
                        </span>
                        {canOrder && m.available && (
                          <span className={clsx('tnum mt-1 flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full px-2 text-sm font-semibold', n ? 'bg-brand text-on-brand' : 'bg-brand-soft text-brand')}>{n || <Plus size={16} weight="bold" />}</span>
                        )}
                      </button>
                    </li>
                  )
                })}
            </ul>
          </section>
        ))}
        {page.menu.length === 0 && <p className="mt-10 text-center text-sm text-ink-2">The menu is being updated — please check back shortly.</p>}

        <p className="mt-6 text-center text-xs text-ink-3">
          Prices are before tax. {atTable ? 'You pay at the table or the till as usual.' : canOrder ? 'You pay when you pick up.' : ''} · Powered by {APP_NAME}
        </p>
      </div>

      {canOrder && count > 0 && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 px-3 pt-3 backdrop-blur">
          <Button
            variant="primary"
            size="xl"
            className="mx-auto mb-3 flex w-full max-w-[616px] justify-between"
            onClick={() => {
              setFormError(null)
              setCartOpen(true)
            }}
          >
            <span className="inline-flex items-center gap-2">
              <span className="tnum flex h-7 min-w-7 items-center justify-center rounded-full bg-white/20 px-2 text-sm">{count}</span>
              View order
            </span>
            <span className="tnum">{money(totals.subtotal)}</span>
          </Button>
        </div>
      )}

      {picking && <Options item={picking} groups={page.groups} onAdd={add} onClose={() => setPicking(null)} />}

      <Modal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title={atTable ? `Your order · Table ${page.table}` : 'Your pickup order'}
        sub={atTable ? (page.autoAccept ? 'It goes straight to the kitchen.' : 'The restaurant confirms it, then it goes to the kitchen.') : `Ready in about ${page.prepMin} minutes once the restaurant accepts it. Pay when you pick up.`}
        width={520}
      >
        <form onSubmit={place}>
          <ul className="divide-y divide-line">
            {cart.map((c) => (
              <li key={c.key} className="flex items-start gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{c.item.name}</span>
                  {c.modifiers.length > 0 && <span className="block text-[13px] text-ink-2">{c.modifiers.join(', ')}</span>}
                  {c.note && <span className="block text-[13px] text-warn">“{c.note}”</span>}
                  <span className="tnum text-[13px] text-ink-2">{money(c.unit * c.qty)}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 rounded-lg bg-surface-2 p-1">
                  <button type="button" aria-label={c.qty === 1 ? `Remove ${c.item.name}` : `One less ${c.item.name}`} onClick={() => step(c.key, -1)} className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-3">
                    {c.qty === 1 ? <Trash size={16} className="text-bad" /> : <Minus size={16} />}
                  </button>
                  <span className="tnum w-6 text-center text-sm font-semibold">{c.qty}</span>
                  <button type="button" aria-label={`One more ${c.item.name}`} onClick={() => step(c.key, 1)} className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-3">
                    <Plus size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 rounded-xl bg-surface-2 px-3.5 py-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-2">Subtotal</dt>
              <dd className="tnum">{money(totals.subtotal)}</dd>
            </div>
            {totals.taxes.map((t) => (
              <div key={t.name} className="flex justify-between">
                <dt className="text-ink-2">{t.name}</dt>
                <dd className="tnum">{money(t.amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-line pt-1.5 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tnum">{money(totals.total)}</dd>
            </div>
          </dl>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label={atTable ? 'Your name (optional)' : 'Your name'}>
              <Input required={!atTable} maxLength={40} autoComplete="given-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            {!atTable && (
              <Field label="Phone">
                <Input required type="tel" maxLength={30} autoComplete="tel" placeholder="(416) 555-0100" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
              </Field>
            )}
            <Field label="Note for the kitchen (optional)" className={atTable ? '' : 'sm:col-span-2'}>
              <Input maxLength={200} placeholder="Allergies, no onions…" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
            </Field>
          </div>
          {formError && (
            <p role="alert" className="mt-3 text-sm font-medium text-bad">
              {formError}
            </p>
          )}
          <Button type="submit" variant="primary" size="xl" className="mt-4 w-full" disabled={busy || !cart.length}>
            {busy ? 'Sending…' : atTable ? 'Send order to the kitchen' : 'Place pickup order'}
          </Button>
        </form>
      </Modal>

      <Modal open={unlocking} onClose={() => setUnlocking(false)} title="One quick check" sub="This makes sure orders for this table come from the people sitting at it." width={420}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void unlock()
          }}
        >
          {page.needs?.code && (
            <Field label="Today's code" hint="Your server will tell you. It changes every day.">
              <Input autoFocus required inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="tnum !h-14 text-center !text-2xl tracking-[0.5em]" placeholder="••••" />
            </Field>
          )}
          {page.needs?.location && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-[13px] text-ink-2">
              <MapPin size={16} className="mt-0.5 shrink-0" />
              Your phone will ask to share its location. It is used once, to check you are at the restaurant, and is not kept.
            </p>
          )}
          {formError && (
            <p role="alert" className="mt-3 text-sm font-medium text-bad">
              {formError}
            </p>
          )}
          <Button type="submit" variant="primary" size="xl" className="mt-4 w-full" disabled={busy || (!!page.needs?.code && code.length < 4)}>
            <LockKey size={18} weight="fill" /> {busy ? 'Checking…' : cart.length ? 'Confirm and send order' : 'Continue'}
          </Button>
        </form>
      </Modal>
    </div>
  )
}

function Status({ m, table, prepMin, onCancel, onForget }: { m: Mine; table: boolean; prepMin?: number; onCancel: () => void; onForget: () => void }) {
  const done = m.status === 'accepted'
  const bad = m.status === 'rejected' || m.status === 'cancelled' || m.status === 'expired'
  const finished = m.kitchen === 'served' || !!m.closed
  const Icon = bad ? XCircle : !done ? HourglassMedium : m.kitchen === 'ready' || finished ? CheckCircle : CookingPot
  const title =
    m.status === 'pending'
      ? 'Sent — waiting for the restaurant'
      : m.status === 'rejected'
        ? 'The restaurant could not take this order'
        : m.status === 'cancelled'
          ? 'Order cancelled'
          : m.status === 'expired'
            ? 'Nobody answered this order'
            : finished
              ? table ? 'Served — enjoy' : 'Picked up — thank you'
              : m.kitchen === 'ready'
                ? table ? 'Ready — on its way to your table' : 'Ready for pickup'
                : m.kitchen === 'preparing'
                  ? 'Being prepared'
                  : 'Accepted — in the kitchen'
  const sub =
    m.status === 'pending'
      ? 'This page updates by itself. Nothing is cooked until they accept.'
      : m.status === 'rejected'
        ? m.reason || 'Please speak to the team.'
        : m.status === 'expired'
          ? 'Please order with the team directly.'
          : done && !table && !finished && m.kitchen !== 'ready' && prepMin
            ? `About ${prepMin} minutes. Pay when you pick up.`
            : ''
  return (
    <div className={clsx('rounded-2xl px-3.5 py-3', bad ? 'bg-bad-soft' : done ? 'bg-good-soft' : 'bg-warn-soft')}>
      <div className="flex items-start gap-2.5">
        <Icon size={22} weight="fill" className={clsx('mt-0.5 shrink-0', bad ? 'text-bad' : done ? 'text-good' : 'text-warn')} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {title}
            {m.number ? <span className="tnum font-medium text-ink-2"> · #{m.number}</span> : null}
          </p>
          {sub && <p className="text-[13px] text-ink-2">{sub}</p>}
          <p className="mt-0.5 text-[13px] text-ink-2">{m.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}</p>
        </div>
        {m.status === 'pending' ? (
          <button onClick={onCancel} className="h-8 shrink-0 text-[13px] font-semibold text-bad hover:underline">
            Cancel
          </button>
        ) : (
          !live(m) && (
            <button onClick={onForget} className="h-8 shrink-0 text-[13px] font-semibold text-ink-2 hover:underline">
              Hide
            </button>
          )
        )}
      </div>
    </div>
  )
}

function Options({ item, groups: all, onAdd, onClose }: { item: Item; groups: ModifierGroup[]; onAdd: (item: Item, modifiers: string[], note: string, qty: number, unit: number) => void; onClose: () => void }) {
  const groups = all.filter((g) => item.modifierGroups.includes(g.id))
  const [sel, setSel] = useState<Record<string, string[]>>(() => Object.fromEntries(groups.map((g) => [g.id, g.required ? [g.options[0].name] : []])))
  const [qty, setQty] = useState(1)
  const [note, setNote] = useState('')
  const toggle = (g: ModifierGroup, name: string) =>
    setSel((s) => {
      const cur = s[g.id]
      if (g.multi) return { ...s, [g.id]: cur.includes(name) ? cur.filter((n) => n !== name) : [...cur, name] }
      return { ...s, [g.id]: cur.includes(name) && !g.required ? [] : [name] }
    })
  const unit = round2(item.price + groups.reduce((sum, g) => sum + g.options.filter((o) => sel[g.id].includes(o.name)).reduce((a, o) => a + o.price, 0), 0))
  return (
    <Modal
      open
      onClose={onClose}
      title={item.name}
      sub={item.description}
      width={500}
      footer={
        <>
          <span className="mr-auto flex items-center gap-1 rounded-lg bg-surface-2 p-1">
            <button aria-label="One less" onClick={() => setQty((v) => Math.max(1, v - 1))} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-surface-3">
              <Minus size={16} />
            </button>
            <span className="tnum w-6 text-center font-semibold">{qty}</span>
            <button aria-label="One more" onClick={() => setQty((v) => Math.min(20, v + 1))} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-surface-3">
              <Plus size={16} />
            </button>
          </span>
          <Button
            variant="primary"
            size="lg"
            className="min-w-0 flex-1 sm:flex-none"
            onClick={() => {
              onAdd(item, groups.flatMap((g) => sel[g.id]), note.trim(), qty, unit)
              onClose()
            }}
          >
            Add · <span className="tnum">{money(unit * qty)}</span>
          </Button>
        </>
      }
    >
      {item.photo && <img src={photoUrl(item.photo)} alt={item.name} className="mb-4 aspect-[4/3] w-full rounded-xl bg-surface-2 object-cover" />}
      {item.allergens.length > 0 && (
        <p className="mb-4 flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">
          <Warning size={16} weight="fill" className="mt-0.5 shrink-0" />
          <span>
            <b>Contains:</b> {item.allergens.join(', ')}
          </span>
        </p>
      )}
      {groups.map((g) => (
        <fieldset key={g.id} className="mb-5">
          <legend className="mb-2 flex w-full items-center justify-between text-sm font-semibold">
            {g.name}
            <span className="text-xs font-medium text-ink-3">{g.required ? 'Required' : g.multi ? 'Choose any' : 'Optional'}</span>
          </legend>
          <div className="grid grid-cols-2 gap-1.5">
            {g.options.map((o) => {
              const on = sel[g.id].includes(o.name)
              return (
                <button key={o.name} type="button" aria-pressed={on} onClick={() => toggle(g, o.name)} className={clsx('flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors', on ? 'bg-brand text-on-brand' : 'bg-surface-2 hover:bg-surface-3')}>
                  <span>{o.name}</span>
                  {o.price > 0 && <span className="tnum shrink-0 text-xs opacity-80">+{money(o.price)}</span>}
                </button>
              )
            })}
          </div>
        </fieldset>
      ))}
      <Field label="Note (optional)">
        <Input maxLength={120} placeholder="No onions, sauce on the side…" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  )
}
