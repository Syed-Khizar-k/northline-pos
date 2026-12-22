import { Camera, ListDashes, MagnifyingGlass, PencilSimple, Plus, SlidersHorizontal, Star, Trash } from '@phosphor-icons/react'
import { useMemo, useRef, useState } from 'react'
import { Badge, Button, Field, IconButton, Input, Modal, Page, PageHeader, Select, Switch, TableCard, td, th, tr } from '../components/ui'
import { STATIONS } from '../config'
import { Dish } from '../components/Dish'
import { CategoriesModal, OptionsModal } from '../components/MenuSetup'
import { confirm } from '../lib/confirm'
import { photoUrl, uuid } from '../lib/api'
import { shrinkPhoto } from '../lib/image'
import { money, pct, ratio } from '../lib/format'
import { useT } from '../lib/i18n'
import { useStore } from '../store'
import type { MenuItem } from '../types'

const ALLERGENS = ['Milk', 'Egg', 'Wheat', 'Soy', 'Peanuts', 'Tree nuts', 'Sesame', 'Fish', 'Crustaceans', 'Molluscs', 'Mustard', 'Sulphites']

const DIETARY = ['V', 'VG', 'GF', 'DF', 'Halal', 'Spicy']

const blank = (category: string): MenuItem => ({
  id: uuid(),
  name: '',
  category,
  price: 0,
  cost: 0,
  emoji: '🍽️',
  taxClass: 'food',
  station: 'Grill',
  description: '',
  modifierGroups: [],
  allergens: [],
  dietary: [],
  available: true,
  popular: false,
})

