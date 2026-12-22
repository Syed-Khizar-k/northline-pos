import { ArrowSquareOut, ArrowsClockwise, Check, Copy, ForkKnife, MapPin, Printer, QrCode, ShoppingBag, X } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { can } from '../config'
import { confirm } from '../lib/confirm'
import { fmtDate, fmtTime, money } from '../lib/format'
import { useNow } from '../lib/hooks'
import { WEEKDAYS } from '../lib/payroll'
import { printQrCards, qrSvg } from '../lib/qr'
import { copyText, isLocalAddress, menuLink, tableLink } from '../lib/share'
import { calcTotals, taxCode } from '../lib/tax'
import { useCurrentUser, useStore } from '../store'
import type { Ordering, WebOrder } from '../types'
import { Badge, Button, Card, Field, Input, Select, Switch } from './ui'

const localDay = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const mins = (v: string) => {
  const [h, m] = v.split(':').map(Number)
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null
}

/** Today's code for table ordering, in the top bar, so whoever is on the floor can tell a guest. */
export function TableCodeChip() {
  const code = useStore((s) => s.tableCode)
  const floor = useStore((s) => s.me?.screens.some((x) => x === 'pos' || x === 'tables' || x === 'orders')) ?? false
  if (!code || !floor) return null
  return (
    <span title="Guests type this code once before ordering from their table's QR code. It changes every day at midnight." className="mr-1 hidden h-8 items-center gap-1.5 rounded-md bg-brand-soft px-2 text-xs font-semibold text-brand sm:inline-flex">
      <QrCode size={15} weight="bold" /> Table code <span className="tnum text-sm tracking-widest">{code}</span>
    </span>
  )
}

