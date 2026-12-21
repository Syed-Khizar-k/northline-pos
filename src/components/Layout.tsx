import {
  Bell,
  Compass,
  LockKeyOpen,
  Moon,
  DotsThree,
  List,
  SidebarSimple,
  SignOut,
  SpeakerHigh,
  SpeakerSlash,
  Sun,
  WifiHigh,
  WifiSlash,
  X,
} from '@phosphor-icons/react'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { APP_NAME, can } from '../config'
import { request } from '../lib/api'
import { drawerConfig, openDrawer } from '../lib/drawer'
import { fmtDate, fmtTime } from '../lib/format'
import { chime, setSoundOn, soundOn, unlockSound } from '../lib/chime'
import { useNow } from '../lib/hooks'
import { useNetworkLabel, useOnline } from '../lib/platform'
import { ALL_SCREENS, NAV, screensFor } from '../nav'
import { useT } from '../lib/i18n'
import { TableCodeChip } from './GuestOrdering'
import { isManager, useCurrentUser, useStore } from '../store'
import type { Screen } from '../types'
import { PasswordModal } from './Password'
import { Tour } from './Tour'
import { Avatar, IconButton } from './ui'

function LangToggle({ className }: { className?: string }) {
  const lang = useStore((s) => s.lang)
  const setLang = useStore((s) => s.setLang)
  return (
    <div className={clsx('flex h-9 items-center rounded-lg bg-surface-3/70 p-0.5 text-xs font-semibold', className)}>
      {(['en', 'fr'] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={clsx('h-8 rounded-md px-2.5 uppercase transition-colors', lang === l ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--border)]' : 'text-ink-2')}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

/** Desktop: a rail that can be collapsed. Below `lg`: an off-canvas panel opened from the top bar. */
function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const railOnly = useStore((s) => s.navCollapsed)
  const name = useStore((s) => s.settings.restaurantName)
  const screens = useStore((s) => s.me?.screens)
  const unread = useStore((s) => s.messages.reduce((n, m) => n + (m.inbox && !m.read ? 1 : 0), 0))
  // people who joined with the restaurant ID and wait for a role (only sent to those who may approve them)
  const waiting = useStore((s) => s.employees.reduce((n, e) => n + (e.status === 'pending' ? 1 : 0), 0))
  const webWaiting = useStore((s) => s.webOrders.length)
  const badges: Partial<Record<Screen, number>> = { messages: unread, staff: waiting, orders: webWaiting }
  const startTour = useStore((s) => s.startTour)
  const online = useOnline()
  const network = useNetworkLabel(useStore((s) => s.settings.networkName))
  const t = useT()
  if (!screens) return null
  // labels are always shown in the off-canvas panel; `collapsed` only applies from `lg` up
  const label = clsx(railOnly && 'lg:hidden')
  return (
    <>
      {open && <div className="fixed inset-0 z-40 animate-fade bg-black/50 lg:hidden" onClick={onClose} />}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex w-[264px] max-w-[86vw] shrink-0 flex-col bg-side text-side-text transition-transform duration-200 lg:static lg:z-auto lg:max-w-none lg:translate-x-0 lg:transition-none',
          open ? 'translate-x-0' : '-translate-x-full',
          railOnly ? 'lg:w-[64px]' : 'lg:w-[224px]',
        )}
      >
        <div className={clsx('flex h-14 items-center gap-2.5 px-4', railOnly && 'lg:justify-center lg:px-0')}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2fae90] text-sm font-bold text-[#06231c]">N</span>
          <div className={clsx('min-w-0 flex-1 leading-tight', label)}>
            <p className="truncate text-sm font-semibold text-white">{APP_NAME}</p>
            <p className="truncate text-xs text-side-muted">{name}</p>
          </div>
          <button onClick={onClose} aria-label="Close menu" className="-mr-2 flex h-10 w-10 items-center justify-center rounded-lg text-side-muted hover:text-white lg:hidden">
            <X size={18} weight="bold" />
          </button>
        </div>
        <nav className="side-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {NAV.map((g) => {
            const items = g.items.filter((i) => screens.includes(i.screen))
            if (!items.length) return null
            return (
              <div key={g.group} className="mt-4 first:mt-1">
                <p className={clsx('mb-1 px-2.5 text-xs text-side-muted', label)}>{t(g.group)}</p>
                {railOnly && <div className="mx-2 mb-2 hidden border-t border-white/10 lg:block" />}
                {items.map((i) => (
                  <NavLink
                    key={i.to}
                    to={i.to}
                    end={i.to === '/'}
                    onClick={onClose}
                    data-tour={i.to}
                    title={railOnly ? t(i.label) : undefined}
                    className={({ isActive }) =>
                      clsx(
                        'mb-px flex h-11 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors lg:h-9',
                        railOnly && 'lg:justify-center lg:px-0',
                        isActive ? 'bg-side-2 text-white' : 'text-side-muted hover:bg-white/5 hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="relative shrink-0">
                          <i.icon size={19} weight={isActive ? 'fill' : 'regular'} />
                          {!!badges[i.screen] && <span className={clsx('absolute -top-1 -right-1 hidden h-2 w-2 rounded-full bg-bad', railOnly && 'lg:block')} />}
                        </span>
                        <span className={clsx('min-w-0 flex-1 truncate', label)}>{t(i.label)}</span>
                        {!!badges[i.screen] && (
                          <span className={clsx('tnum flex h-5 min-w-5 items-center justify-center rounded-full bg-bad px-1.5 text-[11px] leading-none font-bold text-white', label)} aria-label={i.screen === 'staff' ? `${badges[i.screen]} waiting for a role` : i.screen === 'orders' ? `${badges[i.screen]} waiting for an answer` : `${badges[i.screen]} unread`}>
                            {badges[i.screen]}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            )
          })}
        </nav>
        <div className={clsx('flex items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-xs text-side-muted', label)}>
          <span className="flex min-w-0 items-center gap-2" role="status">
            {online ? <WifiHigh size={16} className="shrink-0 text-[#53c556]" /> : <WifiSlash size={16} className="shrink-0 text-[#fbb315]" />}
            <span className="truncate">{network}</span>
          </span>
          <button
            onClick={() => {
              onClose()
              startTour()
            }}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 font-medium hover:bg-white/5 hover:text-white"
          >
            <Compass size={15} /> Tour
          </button>
          <LangToggle className="sm:hidden" />
        </div>
      </aside>
    </>
  )
}

const NO_SCREENS: Screen[] = []

function Notifications() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  // select raw slices (stable references) and derive here — derived arrays in a selector would loop
  const inventory = useStore((s) => s.inventory)
  const orders = useStore((s) => s.orders)
  const reservations = useStore((s) => s.reservations)
  const attendance = useStore((s) => s.attendance)
  const messages = useStore((s) => s.messages)
  const employees = useStore((s) => s.employees)
  const webOrders = useStore((s) => s.webOrders)
  const user = useCurrentUser()
  const manager = isManager(user)
  const screens = useStore((s) => s.me?.screens) ?? NO_SCREENS
  const now = useNow(60000)
  const items = useMemo(() => {
    const low = inventory.filter((i) => i.onHand <= i.par * 0.5)
    const online = orders.filter((o) => o.status === 'open' && o.ext?.state === 'pending')
    // bookings made through the public link: requests wait for an answer; confirmed ones are news for a few hours
    const booked = reservations.filter((r) => r.channel === 'Online' && r.status === 'confirmed' && now - (r.createdAt ?? 0) < 6 * 3600000)
    const ready = orders.filter((o) => o.status !== 'void' && o.status !== 'refunded' && o.kitchen === 'ready')
    const pending = reservations.filter((r) => r.status === 'pending')
    const unapproved = attendance.filter((a) => !a.approved && a.clockOut != null).length
    const mail = messages.filter((m) => m.inbox && !m.read).slice(0, 5)
    const joined = employees.filter((e) => e.status === 'pending')
    const all = [
      ...joined.map((e) => ({ id: `join${e.id}`, text: `${e.name} signed up as staff`, sub: 'Waiting for you to approve and choose a role', to: '/staff' })),
      ...mail.map((m) => ({ id: `msg${m.id}`, text: `Message from ${employees.find((e) => e.id === m.fromId)?.name ?? 'a colleague'}`, sub: m.subject, to: '/messages' })),
      ...ready.map((o) => ({ id: `rd${o.id}`, text: `Order #${o.number} is ready`, sub: o.tableId ? `Table ${o.tableId}` : o.customerName || o.type, to: '/orders' })),
      ...webOrders.map((w) => ({ id: `web${w.id}`, text: w.kind === 'table' ? `Table ${w.tableId} ordered from its QR code` : `Online takeout order — ${w.name}`, sub: `${w.lines.reduce((n, l) => n + l.qty, 0)} items · accept or reject`, to: '/orders' })),
      ...online.map((o) => ({ id: o.id, text: `New ${o.source} order #${o.number}`, sub: `${o.customerName || o.type} · accept or reject`, to: '/orders' })),
      ...pending.map((r) => ({ id: r.id, text: `${r.channel === 'Online' ? 'Online booking request' : 'Reservation request'} — ${r.name}`, sub: `Party of ${r.party} · ${fmtDate(r.time, { weekday: 'short', month: 'short', day: 'numeric' })} at ${fmtTime(r.time)}`, to: '/reservations' })),
      ...booked.map((r) => ({ id: `bk${r.id}`, text: `New online booking — ${r.name}`, sub: `Party of ${r.party} · ${fmtDate(r.time, { weekday: 'short', month: 'short', day: 'numeric' })} at ${fmtTime(r.time)}`, to: '/reservations' })),
      ...(manager
        ? [
            ...low.slice(0, 4).map((i) => ({ id: i.id, text: `${i.onHand === 0 ? 'Out of stock' : 'Low stock'} — ${i.name}`, sub: `${i.onHand} ${i.unit} on hand · par ${i.par}`, to: '/inventory' })),
            ...(unapproved ? [{ id: 'att', text: `${unapproved} shifts awaiting approval`, sub: 'Review before running payroll', to: '/attendance' }] : []),
          ]
        : []),
    ]
    // only what this role can act on: a cook is not told about reservations
    return all.filter((n) => screens.some((sc) => ALL_SCREENS.find((i) => i.screen === sc)?.to === n.to))
  }, [inventory, orders, reservations, attendance, messages, employees, webOrders, manager, screens, now])
  const [sound, setSound] = useState(soundOn)
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  // What was already listed when this screen opened is not news; anything that appears later is.
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    const ids = items.map((n) => n.id)
    const added = seen.current ? ids.filter((id) => !seen.current!.has(id)) : []
    seen.current = new Set(ids)
    if (!added.length) return
    setFresh(new Set(added))
    setOpen(true)
    chime()
  }, [items])
  useEffect(() => {
    // browsers only allow sound after the page has been touched once
    const h = () => unlockSound()
    window.addEventListener('pointerdown', h, { once: true })
    window.addEventListener('keydown', h, { once: true })
    return () => {
      window.removeEventListener('pointerdown', h)
      window.removeEventListener('keydown', h)
    }
  }, [])
  useEffect(() => {
    if (!open) return
    const h = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', h)
    return () => {
      document.removeEventListener('pointerdown', h)
      setFresh(new Set()) // once the list has been closed, nothing in it is new any more
    }
  }, [open])
  return (
    <div ref={ref} className="sm:relative" data-tour="bell">
      <IconButton label="Notifications" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="relative">
        <Bell size={20} />
        {items.length > 0 && (
          <span className="tnum absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-bad px-1 text-[10px] leading-none font-bold text-white">{items.length}</span>
        )}
      </IconButton>
      {open && (
        <div className="absolute inset-x-2 top-14 z-40 overflow-hidden rounded-xl bg-surface shadow-pop sm:inset-x-auto sm:top-11 sm:right-0 sm:w-[340px]">
          <div className="flex items-center justify-between border-b border-line py-1 pr-1.5 pl-4">
            <p className="text-sm font-semibold">Notifications</p>
            <IconButton
              label={sound ? 'Turn alert sound off' : 'Turn alert sound on'}
              aria-pressed={sound}
              onClick={() => {
                setSoundOn(!sound)
                setSound(!sound)
                if (!sound) chime(true)
              }}
            >
              {sound ? <SpeakerHigh size={18} /> : <SpeakerSlash size={18} />}
            </IconButton>
          </div>
          <ul className="max-h-[60dvh] overflow-y-auto sm:max-h-[360px]">
            {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-2">Nothing needs your attention.</li>}
            {items.map((n) => (
              <li key={n.id}>
                <button
                  onClick={() => {
                    nav(n.to)
                    setOpen(false)
                  }}
                  className="block w-full border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface-2"
                >
                  <p className="flex items-center gap-2 text-sm font-medium text-ink">
                    {fresh.has(n.id) && <span className="h-2 w-2 shrink-0 rounded-full bg-bad" aria-label="New" />}
                    {n.text}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-2">{n.sub}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function Clock_() {
  const now = useNow(15000)
  return (
    <div className="ml-1 hidden leading-tight lg:block">
      <p className="tnum text-sm font-semibold text-ink">{fmtTime(now)}</p>
      <p className="text-xs text-ink-2">{fmtDate(now, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
    </div>
  )
}

function Topbar({ onMenu, title }: { onMenu: () => void; title: string }) {
  const theme = useStore((s) => s.theme)
  const toggleTheme = useStore((s) => s.toggleTheme)
  const toggleNav = useStore((s) => s.toggleNav)
  const logout = useStore((s) => s.logout)
  const user = useCurrentUser()!
  const online = useOnline()
  const t = useT()
  const [account, setAccount] = useState(false)
  const toast = useStore((s) => s.toast)
  // opening the drawer with no sale is a permission, and every time is written to the audit log
  const noSale = () =>
    openDrawer().then(
      () => {
        toast('Cash drawer opened')
        void request('POST', 'drawer/open', { reason: 'No sale' }).catch(() => {})
      },
      (e: Error) => toast(`Cash drawer: ${e.message}`, 'error'),
    )
  return (
    <header className="relative flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-2 sm:gap-2 sm:px-4">
      <span className="lg:hidden">
        <IconButton label="Open menu" onClick={onMenu}>
          <List size={22} />
        </IconButton>
      </span>
      <span className="hidden lg:block">
        <IconButton label="Toggle sidebar" onClick={toggleNav}>
          <SidebarSimple size={20} />
        </IconButton>
      </span>
      <p className="min-w-0 truncate text-[15px] font-semibold lg:hidden">{title}</p>
      <Clock_ />
      <div className="flex-1" />
      {!online && (
        <span role="status" className="mr-1 inline-flex h-8 items-center gap-1.5 rounded-md bg-warn-soft px-2 text-xs font-semibold text-warn" title="No connection to the server — changes cannot be saved until it returns">
          <WifiSlash size={15} weight="bold" /> Offline
        </span>
      )}
      <TableCodeChip />
      <LangToggle className="hidden sm:flex" />
      <IconButton label="Toggle theme" onClick={toggleTheme}>
        {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
      </IconButton>
      {can(user.role, 'openDrawer') && drawerConfig().kind !== 'none' && (
        <IconButton label="Open cash drawer (no sale)" onClick={noSale}>
          <LockKeyOpen size={20} />
        </IconButton>
      )}
      <Notifications />
      <div className="mx-1 hidden h-6 w-px bg-line sm:block" />
      <button data-tour="account" onClick={() => setAccount(true)} title="Change password" aria-label={`${user.name} — change password`} className="flex items-center gap-2.5 rounded-lg py-1 pr-1 pl-1 text-left hover:bg-surface-2 sm:pr-2">
        <Avatar name={user.name} hue={user.hue} size={32} />
        <div className="hidden leading-tight md:block">
          <p className="text-sm font-semibold text-ink">{user.name}</p>
          <p className="text-xs text-ink-2">{user.role}</p>
        </div>
      </button>
      <IconButton label={t('Sign out')} onClick={logout}>
        <SignOut size={20} />
      </IconButton>
      {account && <PasswordModal onClose={() => setAccount(false)} />}
    </header>
  )
}

/** Phones: the screens this role uses most, one thumb-reach away. Everything else sits behind “More”. */
function TabBar({ onMore }: { onMore: () => void }) {
  const screens = useStore((s) => s.me?.screens)
  const t = useT()
  if (!screens) return null
  const all = screensFor(screens)
  const items = all.slice(0, all.length > 5 ? 4 : 5)
  const tab = 'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium'
  return (
    <nav className="pb-safe flex shrink-0 border-t border-line bg-surface md:hidden print:hidden">
      {items.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.to === '/'} className={({ isActive }) => clsx(tab, 'h-14', isActive ? 'text-brand' : 'text-ink-2')}>
          {({ isActive }) => (
            <>
              <i.icon size={22} weight={isActive ? 'fill' : 'regular'} />
              <span className="max-w-full truncate px-1">{t(SHORT[i.label] ?? i.label)}</span>
            </>
          )}
        </NavLink>
      ))}
      {all.length > items.length && (
        <button onClick={onMore} className={clsx(tab, 'h-14 text-ink-2')}>
          <DotsThree size={22} weight="bold" />
          <span>More</span>
        </button>
      )}
    </nav>
  )
}
const SHORT: Record<string, string> = { 'Point of Sale': 'POS', 'Floor Plan': 'Tables', Dashboard: 'Home' }

export function Layout() {
  const loc = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const [navOpen, setNavOpen] = useState(false)
  const t = useT()
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0)
  }, [loc.pathname])
  const current = ALL_SCREENS.find((i) => i.to === loc.pathname)
  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setNavOpen(true)} title={t(current?.label ?? APP_NAME)} />
        <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
        <TabBar onMore={() => setNavOpen(true)} />
      </div>
      <Tour />
    </div>
  )
}
