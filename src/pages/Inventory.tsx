import { ClipboardText, MagnifyingGlass, Minus, Package, PencilSimple, Plus, ShoppingCart, Trash } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Stat } from '../components/charts'
import { Badge, Button, Empty, Field, Input, Modal, Page, PageHeader, Segmented, TableCard, td, th, tr } from '../components/ui'
import { uuid } from '../lib/api'
import { confirm } from '../lib/confirm'
import { dateKey, downloadCsv, fmtDate, money, money0 } from '../lib/format'
import { useT } from '../lib/i18n'
import { NewPurchaseOrders, PurchaseOrderList } from '../components/PurchaseOrders'
import { useStore } from '../store'
import type { InventoryItem } from '../types'

const level = (i: InventoryItem) => (i.onHand === 0 ? 'out' : i.onHand <= i.par * 0.5 ? 'low' : i.onHand < i.par ? 'ok' : 'full')

export default function Inventory() {
  const t = useT()
  const inventory = useStore((s) => s.inventory)
  const { adjustStock, saveStockItem, removeStockItem, toast } = useStore.getState()
  /** the stock item being added (`isNew`) or changed */
  const [form, setForm] = useState<(InventoryItem & { isNew: boolean }) | null>(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'low'>('all')
  const [poOpen, setPoOpen] = useState(false)

  const list = useMemo(
    () =>
      inventory
        .filter((i) => i.name.toLowerCase().includes(q.toLowerCase()) || i.supplier.toLowerCase().includes(q.toLowerCase()))
        .filter((i) => filter === 'all' || ['out', 'low'].includes(level(i))),
    [inventory, q, filter],
  )
  const value = inventory.reduce((s, i) => s + i.onHand * i.unitCost, 0)
  const reorder = inventory.filter((i) => i.onHand < i.par)
  const lowCount = inventory.filter((i) => level(i) === 'low').length
  const outCount = inventory.filter((i) => level(i) === 'out').length
  const poTotal = reorder.reduce((s, i) => s + (i.par - i.onHand) * i.unitCost, 0)
  const categories = [...new Set(inventory.map((i) => i.category))].sort()
  const suppliers = [...new Set(inventory.map((i) => i.supplier).filter(Boolean))].sort()
  const amount = (n: number) => Number.isFinite(n) && n >= 0
  const formOk = !!form && form.name.trim().length > 0 && amount(form.onHand) && amount(form.par) && amount(form.unitCost)
  const save = () => {
    if (!form || !formOk) return
    const { isNew, ...item } = form
    saveStockItem({ ...item, name: item.name.trim(), category: item.category.trim() || 'Pantry', unit: item.unit.trim() || 'each', supplier: item.supplier.trim() })
    toast(isNew ? `${item.name.trim()} added to stock` : `${item.name.trim()} saved`)
    setForm(null)
  }
  const remove = async () => {
    if (!form) return
    const ok = await confirm({ title: `Remove ${form.name}?`, body: 'It is no longer tracked or counted. This cannot be undone.', confirmLabel: 'Remove', danger: true })
    if (!ok) return
    removeStockItem(form.id)
    toast(`${form.name} removed`)
    setForm(null)
  }
  const num = (v: string) => (v === '' ? 0 : Number(v))
  const shown = (n: number) => (Number.isFinite(n) && n !== 0 ? n : '')

  return (
    <Page>
      <PageHeader title={t('Inventory')} sub="Stock on hand against par levels, updated as items are counted.">
        <Button
          onClick={() =>
            downloadCsv('inventory-count.csv', [['Item', 'Category', 'On hand', 'Unit', 'Par', 'Unit cost', 'Supplier'], ...inventory.map((i) => [i.name, i.category, i.onHand, i.unit, i.par, i.unitCost, i.supplier])])
          }
        >
          <ClipboardText size={16} /> Count sheet
        </Button>
        <Button onClick={() => setPoOpen(true)} disabled={!reorder.length}>
          <ShoppingCart size={16} /> Purchase order
        </Button>
        <Button variant="primary" onClick={() => setForm({ isNew: true, id: uuid(), name: '', category: categories[0] ?? 'Pantry', unit: 'each', onHand: 0, par: 0, unitCost: 0, supplier: '', lastCount: dateKey(new Date()) })}>
          <Plus size={16} weight="bold" /> Add item
        </Button>
      </PageHeader>

      <div className="mb-3 grid grid-cols-2 gap-3 sm:mb-4 sm:gap-4 xl:grid-cols-4">
        <Stat label="Stock value" value={money0(value)} hint={`${inventory.length} tracked items`} />
        <Stat label="Low stock" value={String(lowCount)} hint="At or below 50% of par" />
        <Stat label="Out of stock" value={String(outCount)} hint="Reorder before next service" />
        <Stat label="Suggested order" value={money0(poTotal)} hint={`${reorder.length} items below par`} />
      </div>

      <PurchaseOrderList />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <MagnifyingGlass size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search item or supplier" className="pl-9" />
        </div>
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All items' }, { value: 'low', label: `Needs attention · ${lowCount + outCount}` }]} />
      </div>

      <TableCard>
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Item</th>
                <th className={`${th} hidden lg:table-cell`}>Supplier</th>
                <th className={th}>On hand</th>
                <th className={`${th} hidden sm:table-cell`}>Status</th>
                <th className={`${th} hidden text-right xl:table-cell`}>Unit cost</th>
                <th className={`${th} hidden text-right md:table-cell`}>Value</th>
                <th className={`${th} hidden xl:table-cell`}>Last count</th>
                <th className={`${th} text-right`}>Adjust</th>
              </tr>
            </thead>
            <tbody>
              {list.map((i) => {
                const lv = level(i)
                return (
                  <tr key={i.id} className={tr}>
                    <td className={td}>
                      <p className="font-medium">{i.name}</p>
                      <p className="text-xs text-ink-2">{i.category}</p>
                    </td>
                    <td className={`${td} hidden text-ink-2 lg:table-cell`}>{i.supplier}</td>
                    <td className={td}>
                      <div className="flex flex-col gap-1 md:flex-row md:items-center md:gap-3">
                        <div className="order-2 h-1.5 w-20 overflow-hidden rounded-full bg-surface-2 md:order-none md:w-28">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${i.par > 0 ? Math.min(100, (i.onHand / i.par) * 100) : i.onHand > 0 ? 100 : 0}%`, background: lv === 'low' ? 'var(--status-warn)' : lv === 'out' ? 'var(--status-bad)' : 'var(--status-good)' }}
                          />
                        </div>
                        <span className="tnum text-[13px] whitespace-nowrap">
                          <b>{i.onHand}</b> <span className="text-ink-2">/ {i.par} {i.unit}</span>
                        </span>
                      </div>
                    </td>
                    <td className={`${td} hidden sm:table-cell`}>
                      <Badge tone={lv === 'out' ? 'bad' : lv === 'low' ? 'warn' : lv === 'ok' ? 'neutral' : 'good'}>
                        {lv === 'out' ? 'Out of stock' : lv === 'low' ? 'Low' : lv === 'ok' ? 'Below par' : 'In stock'}
                      </Badge>
                    </td>
                    <td className={`${td} tnum hidden text-right text-ink-2 xl:table-cell`}>{money(i.unitCost)}</td>
                    <td className={`${td} tnum hidden text-right font-medium md:table-cell`}>{money(i.onHand * i.unitCost)}</td>
                    <td className={`${td} hidden text-ink-2 xl:table-cell`}>{fmtDate(i.lastCount)}</td>
                    <td className={td}>
                      <div className="ml-auto flex w-fit items-center rounded-lg bg-surface-2">
                        <button className="flex h-9 w-9 items-center justify-center text-ink-2 hover:text-ink" onClick={() => adjustStock(i.id, i.onHand - 1)} aria-label={`Remove one ${i.unit}`}>
                          <Minus size={14} weight="bold" />
                        </button>
                        <button className="flex h-9 w-9 items-center justify-center text-ink-2 hover:text-ink" onClick={() => adjustStock(i.id, i.onHand + 1)} aria-label={`Add one ${i.unit}`}>
                          <Plus size={14} weight="bold" />
                        </button>
                        <button className="flex h-9 w-9 items-center justify-center border-l border-line text-ink-2 hover:text-ink" onClick={() => setForm({ ...i, isNew: false })} aria-label={`Edit ${i.name}`} title="Edit item">
                          <PencilSimple size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {list.length === 0 && (
            <Empty icon={<Package size={32} />} title={inventory.length ? 'No stock items match' : 'No stock items yet'} sub={inventory.length ? undefined : 'Use “Add item” to start tracking what you keep on hand.'} />
          )}
      </TableCard>

      {form && (
        <Modal
          open
          onClose={() => setForm(null)}
          title={form.isNew ? 'Add stock item' : `Edit ${form.name}`}
          width={560}
          footer={
            <>
              {!form.isNew && (
                <Button variant="danger" className="mr-auto" onClick={() => void remove()}>
                  <Trash size={16} /> Remove
                </Button>
              )}
              <Button onClick={() => setForm(null)}>Cancel</Button>
              <Button variant="primary" disabled={!formOk} onClick={save}>
                {form.isNew ? 'Add item' : 'Save'}
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Item name" className="col-span-2">
              <Input value={form.name} maxLength={80} autoFocus={form.isNew} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Russet potatoes" />
            </Field>
            <Field label="Category">
              <Input value={form.category} maxLength={40} list="stock-categories" onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Pantry" />
            </Field>
            <Field label="Unit" hint="How it is counted: kg, L, case, each">
              <Input value={form.unit} maxLength={16} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="each" />
            </Field>
            <Field label="On hand">
              <Input type="number" min={0} step="any" value={shown(form.onHand)} onChange={(e) => setForm({ ...form, onHand: num(e.target.value) })} placeholder="0" />
            </Field>
            <Field label="Par level" hint="Reorder when stock falls below this">
              <Input type="number" min={0} step="any" value={shown(form.par)} onChange={(e) => setForm({ ...form, par: num(e.target.value) })} placeholder="0" />
            </Field>
            <Field label="Unit cost (CAD)">
              <Input type="number" min={0} step={0.01} value={shown(form.unitCost)} onChange={(e) => setForm({ ...form, unitCost: num(e.target.value) })} placeholder="0.00" />
            </Field>
            <Field label="Supplier">
              <Input value={form.supplier} maxLength={80} list="stock-suppliers" onChange={(e) => setForm({ ...form, supplier: e.target.value })} placeholder="Optional" />
            </Field>
          </div>
          <datalist id="stock-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <datalist id="stock-suppliers">
            {suppliers.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Modal>
      )}

      {poOpen && <NewPurchaseOrders onClose={() => setPoOpen(false)} />}
    </Page>
  )
}