export default function Menu() {
  const t = useT()
  const menu = useStore((s) => s.menu)
  const categories = useStore((s) => s.categories)
  const groups = useStore((s) => s.modifierGroups)
  const { toggleAvailable, upsertMenuItem, removeMenuItem, toast } = useStore.getState()
  const [setup, setSetup] = useState<'categories' | 'options' | null>(null)
  const [cat, setCat] = useState('All')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<MenuItem | null>(null)
  // a picture chosen in the editor, not yet saved
  const [pic, setPic] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const openEdit = (m: MenuItem) => {
    setPic(null)
    setEdit(m)
  }
  const choosePhoto = async (file: File | undefined) => {
    if (!file) return
    setReading(true)
    const data = await shrinkPhoto(file)
    setReading(false)
    if (data) setPic(data)
    else toast('That file could not be used — choose a JPEG or PNG photo', 'error')
  }

  const list = useMemo(
    () => menu.filter((m) => (cat === 'All' || m.category === cat) && m.name.toLowerCase().includes(q.toLowerCase())),
    [menu, cat, q],
  )
  const off = menu.filter((m) => !m.available).length
  const avgMargin = ratio(menu.reduce((s, m) => s + ratio(m.price - m.cost, m.price), 0), menu.length) * 100

  return (
    <Page>
      <PageHeader title={t('Menu')} sub={`${menu.length} items · ${off} unavailable (86'd) · average margin ${pct(avgMargin, 0)}`}>
        <div className="relative w-full sm:w-56">
          <MagnifyingGlass size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items" className="pl-9" />
        </div>
        <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category" className="w-auto min-w-0 flex-1 sm:w-52 sm:flex-none">
          <option>All</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Button onClick={() => setSetup('categories')}>
          <ListDashes size={16} /> Categories
        </Button>
        <Button onClick={() => setSetup('options')}>
          <SlidersHorizontal size={16} /> Options
        </Button>
        <Button variant="primary" onClick={() => openEdit(blank(cat !== 'All' ? cat : (categories[0] ?? '')))}>
          <Plus size={16} weight="bold" /> Add item
        </Button>
      </PageHeader>

      <TableCard>
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Item</th>
                <th className={`${th} hidden lg:table-cell`}>Category</th>
                <th className={`${th} hidden xl:table-cell`}>Station</th>
                <th className={`${th} hidden xl:table-cell`}>Allergens</th>
                <th className={`${th} text-right`}>Price</th>
                <th className={`${th} hidden text-right md:table-cell`}>Cost</th>
                <th className={`${th} hidden text-right sm:table-cell`}>Margin</th>
                <th className={th}>On menu</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {list.map((m) => {
                const margin = ratio(m.price - m.cost, m.price) * 100
                return (
                  <tr key={m.id} className={tr}>
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <Dish item={m} className="h-11 w-11 rounded-lg bg-surface-2 text-xl" />
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-x-1.5 font-medium">
                            {m.name}
                            {m.popular && <Star size={13} weight="fill" className="text-[#f2a600]" aria-label="Popular" />}
                            {m.dietary.length > 0 && <span className="text-xs font-normal text-ink-2">{m.dietary.join(' · ')}</span>}
                          </p>
                          <p className="hidden max-w-[340px] truncate text-xs text-ink-2 sm:block">{m.description}</p>
                          <p className="text-xs text-ink-2 lg:hidden">{m.category}</p>
                        </div>
                      </div>
                    </td>
                    <td className={`${td} hidden text-ink-2 lg:table-cell`}>{m.category}</td>
                    <td className={`${td} hidden text-ink-2 xl:table-cell`}>{m.station}</td>
                    <td className={`${td} hidden max-w-[180px] text-xs text-ink-2 xl:table-cell`}>{m.allergens.join(', ') || '—'}</td>
                    <td className={`${td} tnum text-right font-semibold`}>{money(m.price)}</td>
                    <td className={`${td} tnum hidden text-right text-ink-2 md:table-cell`}>{money(m.cost)}</td>
                    <td className={`${td} hidden text-right sm:table-cell`}>
                      <Badge tone={margin >= 70 ? 'good' : margin >= 60 ? 'neutral' : 'warn'}>{pct(margin, 0)}</Badge>
                    </td>
                    <td className={td}>
                      <Switch
                        checked={m.available}
                        label={`${m.name} available`}
                        onChange={() => {
                          toggleAvailable(m.id)
                          toast(m.available ? `${m.name} marked 86'd on all terminals` : `${m.name} is back on the menu`, 'info')
                        }}
                      />
                    </td>
                    <td className={`${td} !px-1`}>
                      <IconButton label="Edit item" onClick={() => openEdit(m)}>
                        <PencilSimple size={17} />
                      </IconButton>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
      </TableCard>

      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title={menu.some((m) => m.id === edit.id) ? 'Edit menu item' : 'New menu item'}
          width={600}
          footer={
            <>
              {menu.some((m) => m.id === edit.id) && (
                <Button
                  className="mr-auto !text-bad"
                  onClick={async () => {
                    if (!(await confirm({ title: `Delete ${edit.name}?`, body: 'It comes off the till, the table QR pages and the takeout link. Cheques already rung keep it. To take it off only for now, switch "On menu" off instead.', confirmLabel: 'Delete item', danger: true }))) return
                    if (await removeMenuItem(edit.id)) {
                      toast(`${edit.name} deleted`, 'info')
                      setEdit(null)
                    }
                  }}
                >
                  <Trash size={16} /> Delete
                </Button>
              )}
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!edit.name.trim() || !(edit.price > 0) || !(edit.cost >= 0) || !categories.includes(edit.category)}
                onClick={() => {
                  upsertMenuItem(edit, pic ?? undefined)
                  toast(`${edit.name} saved`)
                  setEdit(null)
                }}
              >
                Save item
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Name" className="col-span-2">
              <div className="flex gap-2">
                <Input aria-label="Icon" title="Icon (an emoji) shown on the till and to guests" value={edit.emoji} maxLength={8} onChange={(e) => setEdit({ ...edit, emoji: e.target.value })} className="w-14 shrink-0 text-center text-lg" />
                <Input aria-label="Name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Bison Burger" className="min-w-0 flex-1" />
              </div>
            </Field>
            <Field label="Description" className="col-span-2">
              <Input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
            </Field>
            <div className="col-span-2">
              <p className="mb-1.5 text-[13px] font-medium text-ink-2">Photo</p>
              <div className="flex items-center gap-4">
                {pic || edit.photo ? (
                  <img src={pic ?? photoUrl(edit.photo!)} alt={`Photo of ${edit.name || 'the item'}`} className="h-24 w-32 shrink-0 rounded-xl bg-surface-2 object-cover" />
                ) : (
                  <span className="flex h-24 w-32 shrink-0 items-center justify-center rounded-xl border border-dashed border-line text-ink-3">
                    <Camera size={26} />
                  </span>
                )}
                <div className="min-w-0">
                  <input ref={fileRef} type="file" accept="image/*" aria-label="Photo file" className="hidden" onChange={(e) => { void choosePhoto(e.target.files?.[0]); e.target.value = '' }} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={reading} onClick={() => fileRef.current?.click()}>
                      <Camera size={15} /> {reading ? 'Reading…' : pic || edit.photo ? 'Change photo' : 'Add photo'}
                    </Button>
                    {(pic || edit.photo) && (
                      <Button size="sm" onClick={() => { setPic(null); setEdit({ ...edit, photo: null }) }}>
                        <Trash size={15} /> Remove
                      </Button>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-ink-3">A real photo of the dish, shown on the till and to guests ordering from their phone. Any photo from a phone or computer works; it is resized for you. Without one, the icon is shown.</p>
                </div>
              </div>
            </div>
            <Field label="Category">
              <Select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Prep station">
              <Select value={edit.station} onChange={(e) => setEdit({ ...edit, station: e.target.value as MenuItem['station'] })}>
                {STATIONS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Price (CAD)">
              <Input type="number" step="0.25" min="0" value={edit.price || ''} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value) })} />
            </Field>
            <Field label="Food cost (CAD)" hint={edit.price > 0 ? `Margin ${pct(((edit.price - edit.cost) / edit.price) * 100, 0)}` : undefined}>
              <Input type="number" step="0.05" min="0" value={edit.cost || ''} onChange={(e) => setEdit({ ...edit, cost: Number(e.target.value) })} />
            </Field>
            <Field label="Tax class" hint="Liquor is taxed differently in BC and SK" className="col-span-2">
              <Select value={edit.taxClass} onChange={(e) => setEdit({ ...edit, taxClass: e.target.value as MenuItem['taxClass'] })}>
                <option value="food">Food & non-alcoholic beverages</option>
                <option value="alcohol">Alcohol</option>
              </Select>
            </Field>
            <div className="col-span-2">
              <p className="mb-1.5 flex items-center justify-between text-[13px] font-medium text-ink-2">
                Options asked when it is ordered
                <button className="font-semibold text-brand hover:underline" onClick={() => setSetup('options')}>
                  Edit option groups
                </button>
              </p>
              {groups.length === 0 ? (
                <p className="text-xs text-ink-3">No option groups yet. Use "Edit option groups" to add sizes, sides or extras.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {groups.map((g) => {
                    const on = edit.modifierGroups.includes(g.id)
                    return (
                      <button
                        key={g.id}
                        title={g.options.map((o) => o.name).join(', ')}
                        onClick={() => setEdit({ ...edit, modifierGroups: on ? edit.modifierGroups.filter((x) => x !== g.id) : [...edit.modifierGroups, g.id] })}
                        aria-pressed={on}
                        className={`h-9 rounded-md px-2.5 text-xs font-medium transition-colors ${on ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-ink-2 hover:bg-surface-3'}`}
                      >
                        {g.name}
                        {g.required ? ' *' : ''}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="col-span-2">
              <p className="mb-1.5 text-[13px] font-medium text-ink-2">Dietary tags</p>
              <div className="flex flex-wrap gap-1.5">
                {[...new Set([...DIETARY, ...edit.dietary])].map((a) => {
                  const on = edit.dietary.includes(a)
                  return (
                    <button
                      key={a}
                      onClick={() => setEdit({ ...edit, dietary: on ? edit.dietary.filter((x) => x !== a) : [...edit.dietary, a] })}
                      aria-pressed={on}
                      className={`h-9 rounded-md px-2.5 text-xs font-medium transition-colors ${on ? 'bg-good-soft text-good' : 'bg-surface-2 text-ink-2 hover:bg-surface-3'}`}
                    >
                      {a}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="col-span-2">
              <p className="mb-1.5 text-[13px] font-medium text-ink-2">Priority allergens (Health Canada)</p>
              <div className="flex flex-wrap gap-1.5">
                {ALLERGENS.map((a) => {
                  const on = edit.allergens.includes(a)
                  return (
                    <button
                      key={a}
                      onClick={() => setEdit({ ...edit, allergens: on ? edit.allergens.filter((x) => x !== a) : [...edit.allergens, a] })}
                      aria-pressed={on}
                      className={`h-9 rounded-md px-2.5 text-xs font-medium transition-colors ${on ? 'bg-warn-soft text-warn' : 'bg-surface-2 text-ink-2 hover:bg-surface-3'}`}
                    >
                      {a}
                    </button>
                  )
                })}
              </div>
            </div>
            <label className="col-span-2 flex items-center justify-between border-t border-line pt-4">
              <span className="text-sm font-medium">Show in “Popular” on the POS</span>
              <Switch checked={edit.popular} onChange={(v) => setEdit({ ...edit, popular: v })} label="Popular" />
            </label>
          </div>
        </Modal>
      )}
      {setup === 'categories' && <CategoriesModal onClose={() => setSetup(null)} />}
      {setup === 'options' && <OptionsModal onClose={() => setSetup(null)} />}
    </Page>
  )
}
