import { ArrowDown, ArrowUp, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { uuid } from '../lib/api'
import { confirm } from '../lib/confirm'
import { money } from '../lib/format'
import { useStore } from '../store'
import type { ModifierGroup } from '../types'
import { Badge, Button, Field, IconButton, Input, Modal, Switch } from './ui'

/** The restaurant's menu categories: add, rename, put in order, remove. The order is the order of the tabs on the till and on guests' phones. */
export function CategoriesModal({ onClose }: { onClose: () => void }) {
  const saved = useStore((s) => s.categories)
  const menu = useStore((s) => s.menu)
  const { saveCategories, toast } = useStore.getState()
  // `was` remembers the saved name, so the items follow a rename
  const [list, setList] = useState(() => saved.map((name) => ({ key: uuid(), name, was: name as string | undefined })))
  const [fresh, setFresh] = useState('')
  const [busy, setBusy] = useState(false)
  const count = (was?: string) => (was ? menu.filter((m) => m.category === was).length : 0)
  const names = list.map((c) => c.name.trim().toLowerCase())
  const clash = names.some((n, i) => !n || names.indexOf(n) !== i || n === 'all' || n === 'popular')

  const move = (i: number, by: number) =>
    setList((l) => {
      const next = [...l]
      const [x] = next.splice(i, 1)
      next.splice(i + by, 0, x)
      return next
    })
  const add = () => {
    const name = fresh.trim()
    if (!name) return
    if (names.includes(name.toLowerCase())) return toast(`There is already a category called "${name}"`, 'error')
    setList((l) => [...l, { key: uuid(), name, was: undefined }])
    setFresh('')
  }
  const save = async () => {
    setBusy(true)
    const ok = await saveCategories(list.map((c) => ({ name: c.name.trim(), ...(c.was ? { was: c.was } : {}) })))
    setBusy(false)
    if (ok) {
      toast('Categories saved')
      onClose()
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Menu categories"
      sub="The order here is the order of the tabs on the till, on table QR pages and on the takeout link."
      width={560}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || clash || !list.length} onClick={() => void save()}>
            Save categories
          </Button>
        </>
      }
    >
      <ul className="divide-y divide-line rounded-xl border border-line">
        {list.map((c, i) => {
          const n = count(c.was)
          return (
            <li key={c.key} className="flex items-center gap-2 px-2.5 py-2">
              <Input aria-label={`Category ${i + 1} name`} maxLength={40} value={c.name} onChange={(e) => setList((l) => l.map((x) => (x.key === c.key ? { ...x, name: e.target.value } : x)))} className="!h-9 min-w-0 flex-1" />
              <span className="w-16 shrink-0 text-right text-xs text-ink-3">{n} {n === 1 ? 'item' : 'items'}</span>
              <IconButton label={`Move ${c.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={16} />
              </IconButton>
              <IconButton label={`Move ${c.name} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={16} />
              </IconButton>
              <IconButton
                label={`Remove ${c.name}`}
                disabled={n > 0 || list.length === 1}
                onClick={() => setList((l) => l.filter((x) => x.key !== c.key))}
              >
                <Trash size={16} className={n > 0 || list.length === 1 ? '' : 'text-bad'} />
              </IconButton>
            </li>
          )
        })}
      </ul>
      <p className="mt-1.5 text-xs text-ink-3">A category that still has items cannot be removed — move or delete its items first. Renaming keeps its items.</p>
      {clash && <p className="mt-1.5 text-xs font-medium text-bad">Every category needs its own name. "All" and "Popular" are already used by the till.</p>}
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <Input aria-label="New category name" maxLength={40} value={fresh} onChange={(e) => setFresh(e.target.value)} placeholder="New category, e.g. Brunch" className="min-w-0 flex-1" />
        <Button type="submit" disabled={!fresh.trim() || list.length >= 40}>
          <Plus size={16} weight="bold" /> Add
        </Button>
      </form>
    </Modal>
  )
}

const blankGroup = (): ModifierGroup => ({ id: uuid(), name: '', required: false, multi: false, options: [{ name: '', price: 0 }] })

/** Option groups an item can offer — size, doneness, add-ons — with what each choice adds to the price. */
export function OptionsModal({ onClose }: { onClose: () => void }) {
  const groups = useStore((s) => s.modifierGroups)
  const menu = useStore((s) => s.menu)
  const { saveGroup, removeGroup, toast } = useStore.getState()
  const [edit, setEdit] = useState<ModifierGroup | null>(null)
  const [busy, setBusy] = useState(false)
  const used = (id: string) => menu.filter((m) => m.modifierGroups.includes(id)).length

  if (edit) {
    const isNew = !groups.some((g) => g.id === edit.id)
    const opts = edit.options
    const optNames = opts.map((o) => o.name.trim().toLowerCase())
    const bad = !edit.name.trim() || !opts.length || optNames.some((n, i) => !n || optNames.indexOf(n) !== i) || opts.some((o) => !(o.price >= 0))
    const setOpt = (i: number, p: Partial<ModifierGroup['options'][number]>) => setEdit({ ...edit, options: opts.map((o, j) => (j === i ? { ...o, ...p } : o)) })
    const save = async () => {
      setBusy(true)
      const ok = await saveGroup({ ...edit, name: edit.name.trim(), options: opts.map((o) => ({ name: o.name.trim(), price: Number(o.price) || 0 })) })
      setBusy(false)
      if (ok) {
        toast(`${edit.name.trim()} saved`)
        setEdit(null)
      }
    }
    return (
      <Modal
        open
        onClose={() => setEdit(null)}
        title={isNew ? 'New option group' : `Edit ${edit.name || 'option group'}`}
        sub="A question asked when the item is ordered, and the choices that answer it."
        width={560}
        footer={
          <>
            <Button onClick={() => setEdit(null)}>Back</Button>
            <Button variant="primary" disabled={busy || bad} onClick={() => void save()}>
              Save group
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Field label="Group name" hint="Shown to the cashier and the guest, e.g. Size, Doneness, Add-ons.">
            <Input value={edit.name} maxLength={40} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Size" />
          </Field>
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-medium">A choice must be made</span>
              <span className="block text-xs text-ink-2">The till and the guest's phone stop and ask before the item is added.</span>
            </span>
            <Switch checked={edit.required} onChange={(v) => setEdit({ ...edit, required: v })} label="A choice must be made" />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-medium">More than one can be chosen</span>
              <span className="block text-xs text-ink-2">On for add-ons and toppings; off for size or doneness.</span>
            </span>
            <Switch checked={edit.multi} onChange={(v) => setEdit({ ...edit, multi: v })} label="More than one can be chosen" />
          </label>
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-ink-2">Choices and what each adds to the price</p>
            <ul className="space-y-2">
              {opts.map((o, i) => (
                <li key={i} className="flex items-center gap-2">
                  <Input aria-label={`Choice ${i + 1} name`} maxLength={60} value={o.name} onChange={(e) => setOpt(i, { name: e.target.value })} placeholder={i === 0 ? 'e.g. Regular' : 'e.g. Large'} className="!h-9 min-w-0 flex-1" />
                  <span className="text-sm text-ink-3">+$</span>
                  <Input aria-label={`Choice ${i + 1} extra price`} type="number" min="0" step="0.25" value={o.price || ''} onChange={(e) => setOpt(i, { price: Number(e.target.value) })} placeholder="0.00" className="tnum !h-9 w-24" />
                  <IconButton label={`Remove choice ${i + 1}`} disabled={opts.length === 1} onClick={() => setEdit({ ...edit, options: opts.filter((_, j) => j !== i) })}>
                    <Trash size={16} />
                  </IconButton>
                </li>
              ))}
            </ul>
            <button disabled={opts.length >= 30} onClick={() => setEdit({ ...edit, options: [...opts, { name: '', price: 0 }] })} className="mt-2 inline-flex h-9 items-center gap-1.5 text-[13px] font-semibold text-brand hover:underline disabled:opacity-40">
              <Plus size={14} weight="bold" /> Add a choice
            </button>
            {bad && edit.name.trim() && <p className="mt-1 text-xs text-ink-3">Every choice needs its own name.</p>}
          </div>
        </div>
      </Modal>
    )
  }

  const remove = async (g: ModifierGroup) => {
    const n = used(g.id)
    if (!(await confirm({ title: `Delete "${g.name}"?`, body: n ? `It is taken off the ${n} ${n === 1 ? 'item' : 'items'} that offer it. Cheques already rung do not change.` : 'No item offers it at the moment.', confirmLabel: 'Delete group', danger: true }))) return
    if (await removeGroup(g.id)) toast(`${g.name} deleted`, 'info')
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Item options"
      sub="Groups of choices — size, doneness, add-ons. Make a group once, then tick it on every item that offers it."
      width={620}
      footer={
        <>
          <Button onClick={onClose}>Done</Button>
          <Button variant="primary" onClick={() => setEdit(blankGroup())}>
            <Plus size={16} weight="bold" /> New option group
          </Button>
        </>
      }
    >
      {groups.length === 0 ? (
        <p className="rounded-xl bg-surface-2 px-4 py-6 text-center text-sm text-ink-2">No option groups yet. Add one for sizes, sides or extras.</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {groups.map((g) => (
            <li key={g.id} className="flex items-start gap-2 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                  {g.name}
                  <Badge tone={g.required ? 'warn' : 'neutral'}>{g.required ? 'Must choose' : 'Optional'}</Badge>
                  {g.multi && <Badge tone="info">Several</Badge>}
                  <span className="text-xs font-normal text-ink-3">on {used(g.id)} {used(g.id) === 1 ? 'item' : 'items'}</span>
                </p>
                <p className="mt-0.5 text-xs text-ink-2">{g.options.map((o) => (o.price ? `${o.name} +${money(o.price)}` : o.name)).join(' · ')}</p>
              </div>
              <IconButton label={`Edit ${g.name}`} onClick={() => setEdit({ ...g, options: g.options.map((o) => ({ ...o })) })}>
                <PencilSimple size={17} />
              </IconButton>
              <IconButton label={`Delete ${g.name}`} onClick={() => void remove(g)}>
                <Trash size={17} className="text-bad" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
