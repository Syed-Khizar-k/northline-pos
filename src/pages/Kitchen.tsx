import { ArrowRight, Bag, CookingPot, ForkKnife, Moped, NotePencil, Timer } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useState } from 'react'
import { useNow } from '../lib/hooks'
import { Badge, Empty, Segmented } from '../components/ui'
import { KITCHEN_TARGET_MIN as TARGET, STATIONS } from '../config'
import { minsSince } from '../lib/format'
import { useStore } from '../store'
import type { KitchenStatus, Order, Station } from '../types'

const COLS: { id: KitchenStatus; label: string; short: string; next: KitchenStatus; action: string }[] = [
  { id: 'new', label: 'New', short: 'New', next: 'preparing', action: 'Start' },
  { id: 'preparing', label: 'Preparing', short: 'Preparing', next: 'ready', action: 'Ready' },
  { id: 'ready', label: 'Ready for pickup', short: 'Ready', next: 'served', action: 'Bump' },
]

export default function Kitchen() {
  const now = useNow(10000)
  const orders = useStore((s) => s.orders)
  const { setKitchen, toast } = useStore.getState()
  const [station, setStation] = useState<'All' | Station>('All')
  const [lane, setLane] = useState<KitchenStatus>('new')

  // a ticket stays up until the kitchen bumps it — a takeout order paid at the counter still has to be cooked
  const active = orders.filter((o) => o.status !== 'void' && o.status !== 'refunded' && ['new', 'preparing', 'ready'].includes(o.kitchen))
  const late = active.filter((o) => o.kitchen !== 'ready' && minsSince(o.sentAt ?? o.createdAt, now) >= TARGET).length
  const avg = active.length ? Math.round(active.reduce((s, o) => s + minsSince(o.sentAt ?? o.createdAt, now), 0) / active.length) : 0

  const byLane = (id: KitchenStatus) =>
    active
      .filter((o) => o.kitchen === id)
      .filter((o) => station === 'All' || o.lines.some((l) => l.station === station))
      .sort((a, b) => (a.sentAt ?? a.createdAt) - (b.sentAt ?? b.createdAt))

  return (
    <div className="flex h-full flex-col p-3 sm:p-5">
      <div className="mb-3 flex flex-col gap-3 sm:mb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-[22px]">Kitchen Display</h1>
          <p className="text-[13px] text-ink-2 sm:text-sm">
            {active.length} active tickets · avg {avg} min · target {TARGET} min
            {late > 0 && <span className="ml-2 font-semibold text-bad">· {late} running late</span>}
          </p>
        </div>
        <Segmented
          value={station}
          onChange={setStation}
          options={(['All', ...STATIONS] as const).map((s) => ({ value: s, label: s }))}
        />
      </div>

      {/* below `lg` the three lanes become tabs so each ticket keeps a readable width */}
      <div className="mb-3 grid grid-cols-3 rounded-lg bg-surface-3/70 p-0.5 lg:hidden" role="tablist">
        {COLS.map((col) => (
          <button
            key={col.id}
            role="tab"
            aria-selected={lane === col.id}
            onClick={() => setLane(col.id)}
            className={clsx('h-10 rounded-md text-[13px] font-medium', lane === col.id ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--border)]' : 'text-ink-2')}
          >
            {col.short} <span className="tnum ml-0.5 font-semibold">{byLane(col.id).length}</span>
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-3">
        {COLS.map((col) => {
          const list = byLane(col.id)
          return (
            <section key={col.id} className={clsx('min-h-0 flex-col lg:flex', lane === col.id ? 'flex' : 'hidden')}>
              <header className="mb-2 hidden items-baseline gap-2 border-b border-line pb-2 lg:flex">
                <h2 className="text-sm font-semibold">{col.label}</h2>
                <span className="tnum text-sm text-ink-2">{list.length}</span>
              </header>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-px">
                {list.length === 0 && <Empty icon={<CookingPot size={24} />} title="All clear" sub="No tickets in this lane." />}
                {list.map((o) => (
                  <Ticket
                    key={o.id}
                    order={o}
                    now={now}
                    station={station}
                    action={col.action}
                    ready={col.id === 'ready'}
                    onNext={() => {
                      setKitchen(o.id, col.next)
                      if (col.next === 'ready') toast(`Order #${o.number} is ready — server notified`)
                    }}
                  />
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

function Ticket({ order, now, station, action, ready, onNext }: { order: Order; now: number; station: 'All' | Station; action: string; ready: boolean; onNext: () => void }) {
  const mins = minsSince(order.sentAt ?? order.createdAt, now)
  const level = ready ? 'ok' : mins >= TARGET ? 'late' : mins >= TARGET * 0.66 ? 'warn' : 'ok'
  const TypeIcon = order.type === 'dine-in' ? ForkKnife : order.type === 'takeout' ? Bag : Moped
  const lines = order.lines.filter((l) => station === 'All' || l.station === station)
  return (
    <article className={clsx('overflow-hidden rounded-lg bg-surface shadow-card', level === 'late' && 'ring-1 ring-bad')}>
      <header className={clsx('flex items-center justify-between gap-2 px-3.5 py-2.5', level === 'late' ? 'bg-bad-soft' : level === 'warn' ? 'bg-warn-soft' : 'bg-surface-2')}>
        <div className="flex items-center gap-2">
          <TypeIcon size={18} weight="fill" className="text-ink-2" />
          <span className="text-base font-semibold">{order.tableId ? `Table ${order.tableId}` : order.customerName || order.type}</span>
          <span className="tnum text-xs text-ink-2">#{order.number}</span>
        </div>
        <span className={clsx('tnum flex items-center gap-1 text-sm font-semibold', level === 'late' ? 'text-bad' : level === 'warn' ? 'text-warn' : 'text-ink-2')}>
          <Timer size={15} weight="bold" /> {mins}m
        </span>
      </header>
      {order.source !== 'POS' && (
        <div className="px-3.5 pt-2">
          <Badge tone="info">{order.source}</Badge>
        </div>
      )}
      <ul className="px-3.5 py-2">
        {lines.map((l) => (
          <li key={l.id} className="py-1.5">
            <p className="text-[15px] leading-snug font-semibold">
              <span className="tnum mr-2 inline-block min-w-6">{l.qty}×</span>
              {l.name}
            </p>
            {l.modifiers.map((m) => (
              <p key={m} className="pl-8 text-[13px] text-ink-2">
                {m}
              </p>
            ))}
            {l.note && (
              <p className="mt-0.5 ml-8 inline-flex items-center gap-1 rounded bg-warn-soft px-1.5 py-0.5 text-[13px] font-semibold text-warn">
                <NotePencil size={13} /> {l.note}
              </p>
            )}
          </li>
        ))}
      </ul>
      <button
        onClick={onNext}
        className={clsx(
          'flex h-12 w-full items-center justify-center gap-2 text-sm font-semibold transition-colors',
          ready ? 'bg-brand text-on-brand hover:bg-brand-strong' : 'border-t border-line text-ink hover:bg-surface-2',
        )}
      >
        {action} <ArrowRight size={16} weight="bold" />
      </button>
    </article>
  )
}
