import { CheckCircle, EnvelopeSimple, Printer, X } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { confirm } from '../lib/confirm'
import { fmtDate, money } from '../lib/format'
import { useStore } from '../store'
import type { InventoryItem, PurchaseOrder } from '../types'
import { Badge, Button, Card, Input, Modal } from './ui'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const qtyText = (n: number) => String(Math.round(n * 100) / 100)

/** A purchase order as a page to print, or to save as a PDF and send to the supplier. */
function printPurchaseOrder(p: PurchaseOrder): boolean {
  const s = useStore.getState().settings
  const w = window.open('', '_blank')
  if (!w) return false
  const rows = p.lines.map((l) => `<tr><td>${esc(l.name)}</td><td class="n">${qtyText(l.qty)} ${esc(l.unit)}</td><td class="n">${money(l.unitCost)}</td><td class="n">${money(l.qty * l.unitCost)}</td></tr>`).join('')
  w.document.open()
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(p.number)} — ${esc(p.supplier)}</title><style>
    body{margin:0;padding:14mm;font-family:Inter,system-ui,-apple-system,'Segoe UI',sans-serif;color:#111;font-size:11pt}
    h1{font-size:18pt;margin:0 0 1mm} .m{color:#555;font-size:10pt;line-height:1.5}
    .top{display:flex;justify-content:space-between;gap:10mm;margin-bottom:8mm}
    table{width:100%;border-collapse:collapse;margin-top:4mm} th{font-size:9pt;text-align:left;color:#555;border-bottom:1.5px solid #111;padding:2mm 1mm}
    td{padding:2.2mm 1mm;border-bottom:1px solid #ddd} .n{text-align:right;white-space:nowrap} tfoot td{border:0;font-weight:700;padding-top:3mm}
    @page{margin:10mm} @media print{body{padding:0}}
  </style></head><body>
    <div class="top"><div><h1>Purchase order ${esc(p.number)}</h1><div class="m">${fmtDate(p.createdAt, { year: 'numeric', month: 'long', day: 'numeric' })}<br>Ordered by ${esc(p.createdBy)}</div></div>
    <div class="m" style="text-align:right"><b style="color:#111">${esc(s.restaurantName)}</b><br>${esc(s.address)}<br>${esc(s.phone)}</div></div>
    <div class="m">To</div><div style="font-size:13pt;font-weight:600">${esc(p.supplier)}</div>${p.email ? `<div class="m">${esc(p.email)}</div>` : ''}
    <table><thead><tr><th>Item</th><th class="n">Quantity</th><th class="n">Unit price</th><th class="n">Amount</th></tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><td colspan="3" class="n">Estimated total before tax</td><td class="n">${money(p.total)}</td></tr></tfoot></table>
    ${p.note ? `<p class="m" style="margin-top:6mm"><b>Note:</b> ${esc(p.note)}</p>` : ''}
  </body></html>`)
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 300)
  return true
}

interface Draft {
  supplier: string
  email: string
  note: string
  on: boolean
  lines: { item: InventoryItem; qty: number }[]
}

/** Build one order per supplier from everything under par. Quantities start at what brings each item back to par. */
export function NewPurchaseOrders({ onClose }: { onClose: () => void }) {
  const inventory = useStore((s) => s.inventory)
  const emails = useStore((s) => s.supplierEmails)
  const emailReady = useStore((s) => s.emailReady)
  const { createPurchaseOrders, toast } = useStore.getState()
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<Draft[]>(() => {
    // what is already on order counts as coming, so it is not ordered twice
    const coming = new Map<string, number>()
    for (const p of useStore.getState().purchaseOrders) if (p.status === 'ordered') for (const l of p.lines) coming.set(l.itemId, (coming.get(l.itemId) ?? 0) + l.qty)
    const need = (i: InventoryItem) => Math.round((i.par - i.onHand - (coming.get(i.id) ?? 0)) * 100) / 100
    const by = new Map<string, InventoryItem[]>()
    for (const i of inventory) if (need(i) > 0) by.set(i.supplier, [...(by.get(i.supplier) ?? []), i])
    return [...by].map(([supplier, items]) => ({ supplier, email: emails[supplier || 'No supplier'] ?? '', note: '', on: true, lines: items.map((item) => ({ item, qty: need(item) })) }))
  })
  const patch = (i: number, p: Partial<Draft>) => setDrafts((d) => d.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const chosen = drafts.filter((d) => d.on && d.lines.some((l) => l.qty > 0))
  const total = chosen.reduce((s, d) => s + d.lines.reduce((a, l) => a + l.qty * l.item.unitCost, 0), 0)
  const badEmail = chosen.some((d) => d.email.trim() && !/^\S+@\S+\.\S+$/.test(d.email.trim()))

  const create = async () => {
    setBusy(true)
    const made = await createPurchaseOrders(chosen.map((d) => ({ supplier: d.supplier, email: d.email.trim(), note: d.note.trim(), lines: d.lines.filter((l) => l.qty > 0).map((l) => ({ itemId: l.item.id, qty: l.qty })) })))
    setBusy(false)
    if (!made) return
    const sent = made.filter((p) => p.emailed).length
    const failed = made.filter((p) => p.email && !p.emailed).length
    toast(`${made.length} purchase ${made.length === 1 ? 'order' : 'orders'} created${sent ? ` · ${sent} emailed` : ''}`)
    if (failed) toast(`${failed} could not be emailed — print ${failed === 1 ? 'it' : 'them'} from the list instead`, 'error')
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New purchase orders"
      sub="One order per supplier, for everything under par. Change any quantity before creating."
      width={680}
      footer={
        <>
          <span className="tnum mr-auto w-full text-sm text-ink-2 sm:w-auto">
            Estimated total <b className="text-ink">{money(total)}</b> + tax
          </span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !chosen.length || badEmail} onClick={() => void create()}>
            Create {chosen.length} {chosen.length === 1 ? 'order' : 'orders'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {drafts.length === 0 && <p className="rounded-xl bg-surface-2 px-4 py-6 text-center text-sm text-ink-2">Everything under par is already on order. Mark those orders received when they arrive.</p>}
        {drafts.map((d, i) => (
          <div key={d.supplier} className={`rounded-xl border border-line p-3 ${d.on ? '' : 'opacity-50'}`}>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={d.on} onChange={(e) => patch(i, { on: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" />
                {d.supplier || 'No supplier'}
              </label>
              <span className="tnum text-[13px] text-ink-2">{money(d.lines.reduce((a, l) => a + l.qty * l.item.unitCost, 0))}</span>
            </div>
            {d.on && (
              <>
                <ul className="mt-2 divide-y divide-line">
                  {d.lines.map((l, j) => (
                    <li key={l.item.id} className="flex items-center gap-3 py-1.5 text-sm">
                      <span className="min-w-0 flex-1 truncate">{l.item.name}</span>
                      <span className="hidden text-xs text-ink-3 sm:inline">has {qtyText(l.item.onHand)}, par {qtyText(l.item.par)}</span>
                      <Input
                        aria-label={`${l.item.name} quantity`}
                        type="number"
                        min="0"
                        step="any"
                        value={l.qty || ''}
                        onChange={(e) => patch(i, { lines: d.lines.map((x, k) => (k === j ? { ...x, qty: Math.max(0, Number(e.target.value) || 0) } : x)) })}
                        className="tnum !h-8 w-20 text-right"
                      />
                      <span className="w-10 text-xs text-ink-2">{l.item.unit}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <Input aria-label={`${d.supplier} email`} type="email" value={d.email} onChange={(e) => patch(i, { email: e.target.value })} placeholder={emailReady ? "Supplier's email (optional) — the order is emailed" : "Supplier's email (optional)"} className="!h-9" />
                  <Input aria-label={`${d.supplier} note`} maxLength={300} value={d.note} onChange={(e) => patch(i, { note: e.target.value })} placeholder="Note to the supplier (optional)" className="!h-9" />
                </div>
              </>
            )}
          </div>
        ))}
        <p className="text-xs text-ink-3">
          {emailReady
            ? 'An order with an email address is emailed to the supplier as soon as it is created. Every order can also be printed or saved as a PDF from the list.'
            : 'Email is not set up on this system, so nothing is emailed. Print each order, or save it as a PDF, from the list and send it yourself.'}{' '}
          Stock goes up when you mark the order received.
        </p>
      </div>
    </Modal>
  )
}

/** Orders made so far: print, mark received (which adds the delivery to stock) or cancel. */
export function PurchaseOrderList() {
  const all = useStore((s) => s.purchaseOrders)
  const { purchaseOrderAction, toast } = useStore.getState()
  const [receiving, setReceiving] = useState<PurchaseOrder | null>(null)
  const [got, setGot] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const [older, setOlder] = useState(false)
  const open = useMemo(() => all.filter((p) => p.status === 'ordered'), [all])
  const done = useMemo(() => all.filter((p) => p.status !== 'ordered'), [all])
  if (!all.length) return null

  const cancel = async (p: PurchaseOrder) => {
    if (!(await confirm({ title: `Cancel ${p.number}?`, body: `The order to ${p.supplier} is marked cancelled and nothing is added to stock. Tell the supplier yourself if it was already sent.`, confirmLabel: 'Cancel order', danger: true }))) return
    if (await purchaseOrderAction(p.id, 'cancel')) toast(`${p.number} cancelled`, 'info')
  }
  const receive = async () => {
    if (!receiving) return
    setBusy(true)
    const ok = await purchaseOrderAction(receiving.id, 'receive', got)
    setBusy(false)
    if (ok) {
      toast(`${receiving.number} received — stock updated`)
      setReceiving(null)
    }
  }
  const row = (p: PurchaseOrder) => (
    <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
      <div className="min-w-0 flex-1 basis-56">
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
          <span className="tnum">{p.number}</span> · {p.supplier}
          <Badge tone={p.status === 'ordered' ? 'warn' : p.status === 'received' ? 'good' : 'neutral'}>{p.status === 'ordered' ? 'On order' : p.status === 'received' ? 'Received' : 'Cancelled'}</Badge>
          {p.emailed && (
            <span className="inline-flex items-center gap-1 text-xs font-normal text-ink-2" title={`Emailed to ${p.email}`}>
              <EnvelopeSimple size={13} /> emailed
            </span>
          )}
        </p>
        <p className="mt-0.5 truncate text-xs text-ink-2">
          {fmtDate(p.createdAt)} · {p.lines.length} {p.lines.length === 1 ? 'item' : 'items'} · {money(p.total)} · {p.lines.map((l) => `${qtyText(l.qty)} ${l.unit} ${l.name}`).join(', ')}
        </p>
      </div>
      <Button onClick={() => !printPurchaseOrder(p) && toast('Allow pop-ups for this page to print', 'error')}>
        <Printer size={16} /> Print
      </Button>
      {p.status === 'ordered' && (
        <>
          <Button
            variant="primary"
            onClick={() => {
              setGot(Object.fromEntries(p.lines.map((l) => [l.itemId, l.qty])))
              setReceiving(p)
            }}
          >
            <CheckCircle size={16} /> Receive
          </Button>
          <Button onClick={() => void cancel(p)} aria-label={`Cancel ${p.number}`}>
            <X size={16} />
          </Button>
        </>
      )}
    </li>
  )

  return (
    <Card className="mb-3 sm:mb-4" pad={false}>
      <div className="flex items-center justify-between px-3 pt-3 sm:px-4">
        <h3 className="text-[15px] font-semibold">Purchase orders</h3>
        <p className="text-xs text-ink-2">{open.length} on order</p>
      </div>
      {open.length > 0 ? <ul className="mt-1 divide-y divide-line">{open.map(row)}</ul> : <p className="px-3 py-3 text-[13px] text-ink-2 sm:px-4">Nothing on order.</p>}
      {done.length > 0 && (
        <div className="border-t border-line">
          <button onClick={() => setOlder((v) => !v)} className="w-full px-3 py-2 text-left text-[13px] font-semibold text-ink-2 hover:text-ink sm:px-4">
            {older ? 'Hide' : 'Show'} {done.length} received or cancelled
          </button>
          {older && <ul className="divide-y divide-line border-t border-line">{done.map(row)}</ul>}
        </div>
      )}

      {receiving && (
        <Modal
          open
          onClose={() => setReceiving(null)}
          title={`Receive ${receiving.number}`}
          sub={`From ${receiving.supplier}. Enter what actually arrived; it is added to stock.`}
          width={520}
          footer={
            <>
              <Button onClick={() => setReceiving(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={() => void receive()}>
                Add to stock
              </Button>
            </>
          }
        >
          <ul className="divide-y divide-line">
            {receiving.lines.map((l) => (
              <li key={l.itemId} className="flex items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{l.name}</span>
                <span className="text-xs text-ink-3">ordered {qtyText(l.qty)}</span>
                <Input aria-label={`${l.name} received`} type="number" min="0" step="any" value={got[l.itemId] ?? ''} onChange={(e) => setGot({ ...got, [l.itemId]: Math.max(0, Number(e.target.value) || 0) })} className="tnum !h-9 w-24 text-right" />
                <span className="w-10 text-xs text-ink-2">{l.unit}</span>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </Card>
  )
}
