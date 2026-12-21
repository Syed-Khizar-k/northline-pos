import { Broom, CalendarCheck, CashRegister, Clock, PencilSimple, Plus, Trash, UsersThree } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNow } from '../lib/hooks'
import { PaymentModal } from '../components/Payment'
import { Avatar, Badge, Button, Drawer, Field, Input, Modal, Page, PageHeader, Select } from '../components/ui'
import { TABLE_LINGER_MIN, ZONES, can } from '../config'
import { confirm } from '../lib/confirm'
import { fmtTime, minsSince, money, ratio } from '../lib/format'
import { useT } from '../lib/i18n'
import { orderTotals, taxCode } from '../lib/tax'
import { useStore } from '../store'
import type { Table, TableStatus } from '../types'

const STATUS: Record<TableStatus, { label: string; tone: 'neutral' | 'good' | 'warn' | 'info'; cls: string; dot: string }> = {
  available: { label: 'Available', tone: 'good', cls: 'border-ink-3/40 bg-surface', dot: 'bg-[#0aac23]' },
  occupied: { label: 'Occupied', tone: 'info', cls: 'border-info/50 bg-info-soft', dot: 'bg-[#257de0]' },
  reserved: { label: 'Reserved', tone: 'warn', cls: 'border-warn/50 bg-warn-soft', dot: 'bg-[#fbb315]' },
  dirty: { label: 'Needs bussing', tone: 'neutral', cls: 'border-dashed border-ink-3/50 bg-surface-2', dot: 'bg-ink-3' },
}

