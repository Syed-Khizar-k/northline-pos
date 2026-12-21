import { EnvelopeSimple, MagnifyingGlass, Phone, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Stat } from '../components/charts'
import { Avatar, Badge, Button, Drawer, Empty, Field, Input, Modal, Page, PageHeader, TableCard, td, th, tr } from '../components/ui'
import { uuid } from '../lib/api'
import { fmtDate, money, money0, number } from '../lib/format'
import { useT } from '../lib/i18n'
import { useStore } from '../store'
import type { Customer } from '../types'

const tier = (c: Customer) => (c.spend >= 2000 ? 'Gold' : c.spend >= 800 ? 'Silver' : 'Member')

export default function Guests() {
  const t = useT()
  const customers = useStore((s) => s.customers)
  const { saveCustomer, toast } = useStore.getState()
  const [add, setAdd] = useState<{ name: string; phone: string; email: string; note: string } | null>(null)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Customer | null>(null)
  const list = customers.filter((c) => (c.name + c.phone + c.email).toLowerCase().includes(q.toLowerCase()))
  const returning = customers.filter((c) => c.visits > 1).length

  return (
    <Page>
      <PageHeader title={t('Guests')} sub="Guest profiles, loyalty points and dining preferences.">
        <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
          <MagnifyingGlass size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or email" className="pl-9" />
        </div>
        <Button variant="primary" onClick={() => setAdd({ name: '', phone: '', email: '', note: '' })}>
          <Plus size={16} weight="bold" /> Add guest
        </Button>
      </PageHeader>

      <div className="mb-3 grid grid-cols-2 gap-3 sm:mb-4 sm:gap-4 xl:grid-cols-4">
        <Stat label="Guest profiles" value={number(customers.length)} hint="Added here or when a booking is taken" />
        <Stat label="Lifetime spend" value={money0(customers.reduce((s, c) => s + c.spend, 0))} hint="Across all profiles" />
        <Stat label="Points outstanding" value={number(customers.reduce((s, c) => s + c.points, 0))} hint="100 points = $5 reward" />
        <Stat label="Returning guests" value={`${returning}/${customers.length}`} hint="More than one visit" />
      </div>

      <TableCard>
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Guest</th>
                <th className={`${th} hidden sm:table-cell`}>Tier</th>
                <th className={`${th} hidden text-right md:table-cell`}>Visits</th>
                <th className={`${th} text-right`}>Lifetime spend</th>
                <th className={`${th} hidden text-right md:table-cell`}>Points</th>
                <th className={`${th} hidden lg:table-cell`}>Last visit</th>
                <th className={`${th} hidden xl:table-cell`}>Notes</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c, i) => (
                <tr key={c.id} className={`${tr} cursor-pointer`} onClick={() => setSel(c)}>
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <Avatar name={c.name} hue={(i * 47) % 360} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.name}</p>
                        <p className="text-xs whitespace-nowrap text-ink-2">
                          {c.phone}
                          <span className="sm:hidden"> · {tier(c)}</span>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${td} hidden sm:table-cell`}>
                    <Badge tone={tier(c) === 'Gold' ? 'warn' : tier(c) === 'Silver' ? 'info' : 'neutral'}>{tier(c)}</Badge>
                  </td>
                  <td className={`${td} tnum hidden text-right md:table-cell`}>{c.visits}</td>
                  <td className={`${td} tnum text-right font-medium`}>{money(c.spend)}</td>
                  <td className={`${td} tnum hidden text-right md:table-cell`}>{number(c.points)}</td>
                  <td className={`${td} hidden text-ink-2 lg:table-cell`}>{c.lastVisit ? fmtDate(c.lastVisit) : '—'}</td>
                  <td className={`${td} hidden max-w-[240px] truncate text-ink-2 xl:table-cell`}>{c.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {customers.length === 0 && <Empty icon={<Phone size={26} />} title="No guests yet" sub="Add a guest, or take a reservation with a phone number." />}
      </TableCard>

      <Drawer open={!!sel} onClose={() => setSel(null)} title="Guest profile">
        {sel && (
          <>
            <div className="flex items-center gap-4">
              <Avatar name={sel.name} hue={200} size={56} />
              <div>
                <p className="text-lg font-semibold">{sel.name}</p>
                <Badge tone={tier(sel) === 'Gold' ? 'warn' : tier(sel) === 'Silver' ? 'info' : 'neutral'}>{tier(sel)} member</Badge>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-3 divide-x divide-line border-y border-line py-3 text-center">
              {[
                ['Visits', String(sel.visits)],
                ['Avg cheque', money(sel.visits ? sel.spend / sel.visits : 0)],
                ['Points', number(sel.points)],
              ].map(([l, v]) => (
                <div key={l}>
                  <p className="tnum text-lg font-semibold">{v}</p>
                  <p className="text-xs text-ink-2">{l}</p>
                </div>
              ))}
            </div>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center gap-3 text-ink-2">
                <Phone size={16} /> {sel.phone}
              </div>
              <div className="flex items-center gap-3 text-ink-2">
                <EnvelopeSimple size={16} /> {sel.email}
              </div>
            </dl>
            {sel.note && (
              <div className="mt-5 border-l-2 border-warn pl-3">
                <p className="text-xs font-semibold text-warn">Service notes</p>
                <p className="mt-1 text-sm">{sel.note}</p>
              </div>
            )}
          </>
        )}
      </Drawer>

      {add && (
        <Modal
          open
          onClose={() => setAdd(null)}
          title="Add guest"
          footer={
            <>
              <Button onClick={() => setAdd(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!add.name.trim()}
                onClick={() => {
                  saveCustomer({ id: uuid(), name: add.name.trim(), phone: add.phone.trim(), email: add.email.trim(), note: add.note.trim() })
                  toast(`${add.name.trim()} added`)
                  setAdd(null)
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Name" className="col-span-2">
              <Input value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} autoFocus />
            </Field>
            <Field label="Phone">
              <Input value={add.phone} onChange={(e) => setAdd({ ...add, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} />
            </Field>
            <Field label="Service notes (allergies, preferences)" className="col-span-2">
              <Input value={add.note} onChange={(e) => setAdd({ ...add, note: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </Page>
  )
}
