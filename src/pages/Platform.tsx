import { ArrowLeft, Buildings, EnvelopeOpen, EnvelopeSimple, MagnifyingGlass, Moon, SignOut, Sun, Trash, UsersThree } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Stat } from '../components/charts'
import { Badge, Button, Card, CardTitle, Empty, IconButton, Input, Page, Segmented, TableCard, td, th, tr } from '../components/ui'
import { APP_NAME } from '../config'
import { ApiError, request } from '../lib/api'
import { confirm } from '../lib/confirm'
import { fmtDate, money, money0, number } from '../lib/format'
import { useStore } from '../store'

interface RestaurantRow {
  id: number
  name: string
  restaurantId: string
  timezone: string
  province: string
  isActive: boolean
  createdAt: number
  owner: { name: string; email: string } | null
  staff: number
  pending: number
  orders: number
  revenue: number
  lastOrderAt: number | null
}
interface UserRow {
  id: number
  name: string
  email: string
  role: string
  status: string
  restaurantId: number | null
  restaurant: string
  joinedAt: number
  lastLogin: number | null
}
interface Overview {
  totals: { restaurants: number; activeRestaurants: number; users: number; pendingUsers: number; orders: number; revenue: number; newRestaurants30d: number; signedInNow: number; unreadMessages: number }
  restaurants: RestaurantRow[]
}
interface ContactRow {
  id: number
  name: string
  email: string
  business: string
  phone: string
  locations: string
  topic: 'demo' | 'sales' | 'support' | 'other'
  message: string
  createdAt: number
  read: boolean
}
interface Inbox {
  messages: ContactRow[]
  unread: number
}
const TOPIC_LABEL = { demo: 'Demo request', sales: 'Pricing', support: 'Support', other: 'Other' } as const
const TOPIC_TONE = { demo: 'good', sales: 'info', support: 'warn', other: 'neutral' } as const
const SIZE_LABEL: Record<string, string> = { '1': '1 location', '2-5': '2 to 5 locations', '6-20': '6 to 20 locations', '21+': 'More than 20 locations' }

interface Detail {
  restaurant: RestaurantRow
  users: UserRow[]
  daily: { date: string; orders: number; revenue: number }[]
  counts: { menuItems: number; tables: number; openOrders: number; guests: number }
}

const day = (ms: number | null) => (ms ? fmtDate(ms, { year: 'numeric', month: 'short', day: 'numeric' }) : '—')
const STATUS_TONE = { active: 'good', pending: 'warn', on_leave: 'neutral' } as const

/** Load a platform endpoint, reloading when `path` changes. Data from a previous path is never shown. */
function useLoad<T>(path: string) {
  const [got, setGot] = useState<{ path: string; data: T } | null>(null)
  const toast = useStore((s) => s.toast)
  const load = useCallback(() => {
    request<T>('GET', path)
      .then((data) => setGot({ path, data }))
      .catch((e) => toast(e instanceof ApiError ? e.message : 'Could not load', 'error'))
  }, [path, toast])
  useEffect(load, [load])
  const setData = useCallback((data: T) => setGot({ path, data }), [path])
  return [got?.path === path ? got.data : null, load, setData] as const
}