export default function Tables() {
  const t = useT()
  const nav = useNavigate()
  const now = useNow()
  const tables = useStore((s) => s.tables)
  const orders = useStore((s) => s.orders)
  const employees = useStore((s) => s.employees)
  const reservations = useStore((s) => s.reservations)
  const province = useStore((s) => taxCode(s.settings))
  const mayEdit = can(useStore((s) => s.me?.role), 'manageSettings')
  const { startTable, setTableStatus, saveTable, removeTable, toast } = useStore.getState()
  const [selId, setSelId] = useState<string | null>(null)
  /** the table being added (`isNew`) or changed */
  const [form, setForm] = useState<(Pick<Table, 'name' | 'seats' | 'zone' | 'shape'> & { isNew: boolean }) | null>(null)
  const [busy, setBusy] = useState(false)
  const [payId, setPayId] = useState<string | null>(null)

  const sel = tables.find((x) => x.id === selId) ?? null
  const selOrder = orders.find((o) => o.id === sel?.orderId)
  const selRes = sel && reservations.find((r) => r.tableId === sel.id && r.status === 'confirmed' && r.time > now - 3600000)
  const counts = (s: TableStatus) => tables.filter((x) => x.status === s).length
  const seated = tables.filter((x) => x.status === 'occupied').reduce((s, x) => s + (orders.find((o) => o.id === x.orderId)?.guests ?? 0), 0)
  const capacity = tables.reduce((s, x) => s + x.seats, 0)

  const open = (tb: Table) => {
    startTable(tb.id)
    nav('/pos')
  }
  const formName = form?.name.trim() ?? ''
  const nameTaken = !!form?.isNew && tables.some((x) => x.id.toLowerCase() === formName.toLowerCase())
  const nameOk = /^[A-Za-z0-9][A-Za-z0-9 -]{0,11}$/.test(formName)
  const seatsOk = !!form && Number.isInteger(form.seats) && form.seats >= 1 && form.seats <= 40
  const save = async () => {
    if (!form || busy || !nameOk || nameTaken || !seatsOk) return
    setBusy(true)
    const ok = await saveTable({ name: formName, seats: form.seats, zone: form.zone, shape: form.shape })
    setBusy(false)
    if (!ok) return
    toast(form.isNew ? `Table ${formName} added` : `Table ${formName} saved`)
    setForm(null)
  }
  const remove = async () => {
    if (!form) return
    const ok = await confirm({ title: `Remove table ${form.name}?`, body: 'It disappears from the floor plan. Past cheques for this table are kept.', confirmLabel: 'Remove', danger: true })
    if (!ok) return
    setBusy(true)
    const done = await removeTable(form.name)
    setBusy(false)
    if (!done) return
    toast(`Table ${form.name} removed`)
    setForm(null)
    setSelId(null)
  }

  return (
    <Page>
      <PageHeader title={t('Floor Plan')} sub={`${seated} guests seated · ${Math.round(ratio(seated, capacity) * 100)}% of ${capacity} seats`}>
        {(Object.keys(STATUS) as TableStatus[]).map((s) => (
          <span key={s} className="mr-2 inline-flex items-center gap-1.5 text-[13px] text-ink-2">
            <span className={clsx('h-2 w-2 rounded-full', STATUS[s].dot)} />
            {STATUS[s].label} <b className="tnum font-semibold text-ink">{counts(s)}</b>
          </span>
        ))}
        {mayEdit && (
          <Button variant="primary" onClick={() => setForm({ isNew: true, name: '', seats: 4, zone: 'Dining Room', shape: 'square' })}>
            <Plus size={16} weight="bold" /> Add table
          </Button>
        )}
      </PageHeader>

      <div className="space-y-3 sm:space-y-4">
        {ZONES.map((zone) => (
          <section key={zone} className="rounded-xl bg-surface p-4 shadow-card sm:p-5">
            <h2 className="mb-5 text-sm font-semibold">
              {zone} <span className="ml-1 font-normal text-ink-2">{tables.filter((x) => x.zone === zone && x.status === 'available').length} free</span>
            </h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-x-3 gap-y-10 pb-3 sm:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] sm:gap-x-4">
              {tables
                .filter((x) => x.zone === zone)
                .map((tb) => {
                  const o = orders.find((x) => x.id === tb.orderId)
                  const mins = tb.seatedAt ? minsSince(tb.seatedAt, now) : 0
                  const st = STATUS[tb.status]
                  return (
                    <button key={tb.id} onClick={() => setSelId(tb.id)} className={clsx('group relative flex items-center justify-center', tb.shape === 'rect' && 'col-span-2')}>
                      <Chairs seats={tb.seats} shape={tb.shape} />
                      <div
                        className={clsx(
                          'relative flex h-24 w-full flex-col items-center justify-center border transition-colors group-hover:border-ink-2',
                          tb.shape === 'round' ? 'max-w-24 rounded-full' : 'rounded-lg',
                          st.cls,
                          selId === tb.id && 'ring-2 ring-brand ring-offset-2 ring-offset-surface',
                        )}
                      >
                        <span className="text-lg leading-none font-semibold text-ink">{tb.name}</span>
                        {tb.status === 'occupied' && o ? (
                          <>
                            <span className="tnum mt-1 text-[13px] font-semibold text-ink">{money(orderTotals(o, province).total)}</span>
                            <span className={clsx('tnum mt-0.5 flex items-center gap-1 text-[11px] font-medium', mins > TABLE_LINGER_MIN ? 'text-bad' : 'text-ink-2')}>
                              <Clock size={11} weight="bold" /> {mins}m · {o.guests}/{tb.seats}
                            </span>
                          </>
                        ) : (
                          <span className="mt-1 flex items-center gap-1 text-xs text-ink-2">
                            <UsersThree size={12} /> {tb.seats}
                          </span>
                        )}
                        {o?.kitchen === 'ready' && (
                          <span className="absolute -top-2 right-0 rounded bg-good px-1.5 py-0.5 text-[10px] font-bold text-surface">Food up</span>
                        )}
                      </div>
                    </button>
                  )
                })}
            </div>
          </section>
        ))}
      </div>

      <Drawer
        open={!!sel}
        onClose={() => setSelId(null)}
        title={sel ? `Table ${sel.name}` : ''}
        footer={
          sel &&
          (sel.status === 'occupied' && selOrder ? (
            <>
              <Button size="lg" className="flex-1" onClick={() => open(sel)}>
                <Plus size={18} /> Add items
              </Button>
              <Button size="lg" variant="primary" className="flex-1" onClick={() => setPayId(selOrder.id)}>
                <CashRegister size={18} /> {t('Pay')}
              </Button>
            </>
          ) : sel.status === 'dirty' ? (
            <Button
              size="lg"
              variant="primary"
              className="flex-1"
              onClick={() => {
                setTableStatus(sel.id, 'available')
                toast(`Table ${sel.name} is ready for guests`)
                setSelId(null)
              }}
            >
              <Broom size={18} /> Mark as clean
            </Button>
          ) : (
            <>
              {sel.status === 'available' && (
                <Button size="lg" className="flex-1" onClick={() => setTableStatus(sel.id, 'reserved')}>
                  Hold table
                </Button>
              )}
              {sel.status === 'reserved' && (
                <Button size="lg" className="flex-1" onClick={() => setTableStatus(sel.id, 'available')}>
                  Release
                </Button>
              )}
              {sel.status === 'occupied' && (
                <Button
                  size="lg"
                  className="flex-1"
                  onClick={() => {
                    setTableStatus(sel.id, 'available')
                    toast(`Table ${sel.name} is free`)
                    setSelId(null)
                  }}
                >
                  Free table
                </Button>
              )}
              <Button size="lg" variant="primary" className="flex-1" onClick={() => open(sel)}>
                <Plus size={18} /> {sel.status === 'occupied' ? 'Start order' : 'Seat & start order'}
              </Button>
            </>
          ))
        }
      >
        {sel && (
          <>
            <div className="flex items-center gap-2">
              <Badge tone={STATUS[sel.status].tone}>{STATUS[sel.status].label}</Badge>
              <Badge>{sel.zone}</Badge>
              <Badge>{sel.seats} seats</Badge>
              {mayEdit && (
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setForm({ isNew: false, name: sel.name, seats: sel.seats, zone: sel.zone, shape: sel.shape })}>
                  <PencilSimple size={15} /> Edit table
                </Button>
              )}
            </div>
            {selRes && (
              <div className="mt-4 flex items-start gap-3 border-l-2 border-warn pl-3">
                <CalendarCheck size={18} className="mt-0.5 shrink-0 text-warn" />
                <div>
                  <p className="text-sm font-semibold">
                    {selRes.name} · party of {selRes.party}
                  </p>
                  <p className="text-[13px] text-ink-2">
                    Reserved for {fmtTime(selRes.time)} {selRes.note && `· ${selRes.note}`}
                  </p>
                </div>
              </div>
            )}
            {selOrder ? (
              <>
                <div className="mt-5 flex items-center gap-3">
                  <Avatar name={employees.find((e) => e.id === selOrder.serverId)?.name ?? '?'} hue={employees.find((e) => e.id === selOrder.serverId)?.hue} />
                  <div className="text-sm">
                    <p className="font-semibold">Order #{selOrder.number}</p>
                    <p className="text-ink-2">
                      {employees.find((e) => e.id === selOrder.serverId)?.name} · {selOrder.guests} guests · seated {minsSince(sel.seatedAt ?? selOrder.createdAt, now)} min ago
                    </p>
                  </div>
                </div>
                <ul className="mt-4 divide-y divide-line border-y border-line">
                  {selOrder.lines.map((l) => (
                    <li key={l.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                      <span>
                        <b className="tnum mr-2">{l.qty}×</b>
                        {l.name}
                        {l.modifiers.length > 0 && <span className="block pl-7 text-xs text-ink-2">{l.modifiers.join(' · ')}</span>}
                      </span>
                      <span className="tnum font-medium">{money(l.unitPrice * l.qty)}</span>
                    </li>
                  ))}
                </ul>
                <div className="tnum mt-4 flex items-baseline justify-between">
                  <span className="text-ink-2">Total incl. tax</span>
                  <span className="text-2xl font-semibold">{money(orderTotals(selOrder, province).total)}</span>
                </div>
              </>
            ) : (
              <p className="mt-6 text-sm text-ink-2">
                {sel.status === 'dirty' ? 'Guests have left. Bus and reset the table, then mark it clean.' : sel.status === 'occupied' ? 'Guests are seated. Nothing has been ordered yet.' : 'No open cheque on this table.'}
              </p>
            )}
          </>
        )}
      </Drawer>

      {form && (
        <Modal
          open
          onClose={() => setForm(null)}
          title={form.isNew ? 'Add table' : `Edit table ${form.name}`}
          width={460}
          footer={
            <>
              {!form.isNew && (
                <Button variant="danger" className="mr-auto" disabled={busy || !!tables.find((x) => x.id === form.name)?.orderId} title={tables.find((x) => x.id === form.name)?.orderId ? 'This table has an open cheque' : undefined} onClick={() => void remove()}>
                  <Trash size={16} /> Remove
                </Button>
              )}
              <Button onClick={() => setForm(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy || !nameOk || nameTaken || !seatsOk} onClick={() => void save()}>
                {form.isNew ? 'Add table' : 'Save'}
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Table name" hint={nameTaken ? 'A table with this name already exists' : form.isNew ? 'Up to 12 letters or numbers, e.g. T12 or P4' : 'The name cannot be changed'}>
              <Input value={form.name} maxLength={12} disabled={!form.isNew} autoFocus={form.isNew} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="T12" />
            </Field>
            <Field label="Seats">
              <Input type="number" min={1} max={40} step={1} value={Number.isFinite(form.seats) && form.seats > 0 ? form.seats : ''} onChange={(e) => setForm({ ...form, seats: e.target.value === '' ? 0 : Number(e.target.value) })} />
            </Field>
            <Field label="Area">
              <Select value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value as Table['zone'] })}>
                {ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Shape">
              <Select value={form.shape} onChange={(e) => setForm({ ...form, shape: e.target.value as Table['shape'] })}>
                <option value="square">Square</option>
                <option value="round">Round</option>
                <option value="rect">Long (double width)</option>
              </Select>
            </Field>
          </div>
        </Modal>
      )}

      <PaymentModal
        orderId={payId}
        onClose={() => {
          setPayId(null)
          setSelId(null)
        }}
      />
    </Page>
  )
}

function Chairs({ seats, shape }: { seats: number; shape: Table['shape'] }) {
  const perSide = Math.ceil(seats / 2)
  const chair = 'h-2 rounded-full bg-surface-3'
  return (
    <>
      <div className={clsx('absolute -top-3.5 left-1/2 flex -translate-x-1/2 gap-3', shape === 'round' && 'gap-2')}>
        {Array.from({ length: perSide }).map((_, i) => (
          <span key={i} className={clsx(chair, shape === 'rect' ? 'w-10' : 'w-7')} />
        ))}
      </div>
      <div className={clsx('absolute -bottom-3.5 left-1/2 flex -translate-x-1/2 gap-3', shape === 'round' && 'gap-2')}>
        {Array.from({ length: seats - perSide }).map((_, i) => (
          <span key={i} className={clsx(chair, shape === 'rect' ? 'w-10' : 'w-7')} />
        ))}
      </div>
    </>
  )
}
