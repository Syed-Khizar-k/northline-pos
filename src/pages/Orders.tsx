import { ArrowCounterClockwise, Bag, CashRegister, Check, ForkKnife, MagnifyingGlass, Moped, PencilSimple, Printer, Prohibit, Receipt as ReceiptIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { WaitingOrders } from '../components/GuestOrdering'
import { PaymentModal, Receipt } from '../components/Payment'
import { Badge, Button, Drawer, Empty, Input, Page, PageHeader, Segmented, TableCard, td, th, tr } from '../components/ui'
import { can } from '../config'
import { confirm } from '../lib/confirm'
import { fmtTime, money, round2 } from '../lib/format'
import { useT } from '../lib/i18n'
import { orderTotals, taxCode } from '../lib/tax'
import { useCurrentUser, useStore } from '../store'
import type { Order } from '../types'

const STATUS_TONE = { open: 'info', paid: 'good', void: 'neutral', refunded: 'bad' } as const
const KITCHEN_LABEL = { none: '—', new: 'In queue', preparing: 'Preparing', ready: 'Ready', served: 'Served' } as const
type Filter = 'all' | 'open' | 'paid' | 'online'

export default function Orders() {
  const t = useT()
  const nav = useNavigate()
  const orders = useStore((s) => s.orders)
  const employees = useStore((s) => s.employees)
  const province = useStore((s) => taxCode(s.settings))
  const user = useCurrentUser()
  const { loadOrder, setOrderStatus, channelAction, toast } = useStore.getState()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [selId, setSelId] = useState<string | null>(null)
  const [payId, setPayId] = useState<string | null>(null)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return orders
      .filter((o) => (filter === 'all' ? true : filter === 'online' ? o.source !== 'POS' : filter === 'open' ? o.status === 'open' : o.status !== 'open'))
      .filter((o) => !s || String(o.number).includes(s) || o.customerName.toLowerCase().includes(s) || (o.tableId ?? '').toLowerCase().includes(s))
      .sort((a, b) => b.createdAt - a.createdAt)
  }, [orders, filter, q])

  const sel = orders.find((o) => o.id === selId)
  const count = (f: (o: Order) => boolean) => orders.filter(f).length
  const serverName = (id: string) => employees.find((e) => e.id === id)?.name ?? '—'

  const voidOrder = async (o: Order) => {
    const taken = round2(o.payments.reduce((s, p) => s + p.amount, 0))
    const ok = await confirm({
      title: `Void order #${o.number}?`,
      body: `${money(orderTotals(o, province).total)} will be removed from sales${o.tableId ? ` and table ${o.tableId} released` : ''}.${taken > 0 ? ` ${money(taken)} has already been taken on this cheque and must be returned to the guest.` : ''} This cannot be undone.`,
      confirmLabel: 'Void order',
      danger: true,
    })
    if (!ok) return
    if (setOrderStatus(o.id, 'void')) toast(`Order #${o.number} voided`, 'info')
    else toast(`Order #${o.number} is no longer open`, 'error')
    setSelId(null)
  }
  /** An order from a delivery app: the app holds the money, so it is answered and handed over, never paid here. */
  const answer = async (o: Order, action: 'accept' | 'reject' | 'complete') => {
    if (action === 'reject' && !(await confirm({ title: `Reject ${o.source} order #${o.number}?`, body: `${o.source} will show the guest that the restaurant could not take the order. This cannot be undone.`, confirmLabel: 'Reject order', danger: true }))) return
    if (await channelAction(o.id, action)) toast(action === 'accept' ? `Order #${o.number} accepted — sent to the kitchen` : action === 'reject' ? `Order #${o.number} rejected` : `Order #${o.number} handed over`, action === 'reject' ? 'info' : 'success')
    if (action !== 'accept') setSelId(null)
  }
  const refundOrder = async (o: Order) => {
    const paid = round2(o.payments.reduce((s, p) => s + p.amount, 0))
    const ok = await confirm({
      title: `Refund order #${o.number}?`,
      body: `${money(paid)} will be returned to ${[...new Set(o.payments.map((p) => p.method))].join(' and ') || 'the original tender'}. This cannot be undone.`,
      confirmLabel: 'Refund',
      danger: true,
    })
    if (!ok) return
    if (setOrderStatus(o.id, 'refunded')) toast(`Order #${o.number} refunded`, 'info')
    else toast(`Order #${o.number} cannot be refunded`, 'error')
  }

  return (
    <Page>
      <PageHeader title={t('Orders')} sub="Every cheque from today — open, paid, voided and refunded — from the floor, takeout counter, table QR codes, the menu link and delivery apps.">
        <div className="relative w-full sm:w-60">
          <MagnifyingGlass size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order #, table or guest" className="pl-9" />
        </div>
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `All · ${orders.length}` },
            { value: 'open', label: `Open · ${count((o) => o.status === 'open')}` },
            { value: 'paid', label: `Paid & closed · ${count((o) => o.status !== 'open')}` },
            { value: 'online', label: `Online & apps · ${count((o) => o.source !== 'POS' && o.status === 'open')}` },
          ]}
        />
      </PageHeader>

      <WaitingOrders />

      <TableCard>
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Order</th>
                <th className={`${th} hidden md:table-cell`}>Type</th>
                <th className={th}>Guest / Table</th>
                <th className={`${th} hidden lg:table-cell`}>Server</th>
                <th className={`${th} hidden lg:table-cell`}>Items</th>
                <th className={`${th} hidden md:table-cell`}>Kitchen</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => {
                const Icon = o.type === 'dine-in' ? ForkKnife : o.type === 'takeout' ? Bag : Moped
                const tot = orderTotals(o, province)
                return (
                  <tr key={o.id} className={`${tr} cursor-pointer`} onClick={() => setSelId(o.id)}>
                    <td className={`${td} tnum`}>
                      <span className="font-semibold">#{o.number}</span>
                      <span className="block text-xs whitespace-nowrap text-ink-2">{fmtTime(o.createdAt)}</span>
                    </td>
                    <td className={`${td} hidden md:table-cell`}>
                      <span className="inline-flex items-center gap-1.5 capitalize">
                        <Icon size={16} className="text-ink-2" /> {o.type}
                        {o.source !== 'POS' && <Badge tone="info">{o.source}</Badge>}
                      </span>
                    </td>
                    <td className={td}>
                      {o.tableId ? (
                        <span className="whitespace-nowrap">
                          <span className="hidden sm:inline">Table </span>
                          {o.tableId} · {o.guests} guests
                          {o.customerName && <span className="block text-xs text-ink-2">{o.customerName}</span>}
                        </span>
                      ) : (
                        o.customerName || '—'
                      )}
                      <span className="block text-xs text-ink-2 md:hidden">
                        {o.source !== 'POS' ? o.source : o.type === 'dine-in' ? 'Dine-in' : o.type === 'takeout' ? 'Takeout' : 'Delivery'}
                        {o.status === 'open' && o.kitchen !== 'none' && ` · ${KITCHEN_LABEL[o.kitchen].toLowerCase()}`}
                      </span>
                    </td>
                    <td className={`${td} hidden text-ink-2 lg:table-cell`}>{serverName(o.serverId).split(' ')[0]}</td>
                    <td className={`${td} tnum hidden text-ink-2 lg:table-cell`}>{tot.items}</td>
                    <td className={`${td} hidden text-ink-2 md:table-cell`}>{o.status === 'open' || (o.status === 'paid' && o.kitchen !== 'served') ? KITCHEN_LABEL[o.kitchen] : '—'}</td>
                    <td className={td}>
                      {o.status === 'open' && o.ext?.state === 'pending' ? (
                        <Badge tone="warn">Needs answer</Badge>
                      ) : (
                        <Badge tone={STATUS_TONE[o.status]} className="capitalize">
                          {o.status}
                        </Badge>
                      )}
                    </td>
                    <td className={`${td} tnum text-right font-semibold`}>{money(tot.total)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        {list.length === 0 && <Empty icon={<ReceiptIcon size={24} />} title="No orders here" sub="Try a different filter or search term." />}
      </TableCard>

      <Drawer
        open={!!sel}
        onClose={() => setSelId(null)}
        title={sel ? `Order #${sel.number}` : ''}
        footer={
          sel &&
          (sel.status === 'open' && sel.ext ? (
            sel.ext.state === 'pending' ? (
              <>
                <Button className="flex-1" size="lg" variant="danger" onClick={() => answer(sel, 'reject')}>
                  <Prohibit size={18} /> Reject
                </Button>
                <Button className="flex-1" size="lg" variant="primary" onClick={() => answer(sel, 'accept')}>
                  <Check size={18} weight="bold" /> Accept
                </Button>
              </>
            ) : (
              <Button className="flex-1" size="lg" variant="primary" onClick={() => answer(sel, 'complete')}>
                <Check size={18} weight="bold" /> {sel.type === 'delivery' ? 'Handed to courier' : 'Picked up'}
              </Button>
            )
          ) : sel.status === 'open' ? (
            <>
              <Button
                className="flex-1"
                size="lg"
                onClick={() => {
                  loadOrder(sel.id)
                  nav('/pos')
                }}
              >
                <PencilSimple size={18} /> Edit
              </Button>
              <Button className="flex-1" size="lg" variant="primary" onClick={() => {
                  setPayId(sel.id)
                  setSelId(null)
                }}>
                <CashRegister size={18} /> {t('Pay')}
              </Button>
            </>
          ) : (
            <>
              <Button className="flex-1" size="lg" onClick={() => window.print()}>
                <Printer size={18} /> Reprint
              </Button>
              {sel.status === 'paid' && (
                <Button
                  className="flex-1"
                  size="lg"
                  variant="danger"
                  disabled={!can(user?.role, 'refund')}
                  title={can(user?.role, 'refund') ? undefined : 'Manager approval required'}
                  onClick={() => refundOrder(sel)}
                >
                  <ArrowCounterClockwise size={18} /> Refund
                </Button>
              )}
            </>
          ))
        }
      >
        {sel && (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[sel.status]} className="capitalize">
                {sel.status}
              </Badge>
              <Badge className="capitalize">{sel.type}</Badge>
              {sel.source !== 'POS' && <Badge tone="info">{sel.source}</Badge>}
              {sel.status === 'open' && !sel.ext && can(user?.role, 'void') && (
                <button className="ml-auto inline-flex h-9 items-center gap-1 text-[13px] font-semibold text-bad hover:underline" onClick={() => voidOrder(sel)}>
                  <Prohibit size={14} /> Void order
                </button>
              )}
            </div>
            {sel.ext && (
              <div className="mb-4 rounded-lg bg-surface-2 px-3 py-2.5 text-[13px] text-ink-2">
                <p>
                  <b className="text-ink">{sel.source}</b>
                  {sel.ext.display && <> · pickup code <b className="tnum text-ink">{sel.ext.display}</b></>}
                  {sel.ext.test && <> · sample order</>}
                </p>
                {sel.ext.note && <p className="mt-1 font-medium text-warn">{sel.ext.note}</p>}
                <p className="mt-1">
                  {sel.status !== 'open'
                    ? `Paid through ${sel.source} — nothing was collected at the till.`
                    : sel.ext.state === 'pending'
                      ? 'Accept to send it to the kitchen, or reject it if you cannot make it.'
                      : `The guest paid in the app. Mark it handed over when the ${sel.type === 'delivery' ? 'courier' : 'guest'} collects it.`}
                </p>
                {sel.ext.state === 'accepted' && sel.status === 'open' && (
                  <button className="mt-1.5 inline-flex h-8 items-center gap-1 font-semibold text-bad hover:underline" onClick={() => answer(sel, 'reject')}>
                    <Prohibit size={14} /> Cancel this order
                  </button>
                )}
              </div>
            )}
            <Receipt order={sel} />
          </>
        )}
      </Drawer>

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