function UsersTable({ users, showRestaurant }: { users: UserRow[]; showRestaurant?: boolean }) {
  return (
    <table className="w-full">
      <thead>
        <tr>
          <th className={th}>Person</th>
          {showRestaurant && <th className={`${th} hidden sm:table-cell`}>Restaurant</th>}
          <th className={th}>Role</th>
          <th className={`${th} hidden md:table-cell`}>Status</th>
          <th className={`${th} hidden lg:table-cell`}>Joined</th>
          <th className={`${th} hidden lg:table-cell`}>Last sign-in</th>
        </tr>
      </thead>
      <tbody>
        {users.map((u) => (
          <tr key={u.id} className={tr}>
            <td className={td}>
              <p className="font-medium">{u.name}</p>
              <p className="text-xs text-ink-2">{u.email}</p>
            </td>
            {showRestaurant && <td className={`${td} hidden sm:table-cell`}>{u.restaurant || '—'}</td>}
            <td className={td}>{u.role || <span className="text-ink-3">Not assigned</span>}</td>
            <td className={`${td} hidden md:table-cell`}>
              <Badge tone={STATUS_TONE[u.status as keyof typeof STATUS_TONE] ?? 'neutral'} className="capitalize">
                {u.status.replace('_', ' ')}
              </Badge>
            </td>
            <td className={`${td} hidden text-ink-2 lg:table-cell`}>{day(u.joinedAt)}</td>
            <td className={`${td} hidden text-ink-2 lg:table-cell`}>{day(u.lastLogin)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function RestaurantDetail({ id, onBack, onChanged }: { id: number; onBack: () => void; onChanged: () => void }) {
  const [d, , setD] = useLoad<Detail>(`platform/restaurants/${id}`)
  const toast = useStore((s) => s.toast)
  if (!d) return <p className="py-10 text-center text-sm text-ink-2">Loading…</p>
  const r = d.restaurant
  const toggle = async () => {
    if (r.isActive) {
      const ok = await confirm({ title: `Suspend ${r.name}?`, body: 'Everyone in this restaurant is locked out until you reactivate it. No data is deleted.', confirmLabel: 'Suspend', danger: true })
      if (!ok) return
    }
    try {
      setD(await request<Detail>('PATCH', `platform/restaurants/${id}`, { isActive: !r.isActive }))
      toast(r.isActive ? `${r.name} suspended` : `${r.name} reactivated`, 'info')
      onChanged()
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not save', 'error')
    }
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button onClick={onBack}>
          <ArrowLeft size={16} /> All restaurants
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {r.name} <Badge tone={r.isActive ? 'good' : 'bad'}>{r.isActive ? 'Active' : 'Suspended'}</Badge>
          </h2>
          <p className="text-[13px] text-ink-2">
            ID <span className="tnum font-medium text-ink">{r.restaurantId}</span> · signed up {day(r.createdAt)} · {r.timezone}
          </p>
        </div>
        <Button variant={r.isActive ? 'danger' : 'primary'} onClick={toggle}>
          {r.isActive ? 'Suspend' : 'Reactivate'}
        </Button>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3 sm:mb-4 sm:gap-4 xl:grid-cols-4">
        <Stat label="Net sales (all time)" value={money0(r.revenue)} hint={`${number(r.orders)} paid cheques`} />
        <Stat label="Team" value={String(r.staff)} hint={`${r.pending} waiting for a role`} />
        <Stat label="Open cheques now" value={String(d.counts.openOrders)} hint={`${d.counts.tables} tables · ${d.counts.menuItems} menu items`} />
        <Stat label="Last sale" value={day(r.lastOrderAt)} hint={`${number(d.counts.guests)} guest profiles`} />
      </div>
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-[1fr_340px]">
        <TableCard>
          <UsersTable users={d.users} />
        </TableCard>
        <Card>
          <CardTitle title="Last 30 days" sub="Paid cheques and net sales per day" />
          {d.daily.length === 0 && <p className="py-6 text-center text-sm text-ink-2">No sales yet.</p>}
          <ul className="max-h-[420px] divide-y divide-line overflow-y-auto text-sm">
            {[...d.daily].reverse().map((x) => (
              <li key={x.date} className="flex items-center justify-between py-2">
                <span className="text-ink-2">{fmtDate(x.date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                <span className="tnum">
                  {x.orders} · <b>{money(x.revenue)}</b>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}

/** Messages sent from the contact form on the website. */
function WebsiteMessages({ onUnread }: { onUnread: (n: number) => void }) {
  const [box, , setBox] = useLoad<Inbox>('platform/messages')
  const [only, setOnly] = useState<'all' | 'unread'>('all')
  const toast = useStore((s) => s.toast)
  const apply = async (call: Promise<Inbox>) => {
    try {
      const next = await call
      setBox(next)
      onUnread(next.unread)
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not update the message', 'error')
    }
  }
  const remove = async (m: ContactRow) => {
    const ok = await confirm({ title: `Delete the message from ${m.name}?`, body: 'It is removed for good.', confirmLabel: 'Delete', danger: true })
    if (ok) await apply(request<Inbox>('DELETE', `platform/messages/${m.id}`))
  }
  if (!box) return <p className="py-10 text-center text-sm text-ink-2">Loading…</p>
  const list = only === 'unread' ? box.messages.filter((m) => !m.read) : box.messages
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented size="sm" value={only} onChange={setOnly} options={[{ value: 'all', label: `All ${box.messages.length}` }, { value: 'unread', label: `Unread ${box.unread}` }]} />
        <p className="text-xs text-ink-2">Sent from the contact form on the website.</p>
      </div>
      {list.length === 0 ? (
        <Card>
          <Empty icon={<EnvelopeSimple size={26} />} title={only === 'unread' ? 'Nothing unread' : 'No messages yet'} sub="Messages from the website's contact form appear here." />
        </Card>
      ) : (
        <div className="space-y-3">
          {list.map((m) => (
            <Card key={m.id} className={m.read ? '' : 'border-l-[3px] border-l-brand'}>
              <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {m.name}
                    <Badge tone={TOPIC_TONE[m.topic]}>{TOPIC_LABEL[m.topic]}</Badge>
                    {!m.read && <Badge tone="good">New</Badge>}
                  </p>
                  <p className="mt-1 text-xs text-ink-2">
                    <a href={`mailto:${m.email}`} className="font-medium text-brand hover:underline">
                      {m.email}
                    </a>
                    {m.phone && <> · {m.phone}</>}
                    {m.business && <> · {m.business}</>}
                    {m.locations && <> · {SIZE_LABEL[m.locations] ?? m.locations}</>}
                  </p>
                </div>
                <p className="text-xs text-ink-2">{fmtDate(m.createdAt, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
              </div>
              <p className="mt-3 text-sm leading-relaxed whitespace-pre-wrap">{m.message}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => apply(request<Inbox>('PATCH', `platform/messages/${m.id}`, { read: !m.read }))}>
                  <EnvelopeOpen size={15} className="mr-1.5" /> {m.read ? 'Mark as unread' : 'Mark as read'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => remove(m)}>
                  <Trash size={15} className="mr-1.5" /> Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}

function AllUsers() {
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const id = setTimeout(() => {
      setTerm(q.trim())
      setOffset(0)
    }, 250)
    return () => clearTimeout(id)
  }, [q])
  const [d] = useLoad<{ total: number; offset: number; users: UserRow[] }>(`platform/users?q=${encodeURIComponent(term)}&offset=${offset}`)
  return (
    <>
      <div className="relative mb-3 max-w-sm">
        <MagnifyingGlass size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or restaurant" className="pl-9" />
      </div>
      <TableCard>
        {d ? <UsersTable users={d.users} showRestaurant /> : <p className="py-10 text-center text-sm text-ink-2">Loading…</p>}
        {d && d.users.length === 0 && <Empty icon={<UsersThree size={26} />} title="No users found" />}
      </TableCard>
      {d && d.total > 100 && (
        <div className="mt-3 flex items-center justify-between text-[13px] text-ink-2">
          <span>
            {d.offset + 1}–{d.offset + d.users.length} of {number(d.total)}
          </span>
          <span className="flex gap-2">
            <Button size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 100))}>
              Previous
            </Button>
            <Button size="sm" disabled={d.offset + d.users.length >= d.total} onClick={() => setOffset(offset + 100)}>
              Next
            </Button>
          </span>
        </div>
      )}
    </>
  )
}

/** The platform owner's console: every restaurant on the system, everyone in them, and their activity. */
export default function Platform() {
  const me = useStore((s) => s.me)
  const theme = useStore((s) => s.theme)
  const { logout, toggleTheme } = useStore.getState()
  const [view, setView] = useState<'restaurants' | 'users' | 'messages'>('restaurants')
  // the count on the Messages tab: from the overview, then from the inbox once it has been opened
  const [seen, setSeen] = useState<number | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const [o, reload] = useLoad<Overview>('platform/overview')
  const unread = seen ?? o?.totals.unreadMessages ?? 0
  const list = (o?.restaurants ?? []).filter((r) => `${r.name} ${r.owner?.email ?? ''} ${r.restaurantId}`.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line bg-surface px-3 sm:px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2fae90] text-sm font-bold text-[#06231c]">N</span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold">{APP_NAME} — Platform</p>
          <p className="truncate text-xs text-ink-2">{me?.email}</p>
        </div>
        <IconButton label="Toggle theme" onClick={toggleTheme}>
          {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
        </IconButton>
        <IconButton label="Sign out" onClick={logout}>
          <SignOut size={20} />
        </IconButton>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <Page>
          {open != null ? (
            <RestaurantDetail id={open} onBack={() => setOpen(null)} onChanged={reload} />
          ) : (
            <>
              <div className="mb-3 grid grid-cols-2 gap-3 sm:mb-4 sm:gap-4 xl:grid-cols-4">
                <Stat label="Restaurants" value={number(o?.totals.restaurants ?? 0)} hint={o ? `${o.totals.activeRestaurants} active · ${o.totals.newRestaurants30d} new in 30 days` : ' '} />
                <Stat label="Users" value={number(o?.totals.users ?? 0)} hint={o ? `${o.totals.pendingUsers} waiting for a role · ${o.totals.signedInNow} signed in` : ' '} />
                <Stat label="Paid cheques" value={number(o?.totals.orders ?? 0)} hint="Across every restaurant" />
                <Stat label="Net sales processed" value={money0(o?.totals.revenue ?? 0)} hint="After discounts, before tax" />
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-3 sm:mb-4">
                <Segmented value={view} onChange={setView} options={[
                    { value: 'restaurants', label: 'Restaurants' },
                    { value: 'users', label: 'All users' },
                    {
                      value: 'messages',
                      label: (
                        <>
                          Messages
                          {unread > 0 && <span className="tnum rounded-full bg-brand px-1.5 text-[11px] leading-[18px] font-semibold text-on-brand">{unread}</span>}
                        </>
                      ),
                    },
                  ]} />
                {view === 'restaurants' && (
                  <div className="relative min-w-0 flex-1 sm:max-w-xs">
                    <MagnifyingGlass size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Restaurant, owner or ID" className="pl-9" />
                  </div>
                )}
              </div>
              {view === 'messages' ? (
                <WebsiteMessages onUnread={setSeen} />
              ) : view === 'users' ? (
                <AllUsers />
              ) : (
                <TableCard>
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className={th}>Restaurant</th>
                        <th className={`${th} hidden md:table-cell`}>Owner</th>
                        <th className={`${th} hidden lg:table-cell`}>Restaurant ID</th>
                        <th className={`${th} text-right`}>Team</th>
                        <th className={`${th} hidden text-right sm:table-cell`}>Cheques</th>
                        <th className={`${th} text-right`}>Net sales</th>
                        <th className={`${th} hidden xl:table-cell`}>Signed up</th>
                        <th className={`${th} hidden sm:table-cell`}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((r) => (
                        <tr key={r.id} className={`${tr} cursor-pointer`} onClick={() => setOpen(r.id)}>
                          <td className={td}>
                            <p className="font-medium">{r.name}</p>
                            <p className="text-xs text-ink-2 md:hidden">{r.owner?.email}</p>
                          </td>
                          <td className={`${td} hidden md:table-cell`}>
                            <p>{r.owner?.name ?? '—'}</p>
                            <p className="text-xs text-ink-2">{r.owner?.email}</p>
                          </td>
                          <td className={`${td} tnum hidden text-ink-2 lg:table-cell`}>{r.restaurantId}</td>
                          <td className={`${td} tnum text-right`}>
                            {r.staff}
                            {r.pending > 0 && <span className="text-warn"> +{r.pending}</span>}
                          </td>
                          <td className={`${td} tnum hidden text-right sm:table-cell`}>{number(r.orders)}</td>
                          <td className={`${td} tnum text-right font-medium`}>{money0(r.revenue)}</td>
                          <td className={`${td} hidden text-ink-2 xl:table-cell`}>{day(r.createdAt)}</td>
                          <td className={`${td} hidden sm:table-cell`}>
                            <Badge tone={r.isActive ? 'good' : 'bad'}>{r.isActive ? 'Active' : 'Suspended'}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {o && list.length === 0 && <Empty icon={<Buildings size={26} />} title="No restaurants yet" sub="They appear here as soon as an owner registers." />}
                </TableCard>
              )}
            </>
          )}
        </Page>
      </main>
    </div>
  )
}
