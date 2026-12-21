import { Armchair, ArrowLeft, Bag, CaretDown, Check, ForkKnife, MagnifyingGlass, Minus, Moped, NotePencil, PaperPlaneTilt, PencilSimple, Percent, Plus, Receipt as ReceiptIcon, Trash, UserCircle, UserPlus, Warning, X } from '@phosphor-icons/react'
import clsx from 'clsx'
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { PaymentModal } from '../components/Payment'
import { Badge, Button, Empty, Input, Modal, Segmented } from '../components/ui'
import { uuid } from '../lib/api'
import { MANAGER_DISCOUNT_PCT, can, legalDrinkingAge } from '../config'
import { confirm } from '../lib/confirm'
import { money, round2, uid } from '../lib/format'
import { useT } from '../lib/i18n'
import { calcTotals, taxCode } from '../lib/tax'
import { useCurrentUser, useStore } from '../store'
import type { Customer, Discount, MenuItem, OrderLine, OrderType, Table } from '../types'

const DISCOUNTS: Discount[] = [
  { type: 'pct', value: 10, reason: 'Loyalty reward' },
  { type: 'pct', value: 15, reason: 'Seniors' },
  { type: 'pct', value: 25, reason: 'Staff meal' },
  { type: 'pct', value: 50, reason: 'Manager — service recovery' },
  { type: 'pct', value: 100, reason: 'Comp' },
  { type: 'amt', value: 10, reason: '$10 promo voucher' },
]

/** A colour per category so a cashier can find a tile by position and colour, not by reading. */
const PALETTE = ['#c2571a', '#b3261e', '#8a5a00', '#a8324a', '#7a4fb5', '#6b5b4b', '#2f7d8c', '#b07a00', '#7b2d4e', '#1b64be']
const catColor = (category: string) => {
  const i = useStore.getState().categories.indexOf(category)
  return i < 0 ? undefined : PALETTE[i % PALETTE.length]
}
const tint = (category: string) => `color-mix(in srgb, ${catColor(category) ?? '#8b908d'} 16%, transparent)`

const lineFrom = (item: MenuItem, extra?: Partial<OrderLine>): OrderLine => ({
  id: uid('l'),
  itemId: item.id,
  name: item.name,
  emoji: item.emoji,
  unitPrice: item.price,
  qty: 1,
  modifiers: [],
  note: '',
  taxClass: item.taxClass,
  station: item.station,
  sent: false,
  ...extra,
})