/** Orders guests sent from their phones that nobody has answered yet. Shown at the top of the Orders screen. */
export function WaitingOrders() {
  const list = useStore((s) => s.webOrders)
  const province = useStore((s) => taxCode(s.settings))
  const code = useStore((s) => s.tableCode)
  const { answerWebOrder, toast } = useStore.getState()
  const [busy, setBusy] = useState<string | null>(null)
  const now = useNow(30000)
  if (!list.length) return null

  const answer = async (w: WebOrder, action: 'accept' | 'reject') => {
    const who = w.kind === 'table' ? `Table ${w.tableId}` : w.name
    if (action === 'reject' && !(await confirm({ title: `Reject the order from ${who}?`, body: 'The guest sees on their phone that the restaurant could not take it. Nothing is sent to the kitchen.', confirmLabel: 'Reject order', danger: true }))) return
    setBusy(w.id)
    const ok = await answerWebOrder(w.id, action)
    setBusy(null)
    if (ok) toast(action === 'accept' ? `${who} — accepted and sent to the kitchen` : `${who} — order rejected`, action === 'accept' ? 'success' : 'info')
  }

  return (
    <Card className="mb-4 !border-warn/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">
          Waiting for your answer <span className="tnum text-ink-2">· {list.length}</span>
        </h2>
        {code && (
          <span className="text-[13px] text-ink-2">
            Today's table code <b className="tnum tracking-widest text-ink">{code}</b>
          </span>
        )}
      </div>
      <p className="mt-0.5 text-[13px] text-ink-2">Sent by guests from their own phones. Nothing is cooked until you accept. Check that a table order really comes from that table.</p>
      <ul className="mt-3 grid gap-2 lg:grid-cols-2">
        {list.map((w) => {
          const total = calcTotals(w.lines, null, province).total
          const mins = Math.max(0, Math.floor((now - w.createdAt) / 60000))
          return (
            <li key={w.id} className="rounded-xl bg-surface-2 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                    {w.kind === 'table' ? <ForkKnife size={16} className="text-ink-2" /> : <ShoppingBag size={16} className="text-ink-2" />}
                    {w.kind === 'table' ? `Table ${w.tableId}` : 'Takeout'}
                    <Badge tone={w.kind === 'table' ? 'info' : 'neutral'}>{w.kind === 'table' ? 'QR code' : 'Menu link'}</Badge>
                    {mins >= 5 && <Badge tone="warn">{mins} min</Badge>}
                  </p>
                  <p className="text-[13px] text-ink-2">
                    {[w.name, w.phone, fmtTime(w.createdAt)].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <span className="tnum shrink-0 text-sm font-semibold">{money(total)}</span>
              </div>
              <ul className="mt-2 space-y-0.5 text-[13px]">
                {w.lines.map((l) => (
                  <li key={l.id}>
                    <b className="tnum">{l.qty} ×</b> {l.name}
                    {l.modifiers.length > 0 && <span className="text-ink-2"> · {l.modifiers.join(', ')}</span>}
                    {l.note && <span className="font-medium text-warn"> · “{l.note}”</span>}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <Button variant="primary" className="flex-1" disabled={busy === w.id} onClick={() => void answer(w, 'accept')}>
                  <Check size={16} weight="bold" /> Accept
                </Button>
                <Button variant="danger" disabled={busy === w.id} onClick={() => void answer(w, 'reject')}>
                  <X size={16} weight="bold" /> Reject
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

/** The QR Codes screen: the code for every table, the checks that stop a photo of one being used, and the menu link. */
export function GuestOrderingSettings() {
  const o = useStore((s) => s.settings.ordering)
  const tables = useStore((s) => s.tables)
  const name = useStore((s) => s.settings.restaurantName)
  const orderCode = useStore((s) => s.orderCode)
  const code = useStore((s) => s.tableCode)
  const user = useCurrentUser()
  const { updateSettings, newTableCode, newMenuLink, newTableQr, toast } = useStore.getState()
  const [locating, setLocating] = useState(false)
  const editable = can(user?.role, 'manageSettings')
  const set = (p: Partial<Ordering>) => updateSettings({ ordering: { ...useStore.getState().settings.ordering, ...p } })
  const [closeDay, setCloseDay] = useState('')
  const todayKey = localDay()
  const closeTheDay = () => {
    // days already gone are dropped as new ones are added
    set({ closedDates: [...o.closedDates.filter((d) => d >= todayKey), closeDay].sort() })
    setCloseDay('')
  }
  const setHours = (i: number, p: Partial<Ordering['hours'][number]>) => {
    const next = { ...o.hours[i], ...p }
    const hours = o.hours.map((h, j) => (j === i ? next : h))
    if (next.open === next.close % 1440 && !next.closed) return toast('Opening and closing time cannot be the same', 'error')
    if (o.takeout && hours.every((h) => h.closed)) return toast('Keep at least one day open, or switch takeout orders off', 'error')
    set({ hours })
  }
  const link = menuLink(orderCode)
  const local = isLocalAddress()
  const withQr = useMemo(() => tables.filter((t) => t.qr), [tables])

  const print = () => {
    if (!printQrCards(name, withQr.map((t) => ({ title: `Table ${t.name}`, sub: 'Scan to see the menu and order', link: tableLink(t.qr!) })))) toast('Allow pop-ups for this page to print the codes', 'error')
  }
  const useHere = () => {
    if (!('geolocation' in navigator)) return toast('This browser cannot read its location', 'error')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false)
        set({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 })
        toast(`Location saved (accurate to about ${Math.round(p.coords.accuracy)} m)`)
      },
      () => {
        setLocating(false)
        toast('Could not read the location — allow it for this page and try again', 'error')
      },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }
  const replaceCode = async () => {
    if (!(await confirm({ title: "Change today's code now?", body: 'Use this if someone outside the restaurant has the code. Guests already ordering keep going; anyone new needs the new code.', confirmLabel: 'Change code' }))) return
    if (await newTableCode()) toast("Today's code changed")
  }
  const replaceLink = async () => {
    if (!(await confirm({ title: 'Make a new menu link?', body: 'The current link stops working at once, wherever it has been shared. Table QR codes are not affected.', confirmLabel: 'Make new link', danger: true }))) return
    if (await newMenuLink()) toast('New menu link made')
  }
  const replaceQr = async (id: string) => {
    if (!(await confirm({ title: `Make a new QR code for table ${id}?`, body: 'The code printed for this table stops working, and you have to print and place the new one. Other tables are not affected.', confirmLabel: 'Make new code', danger: true }))) return
    if (await newTableQr(id)) toast(`Table ${id} has a new QR code — print it`)
  }

  return (
    <>
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">QR codes on the tables</h3>
            <p className="mt-0.5 text-[13px] text-ink-2">Guests scan the code on their table, see the menu and order from their own phone. Each table's code is printed once and never changes; the checks below are what stop a photo of it being used from somewhere else or on another day.</p>
          </div>
          {editable && <Switch checked={o.qr} onChange={(v) => set({ qr: v })} label="Ordering from table QR codes" />}
        </div>
        {!o.qr && (
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] font-medium text-warn">
            Ordering from the tables is switched off — a guest who scans a code can only look at the menu.
            {editable && <button className="font-semibold underline" onClick={() => set({ qr: true })}>Switch it on</button>}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={print} disabled={!withQr.length}>
            <Printer size={16} /> Print all {withQr.length} codes
          </Button>
          {o.qr && o.requireCode && code && (
            <span className="ml-auto inline-flex items-center gap-2 text-[13px] text-ink-2">
              Today's code <b className="tnum rounded-md bg-brand-soft px-2 py-1 text-base tracking-widest text-brand">{code}</b>
              {editable && (
                <button onClick={replaceCode} className="inline-flex h-8 items-center gap-1 font-semibold text-ink-2 hover:text-ink" title="Change today's code now">
                  <ArrowsClockwise size={15} /> New
                </button>
              )}
            </span>
          )}
        </div>
        {local && <p className="mt-2 text-xs text-warn">This address only works on this computer or network. Print the codes after the system is running on its public web address — the address is part of each code.</p>}

        {editable && (
          <div className="mt-5 space-y-4 border-t border-line pt-4">
            <Row label="Ask for today's code" sub="Four digits that change by themselves every midnight. Your team tells the guest (it shows at the top of the till). A photo taken yesterday is useless today.">
              <Switch checked={o.requireCode} onChange={(v) => set({ requireCode: v })} label="Ask for today's code" />
            </Row>
            <Row
              label="Check the guest is at the restaurant"
              sub={
                o.lat == null
                  ? "Uses the phone's location. Save the restaurant's location first — do it on a device that is inside the restaurant."
                  : `The phone must be within ${o.radiusM} m of the saved location (${o.lat.toFixed(4)}, ${o.lng!.toFixed(4)}). Stops ordering from home.`
              }
            >
              <Switch checked={o.requireLocation} onChange={(v) => (v && o.lat == null ? toast("Save the restaurant's location first", 'error') : set({ requireLocation: v }))} label="Check the guest is at the restaurant" />
            </Row>
            <div className="flex flex-wrap items-end gap-3 pl-0 sm:pl-1">
              <Button size="sm" onClick={useHere} disabled={locating}>
                <MapPin size={15} /> {locating ? 'Finding…' : o.lat == null ? "Save this device's location as the restaurant" : 'Update to where this device is now'}
              </Button>
              <Field label="Allowed distance" className="w-40">
                <Select value={o.radiusM} onChange={(e) => set({ radiusM: Number(e.target.value) })}>
                  {[50, 100, 150, 250, 500].map((n) => (
                    <option key={n} value={n}>
                      {n} metres
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Row label="Send table orders straight to the kitchen" sub="Off: someone accepts each order on the Orders screen first — the last check that it really comes from that table. On: faster, but relies on the checks above.">
              <Switch checked={o.autoAccept} onChange={(v) => set({ autoAccept: v })} label="Send table orders straight to the kitchen" />
            </Row>
            <Field label="A phone stays unlocked for" hint="After this, or as soon as the table is paid and cleared, the guest is asked again." className="max-w-56">
              <Select value={o.passHours} onChange={(e) => set({ passHours: Number(e.target.value) })}>
                {[1, 2, 3, 4, 6, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'hour' : 'hours'}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">Each table's code</h3>
            <p className="mt-0.5 text-[13px] text-ink-2">Each code belongs to one table and stays the same. Print one, or replace it only if its print is lost or is being misused. A table added on the Floor Plan gets its code here by itself.</p>
          </div>
          <Button variant="primary" onClick={print} disabled={!withQr.length}>
            <Printer size={16} /> Print all {withQr.length} codes
          </Button>
        </div>
        {withQr.length === 0 ? (
          <p className="mt-4 text-[13px] text-ink-2">There are no tables yet. Add them on the Floor Plan and their codes appear here.</p>
        ) : (
          <div className="mt-4">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {withQr.map((t) => (
            <li key={t.id} className="rounded-xl border border-line p-3 text-center">
              <p className="text-sm font-semibold">Table {t.name}</p>
              <p className="text-xs text-ink-3">{t.zone}</p>
              <div className="mx-auto my-2 w-full max-w-[170px] rounded-lg bg-white p-1" dangerouslySetInnerHTML={{ __html: qrSvg(tableLink(t.qr!)) }} />
              <div className="flex justify-center gap-3 text-[13px] font-semibold">
                <button className="text-brand hover:underline" onClick={() => !printQrCards(name, [{ title: `Table ${t.name}`, sub: 'Scan to see the menu and order', link: tableLink(t.qr!) }]) && toast('Allow pop-ups for this page to print', 'error')}>
                  Print
                </button>
                <button className="text-ink-2 hover:underline" onClick={() => window.open(tableLink(t.qr!), '_blank', 'noopener')}>
                  Open
                </button>
                {editable && (
                  <button className="text-bad hover:underline" onClick={() => void replaceQr(t.id)}>
                    Replace
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">Menu link &amp; takeout orders</h3>
            <p className="mt-0.5 text-[13px] text-ink-2">A link you can share anywhere — website, Instagram, Google profile. Anyone can look at the menu. With ordering on, they can place a takeout order and pay at pickup. It can never send an order to a table.</p>
          </div>
          {editable && <Switch checked={o.takeout} onChange={(v) => set({ takeout: v })} label="Takeout orders from the menu link" />}
        </div>
        {!o.takeout && (
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] font-medium text-warn">
            Takeout orders are switched off — the link only shows the menu.
            {editable && <button className="font-semibold underline" onClick={() => set({ takeout: true })}>Switch it on</button>}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Menu link" className="tnum min-w-0 flex-1 basis-64 !bg-surface-2 text-[13px]" />
          <Button onClick={async () => toast((await copyText(link)) ? 'Menu link copied' : 'Select the link and copy it by hand', 'info')}>
            <Copy size={16} /> Copy
          </Button>
          <Button onClick={() => window.open(link, '_blank', 'noopener')}>
            <ArrowSquareOut size={16} /> Open
          </Button>
        </div>
        {editable && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Usual time until pickup" hint="Shown to the guest when they order.">
              <Select value={o.prepMin} onChange={(e) => set({ prepMin: Number(e.target.value) })}>
                {[10, 15, 20, 25, 30, 40, 45, 60].map((n) => (
                  <option key={n} value={n}>
                    {n} minutes
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Message on the menu page (optional)">
              <Input maxLength={300} defaultValue={o.note} onBlur={(e) => e.target.value.trim() !== o.note && set({ note: e.target.value.trim() })} placeholder="Pickup at the side door…" />
            </Field>
            <button onClick={replaceLink} className="inline-flex h-9 items-center gap-1.5 justify-self-start text-[13px] font-semibold text-ink-2 hover:text-ink">
              <ArrowsClockwise size={15} /> Make a new link
            </button>
          </div>
        )}
        {editable && (
          <div className="mt-4 border-t border-line pt-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h4 className="text-sm font-semibold">Takeout opening hours</h4>
                <p className="mt-0.5 text-[13px] text-ink-2">
                  {o.limitHours ? 'Orders are taken only between these times. Outside them the menu stays visible and the page says when ordering opens.' : 'Off: orders are taken at any time while takeout is switched on.'}
                </p>
              </div>
              <Switch checked={o.limitHours} onChange={(v) => set({ limitHours: v })} label="Take takeout orders only during set hours" />
            </div>
            {o.limitHours && (
              <>
                <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
                  {o.hours.map((h, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                      <span className="w-24 shrink-0 text-sm font-medium">{WEEKDAYS[i]}</span>
                      <Switch checked={!h.closed} onChange={(v) => setHours(i, { closed: !v })} label={`Takeout orders on ${WEEKDAYS[i]}`} />
                      {h.closed ? (
                        <span className="text-[13px] text-ink-3">No takeout orders</span>
                      ) : (
                        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-[13px] text-ink-2">
                          <Input type="time" step={900} aria-label={`${WEEKDAYS[i]} first order`} value={hhmm(h.open)} onChange={(e) => { const m = mins(e.target.value); if (m != null) setHours(i, { open: m }) }} className="!h-9 w-[136px]" />
                          to
                          <Input type="time" step={900} aria-label={`${WEEKDAYS[i]} last order`} value={hhmm(h.close)} onChange={(e) => { const m = mins(e.target.value); if (m != null) setHours(i, { close: m }) }} className="!h-9 w-[136px]" />
                          {h.close % 1440 <= h.open && <span className="text-xs text-ink-3">{h.close % 1440 === 0 ? 'midnight' : `${WEEKDAYS[(i + 1) % 7]} morning`}</span>}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-xs text-ink-3">The second time is the last moment an order can be placed, so set it before the kitchen closes. A time after midnight runs into the next morning. Times follow the restaurant's time zone.</p>
              </>
            )}
            <h4 className="mt-5 text-sm font-semibold">Holidays and closed days</h4>
            <p className="mt-0.5 mb-2 text-[13px] text-ink-2">No takeout orders are taken on these days, whatever the hours say. The menu stays visible and the page says when ordering opens again.</p>
            <div className="flex flex-wrap items-center gap-2">
              {o.closedDates.map((d) => (
                <span key={d} className={`inline-flex h-9 items-center gap-1 rounded-lg bg-surface-2 pr-1 pl-3 text-[13px] font-medium ${d < todayKey ? 'text-ink-3 line-through' : ''}`}>
                  {fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                  <button aria-label={`Take takeout orders on ${d}`} onClick={() => set({ closedDates: o.closedDates.filter((x) => x !== d) })} className="flex h-7 w-7 items-center justify-center rounded-md text-ink-2 hover:bg-surface-3">
                    <X size={13} weight="bold" />
                  </button>
                </span>
              ))}
              <Input type="date" min={todayKey} aria-label="Day with no takeout orders" value={closeDay} onChange={(e) => setCloseDay(e.target.value)} className="w-[160px]" />
              <Button disabled={!closeDay || o.closedDates.includes(closeDay) || o.closedDates.filter((d) => d >= todayKey).length >= 60} onClick={closeTheDay}>
                Close this day
              </Button>
            </div>
          </div>
        )}
      </Card>

    </>
  )
}

function Row({ label, sub, children }: { label: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-[13px] text-ink-2">{sub}</p>
      </div>
      {children}
    </div>
  )
}
