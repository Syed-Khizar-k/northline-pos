import {
  Bank,
  CheckCircle,
  CircleNotch,
  ContactlessPayment,
  CreditCard,
  Gift,
  Money,
  Printer,
  UsersThree,
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useMemo, useRef, useState } from 'react'
import { ApiError, request } from '../lib/api'
import { drawerConfig, openDrawer, readerId } from '../lib/drawer'
import { fmtDate, fmtTime, money, round2, roundCash } from '../lib/format'
import { useT } from '../lib/i18n'
import { appliedTotal, orderTotals, roundingTotal, taxCode } from '../lib/tax'
import { applyReply, pendingChanges, useStore } from '../store'
import type { ServerData } from '../store'
import type { Order, Payment, PaymentMethod } from '../types'
import { Button, Modal } from './ui'

const METHODS: { id: PaymentMethod; label: string; icon: Icon }[] = [
  { id: 'Interac Debit', label: 'Interac Debit', icon: Bank },
  { id: 'Visa', label: 'Visa', icon: CreditCard },
  { id: 'Mastercard', label: 'Mastercard', icon: CreditCard },
  { id: 'Amex', label: 'Amex', icon: CreditCard },
  { id: 'Cash', label: 'Cash', icon: Money },
  { id: 'Gift Card', label: 'Gift Card', icon: Gift },
]

export function Receipt({ order }: { order: Order }) {
  const s = useStore((x) => x.settings)
  const server = useStore((x) => x.employees.find((e) => e.id === order.serverId))
  const t = useT()
  const tot = orderTotals(order, taxCode(s))
  const rounding = roundingTotal(order.payments)
  const collected = round2(order.payments.reduce((sum, p) => sum + p.amount, 0))
  const balance = round2(tot.total + order.tip - appliedTotal(order.payments))
  const row = 'flex justify-between gap-4'
  return (
    <div className="print-area mx-auto w-full max-w-[300px] bg-white p-4 font-mono text-[12px] leading-relaxed text-neutral-900 ring-1 ring-black/10">
      <div className="text-center">
        <p className="text-sm font-bold tracking-wide uppercase">{s.restaurantName}</p>
        <p>{s.address}</p>
        <p>{s.phone}</p>
        <p>GST/HST No. {s.taxNumber}</p>
      </div>
      <div className="my-3 border-t border-dashed border-neutral-400" />
      <div className={row}>
        <span>
          {t('Receipt')} #{order.number}
        </span>
        <span>
          {fmtDate(order.paidAt ?? order.createdAt, { year: 'numeric', month: '2-digit', day: '2-digit' })} {fmtTime(order.paidAt ?? order.createdAt)}
        </span>
      </div>
      <div className={row}>
        <span>
          {t('Server')}: {server?.name.split(' ')[0] ?? '—'}
        </span>
        <span>{order.tableId ? `${t('Table')} ${order.tableId} · ${order.guests} guests` : order.type}</span>
      </div>
      <div className="my-3 border-t border-dashed border-neutral-400" />
      {order.lines.map((l) => (
        <div key={l.id} className="mb-1">
          <div className={row}>
            <span>
              {l.qty} × {l.name}
            </span>
            <span>{money(l.unitPrice * l.qty)}</span>
          </div>
          {l.modifiers.map((m) => (
            <p key={m} className="pl-4 text-neutral-500">
              + {m}
            </p>
          ))}
        </div>
      ))}
      <div className="my-3 border-t border-dashed border-neutral-400" />
      <div className={row}>
        <span>{t('Subtotal')}</span>
        <span>{money(tot.subtotal)}</span>
      </div>
      {tot.discount > 0 && (
        <div className={row}>
          <span>
            {t('Discount')} ({order.discount?.reason})
          </span>
          <span>-{money(tot.discount)}</span>
        </div>
      )}
      {tot.taxes.map((x) => (
        <div key={x.name} className={row}>
          <span>
            {x.name} {x.rate}%
          </span>
          <span>{money(x.amount)}</span>
        </div>
      ))}
      <div className={clsx(row, 'mt-1 text-sm font-bold')}>
        <span>{t('Total')}</span>
        <span>{money(tot.total)}</span>
      </div>
      {order.tip > 0 && (
        <div className={row}>
          <span>{t('Tip')}</span>
          <span>{money(order.tip)}</span>
        </div>
      )}
      {rounding !== 0 && (
        <div className={row}>
          <span>{t('Cash rounding')}</span>
          <span>{money(rounding)}</span>
        </div>
      )}
      {order.payments.length > 0 && (
        <>
          <div className="my-3 border-t border-dashed border-neutral-400" />
          {order.payments.map((p, i) => (
            <div key={i} className={row}>
              <span>{p.method}</span>
              <span>{money(p.amount)}</span>
            </div>
          ))}
          <div className={clsx(row, 'font-bold')}>
            <span>{t('Amount paid')}</span>
            <span>{money(collected)}</span>
          </div>
          {order.status === 'open' && balance > 0 && (
            <div className={clsx(row, 'font-bold')}>
              <span>Balance due</span>
              <span>{money(balance)}</span>
            </div>
          )}
        </>
      )}
      <div className="my-3 border-t border-dashed border-neutral-400" />
      <p className="text-center">{s.receiptFooter}</p>
    </div>
  )
}