const MenuTile = memo(function MenuTile({ item, count, legalAge, onPick }: { item: MenuItem; count: number; legalAge: number; onPick: (m: MenuItem) => void }) {
  const tags = [...(item.taxClass === 'alcohol' ? [`${legalAge}+`] : []), ...item.dietary.slice(0, 2)]
  return (
    <button
      onClick={() => onPick(item)}
      aria-disabled={!item.available}
      className={clsx(
        'relative flex min-h-[116px] flex-col rounded-xl bg-surface p-3 text-left transition-[box-shadow,transform] active:scale-[0.98]',
        count > 0 ? 'shadow-[0_0_0_2px_var(--brand)]' : 'shadow-card hover:shadow-[0_0_0_1px_var(--text-3)]',
        !item.available && 'opacity-55',
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl leading-none" style={{ background: tint(item.category) }} aria-hidden>
          {item.emoji || item.name[0]}
        </span>
        {count > 0 ? (
          <span className="tnum flex h-6 min-w-6 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-bold text-on-brand">{count}</span>
        ) : (
          !item.available && <Badge tone="bad">86&apos;d</Badge>
        )}
      </span>
      <span className="mt-2.5 line-clamp-2 text-[13px] leading-snug font-semibold text-ink sm:text-sm">{item.name}</span>
      <span className="mt-auto flex items-end justify-between gap-2 pt-2">
        <span className="tnum text-sm font-semibold text-ink">{money(item.price)}</span>
        {tags.length > 0 && <span className="truncate text-[11px] font-medium text-ink-3">{tags.join(' · ')}</span>}
      </span>
    </button>
  )
})

/** Close a popover on a click outside it or on Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && close()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open, close])
  return ref
}

const TABLE_NOTE: Record<Table['status'], string> = { available: '', occupied: 'Busy', reserved: 'Held', dirty: 'Bussing' }

/** Table chooser for a dine-in cheque: the floor by area, with tables that cannot take a cheque greyed out. */
function TablePicker({ tables, value, mineId, invalid, onChange }: { tables: Table[]; value: string | null; mineId?: string; invalid: boolean; onChange: (id: string | null) => void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const ref = useDismiss(open, close)
  const current = tables.find((x) => x.id === value)
  const zones = [...new Set(tables.map((x) => x.zone))]
  return (
    <div ref={ref} className="min-w-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          'flex h-11 w-full items-center gap-2.5 rounded-lg border bg-surface px-3 text-left transition-colors',
          open ? 'border-brand ring-2 ring-brand/15' : invalid ? 'border-bad bg-bad-soft/40' : 'border-line hover:border-ink-3',
        )}
      >
        <Armchair size={18} className={clsx('shrink-0', current ? 'text-brand' : 'text-ink-3')} weight={current ? 'fill' : 'regular'} />
        <span className="min-w-0 flex-1 leading-tight">
          {current ? (
            <>
              <span className="block truncate text-sm font-semibold text-ink">
                {t('Table')} {current.name}
              </span>
              <span className="block truncate text-[11px] text-ink-2">
                {current.zone} · {current.seats} seats
              </span>
            </>
          ) : (
            <span className={clsx('block truncate text-sm font-medium', invalid ? 'text-bad' : 'text-ink-2')}>Choose a table</span>
          )}
        </span>
        <CaretDown size={14} weight="bold" className={clsx('shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="listbox" aria-label={t('Table')} className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-[min(60dvh,420px)] animate-fade overflow-y-auto rounded-xl bg-surface p-3 shadow-pop">
          {tables.length === 0 && <p className="py-4 text-center text-[13px] text-ink-2">No tables on the floor plan yet.</p>}
          {zones.map((zone) => (
            <div key={zone} className="mb-3 last:mb-0">
              <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{zone}</p>
              <div className="grid grid-cols-4 gap-1.5">
                {tables
                  .filter((x) => x.zone === zone)
                  .map((tb) => {
                    // never a second cheque on a table, and never guests on a table that has not been cleared
                    const mine = tb.id === value || (!!mineId && tb.orderId === mineId)
                    const blocked = !mine && (!!tb.orderId || tb.status === 'dirty')
                    const on = tb.id === value
                    const note = mine ? '' : TABLE_NOTE[tb.status]
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        role="option"
                        aria-selected={on}
                        disabled={blocked}
                        onClick={() => {
                          onChange(on ? null : tb.id)
                          setOpen(false)
                        }}
                        className={clsx(
                          'relative flex h-14 flex-col items-center justify-center rounded-lg border text-center leading-tight transition-colors',
                          on ? 'border-brand bg-brand text-on-brand' : blocked ? 'border-transparent bg-surface-2 text-ink-3' : 'border-line bg-surface text-ink hover:border-brand hover:bg-brand-soft',
                        )}
                      >
                        <span className="max-w-full truncate px-1 text-sm font-semibold">{tb.name}</span>
                        <span className={clsx('text-[11px]', on ? 'opacity-85' : note === 'Held' ? 'font-medium text-warn' : 'text-ink-2', blocked && '!text-ink-3')}>{note || `${tb.seats} seats`}</span>
                        {on && <Check size={11} weight="bold" className="absolute top-1 right-1" />}
                      </button>
                    )
                  })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Who the cheque is for. Type a name, pick a guest who already has a profile, or add a new
 * guest without leaving the till. A cheque linked to a profile counts toward that guest's visits.
 */
function GuestPicker({ name, guestId, placeholder, onChange }: { name: string; guestId: string | null; placeholder: string; onChange: (name: string, guestId: string | null) => void }) {
  const customers = useStore((s) => s.customers)
  const { saveCustomer, toast } = useStore.getState()
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState<{ name: string; phone: string } | null>(null)
  const close = useCallback(() => {
    setOpen(false)
    setAdding(null)
  }, [])
  const ref = useDismiss(open, close)
  const linked = customers.find((c) => c.id === guestId) ?? null
  const needle = name.trim().toLowerCase()
  const digits = needle.replace(/\D/g, '')
  const found = useMemo(
    () => customers.filter((c) => !needle || c.name.toLowerCase().includes(needle) || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits))).slice(0, 6),
    [customers, needle, digits],
  )
  const choose = (c: Customer) => {
    onChange(c.name, c.id)
    close()
  }
  const phoneTaken = !!adding && adding.phone.trim().length > 0 && customers.some((c) => c.phone.replace(/\D/g, '') === adding.phone.replace(/\D/g, ''))
  const add = () => {
    if (!adding || !adding.name.trim() || phoneTaken) return
    const guest = { id: uuid(), name: adding.name.trim(), phone: adding.phone.trim(), email: '', note: '' }
    saveCustomer(guest)
    onChange(guest.name, guest.id)
    toast(`${guest.name} added to guests`)
    close()
  }
  return (
    <div ref={ref} className="relative mt-2">
      <div className="relative">
        <UserCircle size={19} weight={linked ? 'fill' : 'regular'} className={clsx('pointer-events-none absolute top-1/2 left-3 -translate-y-1/2', linked ? 'text-brand' : 'text-ink-3')} />
        <Input
          className="h-11 pr-10 pl-10"
          value={name}
          maxLength={80}
          placeholder={placeholder}
          aria-label="Guest"
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const v = e.target.value
            // extra words after the name (an address, "x2") keep the profile; a different name lets it go
            onChange(v, linked && v.toLowerCase().startsWith(linked.name.toLowerCase()) ? linked.id : null)
            setOpen(true)
            setAdding(null)
          }}
        />
        {(name || linked) && (
          <button type="button" onClick={() => onChange('', null)} aria-label="Clear guest" className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink">
            <X size={14} weight="bold" />
          </button>
        )}
      </div>
      {linked && !open && (
        <p className="mt-1 flex items-center gap-1 truncate text-xs text-ink-2">
          <Check size={12} weight="bold" className="shrink-0 text-good" /> Guest profile{linked.phone && ` · ${linked.phone}`}
          {linked.visits > 0 && ` · ${linked.visits} visit${linked.visits === 1 ? '' : 's'}`}
          {linked.note && ` · ${linked.note}`}
        </p>
      )}
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 animate-fade overflow-hidden rounded-xl bg-surface shadow-pop">
          {adding ? (
            <form
              className="space-y-2.5 p-3"
              onSubmit={(e) => {
                e.preventDefault()
                add()
              }}
            >
              <p className="text-sm font-semibold">New guest</p>
              <Input autoFocus value={adding.name} maxLength={80} placeholder="Full name" aria-label="Guest name" onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
              <Input type="tel" value={adding.phone} maxLength={30} placeholder="Phone (optional)" aria-label="Guest phone" onChange={(e) => setAdding({ ...adding, phone: e.target.value })} />
              {phoneTaken && <p className="text-xs font-medium text-bad">A guest with this phone number already exists.</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" onClick={() => setAdding(null)}>
                  Back
                </Button>
                <Button type="submit" size="sm" variant="primary" disabled={!adding.name.trim() || phoneTaken}>
                  <UserPlus size={15} /> Add guest
                </Button>
              </div>
            </form>
          ) : (
            <>
              <ul role="listbox" aria-label="Guests" className="max-h-60 overflow-y-auto">
                {found.map((c) => (
                  <li key={c.id}>
                    <button type="button" role="option" aria-selected={c.id === guestId} onClick={() => choose(c)} className={clsx('flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2', c.id === guestId && 'bg-brand-soft/60')}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{c.name}</span>
                        <span className="block truncate text-xs text-ink-2">{[c.phone, c.visits > 0 && `${c.visits} visit${c.visits === 1 ? '' : 's'}`, c.note].filter(Boolean).join(' · ') || 'No phone on file'}</span>
                      </span>
                      {c.id === guestId && <Check size={15} weight="bold" className="shrink-0 text-brand" />}
                    </button>
                  </li>
                ))}
                {found.length === 0 && <li className="px-3 py-3 text-[13px] text-ink-2">{customers.length ? 'No guest profile matches.' : 'No guest profiles yet.'}</li>}
              </ul>
              <button type="button" onClick={() => setAdding({ name: /\d{3}/.test(name) ? '' : name.trim(), phone: /\d{3}/.test(name) ? name.trim() : '' })} className="flex h-11 w-full items-center gap-2 border-t border-line px-3 text-left text-sm font-semibold text-brand hover:bg-brand-soft/60">
                <UserPlus size={17} /> {needle && !/\d{3}/.test(name) ? `Add “${name.trim()}” as a new guest` : 'Add a new guest'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function Stepper({ value, onDown, onUp, downLabel, upLabel, remove, className }: { value: React.ReactNode; onDown: () => void; onUp: () => void; downLabel: string; upLabel: string; remove?: boolean; className?: string }) {
  return (
    <div className={clsx('flex items-center rounded-lg border border-line bg-surface', className)}>
      <button type="button" className={clsx('flex h-full w-9 items-center justify-center rounded-l-lg text-ink-2 hover:bg-surface-2', remove ? 'hover:text-bad' : 'hover:text-ink')} onClick={onDown} aria-label={downLabel}>
        {remove ? <Trash size={15} /> : <Minus size={14} weight="bold" />}
      </button>
      <span className="tnum min-w-7 px-1 text-center text-sm font-semibold">{value}</span>
      <button type="button" className="flex h-full w-9 items-center justify-center rounded-r-lg text-ink-2 hover:bg-surface-2 hover:text-ink" onClick={onUp} aria-label={upLabel}>
        <Plus size={14} weight="bold" />
      </button>
    </div>
  )
}

export default function Pos() {
  const t = useT()
  const menu = useStore((s) => s.menu)
  const categories = useStore((s) => s.categories)
  const draft = useStore((s) => s.draft)
  const tables = useStore((s) => s.tables)
  const orders = useStore((s) => s.orders)
  const province = useStore((s) => taxCode(s.settings))
  const homeProvince = useStore((s) => s.settings.province)
  const user = useCurrentUser()
  const { setDraft, clearDraft, changeQty, setDiscount, commitDraft, toast } = useStore.getState()

  const [cat, setCat] = useState<string>('Popular')
  const [q, setQ] = useState('')
  const query = useDeferredValue(q)
  const [picking, setPicking] = useState<{ item: MenuItem; line?: OrderLine } | null>(null)
  const [discountOpen, setDiscountOpen] = useState(false)
  const [payId, setPayId] = useState<string | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [tableMissing, setTableMissing] = useState(false)

  const items = useMemo(() => {
    const s = query.trim().toLowerCase()
    if (s) return menu.filter((m) => m.name.toLowerCase().includes(s) || m.category.toLowerCase().includes(s))
    if (cat === 'All') return menu
    if (cat === 'Popular') return menu.filter((m) => m.popular)
    return menu.filter((m) => m.category === cat)
  }, [menu, cat, query])

  /** tabs shown above the menu, with how many items each holds; empty categories are left out */
  const tabs = useMemo(() => {
    const n: Record<string, number> = {}
    for (const m of menu) n[m.category] = (n[m.category] ?? 0) + 1
    const extra = Object.keys(n).filter((c) => !categories.includes(c))
    return [
      { id: 'Popular', count: menu.filter((m) => m.popular).length },
      { id: 'All', count: menu.length },
      ...[...categories, ...extra].filter((c) => n[c]).map((c) => ({ id: c, count: n[c] })),
    ]
  }, [menu, categories])

  const inCart = useMemo(() => {
    const m: Record<string, number> = {}
    for (const l of draft.lines) m[l.itemId] = (m[l.itemId] ?? 0) + l.qty
    return m
  }, [draft.lines])

  const totals = calcTotals(draft.lines, draft.discount, province)
  const existing = orders.find((o) => o.id === draft.orderId && o.status === 'open')
  const unsent = draft.lines.filter((l) => !l.sent).length
  const count = draft.lines.reduce((s, l) => s + l.qty, 0)
  const legalAge = legalDrinkingAge(homeProvince)
  const needsTable = draft.type === 'dine-in' && !draft.tableId
  // table, guests, name or discount changed on a cheque that is already with the kitchen
  const changed =
    !!existing &&
    (existing.type !== draft.type ||
      existing.tableId !== (draft.type === 'dine-in' ? draft.tableId : null) ||
      existing.guests !== draft.guests ||
      existing.customerName !== draft.customerName ||
      (existing.customerId ?? null) !== (draft.customerId ?? null) ||
      JSON.stringify(existing.discount) !== JSON.stringify(draft.discount))
  const canComp = can(user?.role, 'comp')
  const needsManager = (d: Discount) => !canComp && (d.type === 'pct' ? d.value > MANAGER_DISCOUNT_PCT : false)

  // Only stop the cashier when the kitchen cannot cook the item without an answer (doneness, side…).
  // Everything else goes straight on the cheque and can be adjusted from the line.
  const pick = useCallback((item: MenuItem) => {
    const st = useStore.getState()
    if (!item.available) return st.toast(`${item.name} is 86'd`, 'error')
    const mustAsk = st.modifierGroups.some((g) => g.required && item.modifierGroups.includes(g.id))
    if (mustAsk) return setPicking({ item })
    st.addLine(lineFrom(item))
  }, [setPicking])

  // leaving a cheque with work on it that the kitchen has not seen needs a yes
  const discard = async () => {
    if (unsent > 0 || changed) {
      const ok = await confirm({
        title: existing ? `Close order #${existing.number} without saving?` : 'Clear this order?',
        body: existing
          ? `${unsent > 0 ? `${unsent} item${unsent > 1 ? 's have' : ' has'} not been sent to the kitchen` : 'Your changes have not been saved'}. The cheque itself stays open.`
          : `${count} item${count === 1 ? '' : 's'} will be removed. Nothing has been sent to the kitchen.`,
        confirmLabel: existing ? 'Close without saving' : 'Clear order',
        danger: true,
      })
      if (!ok) return
    }
    clearDraft()
    setCartOpen(false)
  }

  const requireTable = () => {
    if (!needsTable) return false
    toast('Choose a table first', 'error')
    setTableMissing(true)
    setCartOpen(true)
    return true
  }
  const send = () => {
    if (requireTable()) return
    const id = commitDraft()
    if (id) {
      toast(unsent ? `${unsent} item${unsent > 1 ? 's' : ''} sent to kitchen` : 'Order saved')
      clearDraft()
      setCartOpen(false)
    }
  }
  const pay = () => {
    if (requireTable()) return
    const id = commitDraft()
    if (id) setPayId(id)
  }

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      {/* ---------------- menu ---------------- */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="shrink-0 border-b border-line bg-surface">
          <div className="flex flex-col gap-2 px-3 pt-3 sm:flex-row sm:items-center sm:gap-3 sm:px-4">
            <div className="relative min-w-0 flex-1">
              <MagnifyingGlass size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
              <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search menu…')} className="h-11 border-transparent bg-surface-2 pr-10 pl-10 focus:bg-surface [&::-webkit-search-cancel-button]:hidden" />
              {q && (
                <button onClick={() => setQ('')} className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink" aria-label="Clear search">
                  <X size={14} weight="bold" />
                </button>
              )}
            </div>
            <Segmented<OrderType>
              value={draft.type}
              onChange={(type) => setDraft({ type, tableId: type === 'dine-in' ? draft.tableId : null })}
              options={[
                { value: 'dine-in', label: (<><ForkKnife size={15} /> {t('Dine-in')}</>) },
                { value: 'takeout', label: (<><Bag size={15} /> {t('Takeout')}</>) },
                { value: 'delivery', label: (<><Moped size={15} /> {t('Delivery')}</>) },
              ]}
            />
          </div>

          <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 py-2.5 sm:px-4">
            {tabs.map((c) => {
              const on = cat === c.id && !q
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setCat(c.id)
                    setQ('')
                  }}
                  aria-current={on}
                  className={clsx(
                    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors',
                    on ? 'bg-ink text-surface' : 'bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink',
                  )}
                >
                  {catColor(c.id) && !on && <span className="h-2 w-2 rounded-full" style={{ background: catColor(c.id) }} />}
                  {t(c.id)}
                  <span className={clsx('tnum text-[11px]', on ? 'opacity-70' : 'text-ink-3')}>{c.count}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {q.trim() && items.length > 0 && (
            <p className="mb-2.5 text-[13px] text-ink-2">
              {items.length} result{items.length === 1 ? '' : 's'} for “{q.trim()}”
            </p>
          )}
          {items.length === 0 ? (
            <Empty icon={<MagnifyingGlass size={24} />} title="No items found" sub={q.trim() ? `Nothing on the menu matches “${q.trim()}”.` : 'There is nothing in this category yet.'} />
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(164px,1fr))] sm:gap-3">
              {items.map((m) => (
                <MenuTile key={m.id} item={m} count={inCart[m.id] ?? 0} legalAge={legalAge} onPick={pick} />
              ))}
            </div>
          )}
        </div>

        {/* phones: the cheque lives behind this bar */}
        <button onClick={() => setCartOpen(true)} className="flex h-14 shrink-0 items-center gap-3 bg-brand px-4 text-on-brand md:hidden">
          <span className="tnum flex h-7 min-w-7 items-center justify-center rounded-md bg-white/20 px-1.5 text-sm font-bold">{count}</span>
          <span className="text-[15px] font-semibold">{t('View order')}</span>
          <span className="tnum ml-auto text-[15px] font-semibold">{money(totals.total)}</span>
        </button>
      </div>

      {/* ---------------- cheque ---------------- */}
      <aside
        className={clsx(
          'flex-col bg-surface md:static md:z-auto md:flex md:w-[340px] md:shrink-0 md:border-l md:border-line lg:w-[380px]',
          cartOpen ? 'fixed inset-0 z-40 flex' : 'hidden',
        )}
      >
        <div className="border-b border-line px-3 py-3 sm:px-4">
          <div className="flex items-center gap-1">
            <button onClick={() => setCartOpen(false)} aria-label="Back to menu" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 md:hidden">
              <ArrowLeft size={20} />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-2 truncate text-base font-semibold">
                {existing ? `Order #${existing.number}` : t('Current order')}
                {count > 0 && <Badge tone="brand">{count} item{count === 1 ? '' : 's'}</Badge>}
              </h2>
              <p className="truncate text-xs text-ink-2">{existing ? 'Open cheque — add items or take payment' : 'New cheque'}</p>
            </div>
            {(draft.lines.length > 0 || draft.orderId) && (
              <Button size="sm" variant="ghost" onClick={discard}>
                {existing ? 'Close' : 'Clear'}
              </Button>
            )}
          </div>
          {draft.type === 'dine-in' ? (
            <div className="relative mt-3 grid grid-cols-[1fr_auto] gap-2">
              <TablePicker tables={tables} value={draft.tableId} mineId={existing?.id} invalid={needsTable && tableMissing} onChange={(tableId) => setDraft({ tableId })} />
              <Stepper
                className="h-11"
                value={
                  <>
                    {draft.guests} <span className="font-normal text-ink-2">{draft.guests === 1 ? 'guest' : 'guests'}</span>
                  </>
                }
                onDown={() => setDraft({ guests: Math.max(1, draft.guests - 1) })}
                onUp={() => setDraft({ guests: Math.min(99, draft.guests + 1) })}
                downLabel="Fewer guests"
                upLabel="More guests"
              />
            </div>
          ) : null}
          <GuestPicker
            key={draft.orderId ?? 'new'}
            name={draft.customerName}
            guestId={draft.customerId ?? null}
            placeholder={draft.type === 'dine-in' ? 'Guest name (optional)' : draft.type === 'delivery' ? 'Guest name & address' : 'Guest name for pickup'}
            onChange={(customerName, customerId) => setDraft({ customerName, customerId })}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {draft.lines.length === 0 ? (
            <Empty icon={<ReceiptIcon size={28} />} title={t('No items yet')} sub={t('Tap a menu item to start the order.')} />
          ) : (
            <ul className="divide-y divide-line">
              {draft.lines.map((l) => {
                const item = menu.find((m) => m.id === l.itemId)
                return (
                  <li key={l.id} className={clsx('flex gap-3 px-3 py-3 sm:px-4', l.sent && 'bg-surface-2/50')}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg leading-none" style={{ background: tint(item?.category ?? '') }} aria-hidden>
                      {l.emoji || l.name[0]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm leading-snug font-medium">
                          {l.sent && <span className="tnum mr-1.5 font-semibold text-ink-2">{l.qty}×</span>}
                          {l.name}
                        </p>
                        <p className="tnum shrink-0 text-sm font-semibold">{money(l.unitPrice * l.qty)}</p>
                      </div>
                      {l.modifiers.length > 0 && <p className="mt-0.5 text-xs text-ink-2">{l.modifiers.join(' · ')}</p>}
                      {l.note && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-warn-soft px-1.5 py-0.5 text-xs font-medium text-warn">
                          <NotePencil size={12} /> {l.note}
                        </p>
                      )}
                      {l.sent ? (
                        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-good">
                          <Check size={12} weight="bold" /> Sent to kitchen
                        </p>
                      ) : (
                        <div className="mt-2 flex items-center gap-1.5">
                          <Stepper className="h-9" value={l.qty} remove={l.qty === 1} onDown={() => changeQty(l.id, -1)} onUp={() => changeQty(l.id, 1)} downLabel={l.qty === 1 ? `Remove ${l.name}` : 'Decrease'} upLabel="Increase" />
                          {item && (
                            <button className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink" onClick={() => setPicking({ item, line: l })}>
                              <PencilSimple size={14} /> {item.modifierGroups.length ? 'Options' : 'Note'}
                            </button>
                          )}
                          {l.qty > 1 && <span className="tnum ml-auto text-xs text-ink-3">{money(l.unitPrice)} each</span>}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-line px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
          <div className="tnum space-y-1.5 rounded-xl bg-surface-2 px-3 py-2.5 text-[13px]">
            <Line label={t('Subtotal')} value={money(totals.subtotal)} />
            {totals.discount > 0 && (
              <div className="flex justify-between font-medium text-good">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate">
                    {t('Discount')} · {draft.discount?.reason}
                  </span>
                  <button onClick={() => setDiscount(null)} aria-label="Remove discount" className="shrink-0 rounded p-0.5 hover:bg-good-soft">
                    <X size={12} weight="bold" />
                  </button>
                </span>
                <span className="shrink-0">-{money(totals.discount)}</span>
              </div>
            )}
            {totals.taxes.map((x) => (
              <Line key={x.name} label={`${x.name} ${x.rate}%`} value={money(x.amount)} />
            ))}
            <div className="flex items-baseline justify-between border-t border-line pt-2">
              <span className="text-sm font-semibold text-ink">{t('Total')}</span>
              <span className="text-xl font-semibold tracking-tight text-ink">{money(totals.total)}</span>
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-[auto_1fr] gap-2">
            <Button size="lg" disabled={!draft.lines.length} onClick={() => setDiscountOpen(true)}>
              <Percent size={17} /> {t('Discount')}
            </Button>
            <Button size="lg" variant="soft" className="min-w-0" disabled={!draft.lines.length || (!!existing && unsent === 0 && !changed)} onClick={send}>
              <PaperPlaneTilt size={18} /> <span className="truncate">{existing && unsent === 0 && changed ? 'Save changes' : t('Send to kitchen')}</span>
            </Button>
          </div>
          <Button variant="primary" size="xl" className="mt-2 w-full" disabled={!draft.lines.length} onClick={pay}>
            <span className="flex w-full items-center justify-between">
              <span>{t('Pay')}</span> <span className="tnum">{money(totals.total)}</span>
            </span>
          </Button>
        </div>
      </aside>

      {picking && <ModifierModal key={picking.line?.id ?? picking.item.id} item={picking.item} line={picking.line} onClose={() => setPicking(null)} />}

      <Modal open={discountOpen} onClose={() => setDiscountOpen(false)} title="Apply discount" sub="Discounts are recorded against your account for the end-of-day report." width={440}>
        <ul className="space-y-1.5">
          {DISCOUNTS.map((d) => {
            const locked = needsManager(d)
            const on = draft.discount?.reason === d.reason
            return (
              <li key={d.reason}>
                <button
                  disabled={locked}
                  onClick={() => {
                    setDiscount(d)
                    setDiscountOpen(false)
                  }}
                  className={clsx(
                    'flex min-h-13 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                    on ? 'border-brand bg-brand-soft' : 'border-line enabled:hover:border-ink-3 enabled:hover:bg-surface-2',
                    locked && 'text-ink-3',
                  )}
                >
                  <span className={clsx('tnum flex h-9 w-14 shrink-0 items-center justify-center rounded-md text-sm font-semibold', locked ? 'bg-surface-2' : 'bg-good-soft text-good')}>{d.type === 'pct' ? `${d.value}%` : money(d.value).replace('.00', '')}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{d.reason}</span>
                    {locked && <span className="block text-xs">A manager must sign in to apply this</span>}
                  </span>
                  {on && <Check size={16} weight="bold" className="shrink-0 text-brand" />}
                </button>
              </li>
            )
          })}
        </ul>
      </Modal>

      <PaymentModal
        orderId={payId}
        onClose={() => {
          setPayId(null)
          if (useStore.getState().draft.orderId === null) {
            clearDraft()
            setCartOpen(false)
          }
        }}
      />
    </div>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-ink-2">
      <span>{label}</span>
      <span className="text-ink">{value}</span>
    </div>
  )
}

function ModifierModal({ item, line, onClose }: { item: MenuItem; line?: OrderLine; onClose: () => void }) {
  const { addLine, updateLine } = useStore.getState()
  const allGroups = useStore((s) => s.modifierGroups)
  const groups = allGroups.filter((g) => item.modifierGroups.includes(g.id))
  const [sel, setSel] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      groups.map((g) => [g.id, line ? g.options.filter((o) => line.modifiers.includes(o.name)).map((o) => o.name) : g.required ? [g.options[0].name] : []]),
    ),
  )
  const [qty, setQty] = useState(line?.qty ?? 1)
  const [note, setNote] = useState(line?.note ?? '')

  const toggle = (gid: string, name: string, multi: boolean, required: boolean) =>
    setSel((s) => {
      const cur = s[gid]
      if (multi) return { ...s, [gid]: cur.includes(name) ? cur.filter((n) => n !== name) : [...cur, name] }
      return { ...s, [gid]: cur.includes(name) && !required ? [] : [name] }
    })

  const extra = groups.reduce((sum, g) => sum + g.options.filter((o) => sel[g.id].includes(o.name)).reduce((a, o) => a + o.price, 0), 0)
  const unit = round2(item.price + extra)

  const save = () => {
    const next = lineFrom(item, { unitPrice: unit, qty, modifiers: groups.flatMap((g) => sel[g.id]), note: note.trim() })
    if (line) updateLine(line.id, next)
    else addLine(next)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={
        <span className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg leading-none" style={{ background: tint(item.category) }} aria-hidden>
            {item.emoji || item.name[0]}
          </span>
          {item.name}
        </span>
      }
      sub={item.description}
      width={500}
      footer={
        <>
          <Stepper className="mr-auto h-12" value={<span className="text-base">{qty}</span>} onDown={() => setQty((v) => Math.max(1, v - 1))} onUp={() => setQty((v) => v + 1)} downLabel="Decrease" upLabel="Increase" />
          <Button variant="primary" size="lg" className="min-w-0 flex-1 sm:flex-none" onClick={save}>
            {line ? 'Update' : 'Add to order'} · <span className="tnum">{money(unit * qty)}</span>
          </Button>
        </>
      }
    >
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
            <Badge tone={g.required ? 'warn' : 'neutral'}>{g.required ? 'Required' : g.multi ? 'Optional · choose any' : 'Optional'}</Badge>
          </legend>
          <div className="grid grid-cols-2 gap-1.5">
            {g.options.map((o) => {
              const on = sel[g.id].includes(o.name)
              return (
                <button
                  key={o.name}
                  aria-pressed={on}
                  onClick={() => toggle(g.id, o.name, g.multi, g.required)}
                  className={clsx(
                    'flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors',
                    on ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-surface text-ink hover:border-ink-3',
                  )}
                >
                  <span className={clsx('flex h-4 w-4 shrink-0 items-center justify-center border', g.multi ? 'rounded' : 'rounded-full', on ? 'border-brand bg-brand text-on-brand' : 'border-ink-3/60')}>{on && <Check size={10} weight="bold" />}</span>
                  <span className="min-w-0 flex-1">{o.name}</span>
                  {o.price > 0 && <span className="tnum shrink-0 text-[13px] text-ink-2">+{money(o.price)}</span>}
                </button>
              )
            })}
          </div>
        </fieldset>
      ))}
      <label className="mb-2 block text-sm font-semibold" htmlFor="kitchen-note">
        Kitchen note
      </label>
      <Input id="kitchen-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. tree nut allergy at seat 2" />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {['Allergy alert', 'No onions', 'Sauce on side', 'Extra crispy', 'Rush'].map((n) => (
          <button key={n} onClick={() => setNote((v) => (v ? `${v}, ${n}` : n))} className="h-8 rounded-full border border-line px-3 text-xs font-medium text-ink-2 hover:border-ink-3 hover:text-ink">
            + {n}
          </button>
        ))}
      </div>
    </Modal>
  )
}