export function PaymentModal({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const order = useStore((s) => s.orders.find((o) => o.id === orderId))
  if (!orderId || !order) return null
  return <PaymentFlow key={orderId} order={order} onClose={onClose} />
}

function PaymentFlow({ order, onClose }: { order: Order; onClose: () => void }) {
  const settings = useStore((s) => s.settings)
  const addPayment = useStore((s) => s.addPayment)
  const toast = useStore((s) => s.toast)
  const t = useT()
  const tot = useMemo(() => orderTotals(order, taxCode(settings)), [order, settings])

  // Payments are saved on the cheque as they are taken, so closing this window (or losing power)
  // between two halves of a split never loses the first half.
  const payments = order.payments
  const started = payments.length > 0
  const autoGrat = settings.autoGratuityParty > 1 && order.guests >= settings.autoGratuityParty
  const [tipPct, setTipPct] = useState<number | 'custom'>(autoGrat ? settings.autoGratuityPct : 0)
  const [customTip, setCustomTip] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('Interac Debit')
  /** how many payments the remaining balance is being divided into */
  const [split, setSplit] = useState(1)
  const [tendered, setTendered] = useState('')
  /** `confirm`: the amount is keyed on the card machine by hand · `reader`: it was sent to a connected terminal */
  const [stage, setStage] = useState<null | 'confirm' | 'reader'>(null)
  const chargeId = useRef<string | null>(null)
  const [stopping, setStopping] = useState(false)
  const stopRef = useRef(false)
  const processing = stage !== null
  const mode = settings.terminal?.mode ?? 'standalone'
  const [change, setChange] = useState(0)
  const done = order.status === 'paid'

  // once the first payment is in, the tip is the one recorded with it
  const tip = started ? order.tip : tipPct === 'custom' ? round2(Math.max(0, Number(customTip) || 0)) : round2((tot.net * tipPct) / 100)
  const due = round2(tot.total + tip)
  const remaining = Math.max(0, round2(due - appliedTotal(payments)))
  const charge = split > 1 ? round2(remaining / split) : remaining
  // every cash payment is rounded to the nearest 5¢; the difference is recorded, not pushed onto the next guest
  const cashDue = roundCash(charge)
  const tenderedNum = Number(tendered) || 0
  const cashOk = method !== 'Cash' || tenderedNum >= cashDue

  const cash = method === 'Cash'
  const said = (settled: boolean, amount: number) => {
    if (settled) toast(`Order #${order.number} paid — ${money(due)}`)
    else toast(`${money(amount)} taken — ${money(round2(remaining - charge))} still to pay`, 'info')
  }
  /** Record a payment the cashier has in hand: cash, a gift card, or a card approved on a standalone machine. */
  const settle = () => {
    const payment: Payment = cash ? { method, amount: cashDue, rounding: round2(cashDue - charge) } : { method, amount: charge }
    setStage(null)
    setTendered('')
    setChange(cash ? round2(tenderedNum - cashDue) : 0)
    setSplit((n) => Math.max(1, n - 1))
    said(addPayment(order.id, payment, tip), payment.amount)
    if (cash && drawerConfig().kind !== 'none' && drawerConfig().auto) openDrawer().catch((e: Error) => toast(`Cash drawer: ${e.message}`, 'error'))
  }
  /** Send the amount to the connected terminal and wait for the guest's card. Nothing is recorded unless the processor approves it. */
  const sendToReader = async () => {
    setStage('reader')
    setStopping(false)
    stopRef.current = false
    chargeId.current = null
    try {
      await pendingChanges() // the cheque itself may still be on its way to the server
      let d = await request<ServerData>('POST', `orders/${order.id}/terminal`, { amount: charge, tip, method, reader: readerId() })
      chargeId.current = d.charge!.id
      if (stopRef.current) cancelReader() // "Cancel" was pressed while the payment was still being sent
      while (d.charge!.status === 'pending') {
        await new Promise((r) => setTimeout(r, 1000))
        try {
          d = await request<ServerData>('GET', `terminal/charges/${chargeId.current}`)
        } catch (e) {
          // a dropped connection does not mean the card failed: keep asking until the processor answers
          // (nor does a gateway that gave up on a long wait at the card machine)
          if (!(e instanceof ApiError) || (e.status !== 0 && e.status < 502)) throw e
        }
      }
      if (d.charge!.status === 'succeeded') {
        applyReply(d)
        setSplit((n) => Math.max(1, n - 1))
        setChange(0)
        said(!!d.settled, d.charge!.amount)
      } else toast(d.charge!.status === 'cancelled' ? 'Card payment cancelled — nothing was charged' : d.charge!.message || 'The card was declined', d.charge!.status === 'cancelled' ? 'info' : 'error')
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'The card payment could not be started', 'error')
    } finally {
      setStage(null)
    }
  }
  const cancelReader = () => {
    setStopping(true)
    stopRef.current = true
    if (chargeId.current) void request('POST', `terminal/charges/${chargeId.current}/cancel`).catch(() => {})
  }
  const take = () => {
    if (cash) settle()
    // a gift card has no processor behind it, and a standalone machine is not wired to the till
    else if (method === 'Gift Card' || mode === 'standalone') setStage('confirm')
    else void sendToReader()
  }

  if (done) {
    return (
      <Modal open onClose={onClose} width={760}>
        <div className="grid gap-6 md:grid-cols-[1fr_300px] md:gap-8">
          <div className="flex flex-col items-center justify-center py-2 text-center">
            <CheckCircle size={48} weight="fill" className="text-good" />
            <h2 className="mt-2 text-xl font-semibold">Payment complete</h2>
            <p className="mt-1 text-ink-2">
              Order #{order.number} · {money(round2(tot.total + order.tip))}
            </p>
            {change > 0 && (
              <div className="mt-4 rounded-lg bg-warn-soft px-6 py-3">
                <p className="text-[13px] font-medium text-warn">Change due</p>
                <p className="tnum text-[28px] leading-tight font-semibold text-ink">{money(change)}</p>
              </div>
            )}
            <p className="mt-5 mb-2 text-[13px] text-ink-2">Receipt</p>
            <div className="grid w-full max-w-sm gap-2">
              <Button size="lg" onClick={() => window.print()}>
                <Printer size={18} /> Print
              </Button>
            </div>
            <Button variant="primary" size="lg" className="mt-3 w-full max-w-sm" onClick={onClose}>
              New order
            </Button>
          </div>
          <Receipt order={order} />
        </div>
      </Modal>
    )
  }

  return (
    <Modal open onClose={processing ? () => {} : onClose} title={`${t('Pay')} · Order #${order.number}`} sub={order.tableId ? `Table ${order.tableId} · ${order.guests} guests` : `${order.type} ${order.customerName && '· ' + order.customerName}`} width={860}>
      <div className="grid gap-5 md:grid-cols-[280px_1fr] md:gap-6">
        {/* left: cheque */}
        <div className="md:border-r md:border-line md:pr-6">
          <div className="tnum space-y-1.5 text-sm">
            <Row label={`${t('Subtotal')} (${tot.items} items)`} value={money(tot.subtotal)} />
            {tot.discount > 0 && <Row label={t('Discount')} value={`-${money(tot.discount)}`} />}
            {tot.taxes.map((x) => (
              <Row key={x.name} label={`${x.name} ${x.rate}%`} value={money(x.amount)} />
            ))}
            <Row label={t('Tip')} value={money(tip)} />
          </div>
          <div className="my-3 border-t border-line" />
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">{t('Total')}</span>
            <span className="tnum text-2xl font-semibold">{money(due)}</span>
          </div>
          {payments.length > 0 && (
            <div className="tnum mt-3 space-y-1 border-t border-line pt-3 text-sm">
              {payments.map((p, i) => (
                <Row key={i} label={`Paid · ${p.method}`} value={`-${money(p.amount)}`} />
              ))}
              <div className="flex justify-between font-semibold text-brand">
                <span>Remaining</span>
                <span>{money(remaining)}</span>
              </div>
            </div>
          )}

          <p className="mt-5 mb-2 text-[13px] font-semibold text-ink-2">
            {t('Tip')} <span className="font-normal text-ink-3">· on pre-tax amount</span>
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {[...new Set([0, ...settings.tipPresets.filter((p) => p > 0)])].slice(0, 4).map((p) => (
              <button
                key={p}
                disabled={started}
                onClick={() => setTipPct(p)}
                className={clsx(
                  'min-h-11 rounded-lg px-1 py-1.5 text-center transition-colors disabled:opacity-50',
                  tipPct === p ? 'bg-brand text-on-brand' : 'bg-surface-2 hover:bg-surface-3',
                )}
              >
                <span className="block text-sm font-semibold">{p === 0 ? 'None' : `${p}%`}</span>
                {p > 0 && <span className="tnum block text-[11px] opacity-75">{money((tot.net * p) / 100)}</span>}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <button
              disabled={started}
              onClick={() => setTipPct('custom')}
              className={clsx('h-10 rounded-lg px-3 text-[13px] font-semibold disabled:opacity-50', tipPct === 'custom' ? 'bg-brand text-on-brand' : 'bg-surface-2 hover:bg-surface-3')}
            >
              Custom
            </button>
            {tipPct === 'custom' && !started && (
              <input
                autoFocus
                inputMode="decimal"
                value={customTip}
                onChange={(e) => setCustomTip(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="0.00"
                aria-label="Custom tip amount"
                className="tnum h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm focus:border-brand focus:outline-none"
              />
            )}
          </div>
          {started && <p className="mt-2 text-xs text-ink-2">Tip of {money(order.tip)} was set with the first payment.</p>}
          {autoGrat && !started && <p className="mt-2 text-xs text-ink-2">Auto-gratuity of {settings.autoGratuityPct}% suggested for parties of {settings.autoGratuityParty}+.</p>}
        </div>

        {/* right: tender */}
        <div className="relative">
          {stage === 'reader' && (
            <div role="status" className="absolute inset-0 z-10 flex animate-fade flex-col items-center justify-center bg-surface text-center">
              <CircleNotch size={32} className="animate-spin text-brand" />
              <p className="mt-4 text-lg font-semibold">Tap, insert or swipe</p>
              <p className="tnum mt-1 text-ink-2">
                {money(charge)} · waiting for the card on the terminal…
              </p>
              {mode === 'simulated' && <p className="mt-2 rounded-md bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">Demo terminal — no card is charged</p>}
              <Button className="mt-5" disabled={stopping} onClick={cancelReader}>
                {stopping ? 'Stopping — waiting for the terminal…' : 'Cancel payment'}
              </Button>
            </div>
          )}
          {stage === 'confirm' && (
            <div role="alertdialog" aria-label="Confirm card payment" className="absolute inset-0 z-10 flex animate-fade flex-col items-center justify-center bg-surface text-center">
              <ContactlessPayment size={34} className="text-brand" />
              <p className="mt-3 text-[13px] font-medium text-ink-2">{method === 'Gift Card' ? 'Redeem on the gift card' : `Enter on the card machine · ${method}`}</p>
              <p className="tnum text-[34px] leading-tight font-semibold">{money(charge)}</p>
              <p className="mt-1 max-w-xs text-[13px] text-ink-2">{method === 'Gift Card' ? 'Confirm once the amount has been taken off the card.' : 'Confirm only after the machine shows APPROVED.'}</p>
              <div className="mt-5 grid w-full max-w-xs gap-2">
                <Button variant="primary" size="lg" onClick={settle}>
                  <CheckCircle size={18} weight="fill" /> Approved — record payment
                </Button>
                <Button size="lg" onClick={() => setStage(null)}>
                  Declined or cancelled
                </Button>
              </div>
            </div>
          )}
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-[13px] font-semibold text-ink-2">{started ? 'Split the balance' : 'Split cheque'}</p>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  onClick={() => setSplit(n)}
                  className={clsx(
                    'flex h-10 min-w-11 items-center justify-center gap-1 rounded-lg px-2.5 text-[13px] font-semibold transition-colors disabled:opacity-50',
                    split === n ? 'bg-brand text-on-brand' : 'bg-surface-2 hover:bg-surface-3',
                  )}
                >
                  {n === 1 ? 'No split' : (
                    <>
                      <UsersThree size={14} /> {n}
                    </>
                  )}
                </button>
              ))}
            </div>
          </div>
          {split > 1 && (
            <p className="mb-3 text-[13px] font-medium text-info">
              {split} payments to go · {money(charge)} this one
            </p>
          )}
          {change > 0 && (
            <p role="status" className="mb-3 rounded-lg bg-warn-soft px-3 py-2 text-sm font-semibold text-ink">
              Change due from the last payment: <span className="tnum">{money(change)}</span>
            </p>
          )}

          <div className="grid grid-cols-3 gap-2">
            {METHODS.map((m) => (
              <button
                key={m.id}
                aria-pressed={method === m.id}
                onClick={() => setMethod(m.id)}
                className={clsx(
                  'flex h-16 flex-col items-center justify-center gap-1 rounded-lg text-[13px] font-semibold transition-colors',
                  method === m.id ? 'bg-brand text-on-brand' : 'bg-surface-2 text-ink hover:bg-surface-3',
                )}
              >
                <m.icon size={22} weight={method === m.id ? 'fill' : 'regular'} />
                {m.label}
              </button>
            ))}
          </div>

          {method === 'Cash' ? (
            <div className="mt-4">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-ink-2">
                  Cash due {cashDue !== charge && <span className="text-ink-3">(rounded to nearest 5¢)</span>}
                </span>
                <span className="tnum text-lg font-semibold">{money(cashDue)}</span>
              </div>
              <div className="mt-2 flex gap-1.5">
                {[cashDue, ...[5, 10, 20, 50, 100].map((b) => Math.ceil(cashDue / b) * b)]
                  .filter((v, i, a) => a.indexOf(v) === i)
                  .slice(0, 5)
                  .map((v, i) => (
                    <button
                      key={v}
                      onClick={() => setTendered(v.toFixed(2))}
                      className={clsx('tnum h-11 min-w-0 flex-1 rounded-lg text-sm font-semibold transition-colors', tenderedNum === v ? 'bg-brand text-on-brand' : 'bg-surface-2 hover:bg-surface-3')}
                    >
                      {i === 0 ? 'Exact' : `$${v}`}
                    </button>
                  ))}
              </div>
              <div className="mt-2 flex items-center gap-3">
                <input
                  inputMode="decimal"
                  value={tendered}
                  onChange={(e) => setTendered(e.target.value.replace(/[^\d.]/g, ''))}
                  placeholder="Amount tendered"
                  aria-label="Amount tendered"
                  className="tnum h-11 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-base focus:border-brand focus:outline-none"
                />
                <div className="text-right">
                  <p className="text-xs text-ink-2">Change</p>
                  <p className="tnum text-lg font-semibold">{money(Math.max(0, tenderedNum - cashDue))}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex items-start gap-2.5 text-[13px] text-ink-2">
              <ContactlessPayment size={20} className="mt-px shrink-0 text-ink-3" />
              {method === 'Gift Card'
                ? 'Swipe or scan the gift card. Any remaining balance can be paid with another method.'
                : mode === 'standalone'
                  ? 'Key this amount on the card machine. The payment is recorded when you confirm the machine approved it.'
                  : mode === 'simulated'
                    ? 'Demo terminal: the payment is approved after a few seconds and no card is charged.'
                    : 'The amount is sent to the card machine. The payment is recorded when the machine approves it, with the card the guest used.'}
            </div>
          )}

          <Button variant="primary" size="xl" className="mt-5 w-full" disabled={!cashOk || processing} onClick={take}>
            <span className="flex w-full items-center justify-between">
              <span>{method === 'Cash' ? 'Accept cash' : 'Charge'}</span> <span className="tnum">{money(method === 'Cash' ? cashDue : charge)}</span>
            </span>
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-ink-2">
      <span>{label}</span>
      <span className="text-ink">{value}</span>
    </div>
  )
}
