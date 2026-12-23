import {
  Browsers,
  CalendarCheck,
  CaretDown,
  CaretRight,
  CashRegister,
  ChartLineUp,
  ChatsCircle,
  Check,
  ChefHat,
  Clock,
  CookingPot,
  CreditCard,
  Crown,
  Desktop,
  DeviceMobile,
  DeviceTablet,
  Door,
  ForkKnife,
  IdentificationBadge,
  Key,
  Lock,
  Minus,
  Package,
  QrCode,
  Receipt,
  ShieldCheck,
  Storefront,
  Timer,
  UsersThree,
  Wallet,
} from '@phosphor-icons/react'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Closing, Frame, Reveal, Wrap } from './parts'
import { asset } from './util'

type IconType = typeof Check

function Head({ eyebrow, title, sub, center }: { eyebrow?: string; title: ReactNode; sub?: string; center?: boolean }) {
  return (
    <Reveal className={clsx(center && 'mx-auto text-center')}>
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h2 className={clsx('serif h-section max-w-[18ch]', center && 'mx-auto')}>{title}</h2>
      {sub && <p className={clsx('lead mt-5 max-w-[560px]', center && 'mx-auto')}>{sub}</p>}
    </Reveal>
  )
}

function Ticks({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={clsx('space-y-2.5', className)}>
      {items.map((t) => (
        <li key={t} className="flex items-start gap-2.5 text-[15px]">
          <span className="tick mt-1">
            <Check size={15} weight="bold" />
          </span>
          {t}
        </li>
      ))}
    </ul>
  )
}

// ---- hero ---------------------------------------------------------------------------------------

function Fan() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const id = requestAnimationFrame(() => ref.current?.classList.add('in'))
    return () => cancelAnimationFrame(id)
  }, [])
  return (
    <div ref={ref} className="fan mx-auto max-w-[980px]">
      <div className="fan-card fan-l">
        <span className="fan-label bg-[var(--s-brand)] text-white">Point of sale</span>
        <Frame src="pos_order.webp" alt="The point of sale screen with an order for table one" eager />
      </div>
      <div className="fan-card fan-r">
        <span className="fan-label card text-[var(--s-ink)]">Reservations</span>
        <Frame src="reservations.webp" alt="The reservations screen with tonight's bookings and the waitlist" eager />
      </div>
      <div className="fan-card fan-c">
        <span className="fan-label card text-[var(--s-ink)]">Dashboard</span>
        <Frame src="dashboard.webp" alt="The Northline POS dashboard showing today's sales, open checks and kitchen activity" eager />
      </div>
    </div>
  )
}

const FACTS = [
  { to: 16, suffix: '', label: 'screens behind one sign in' },
  { to: 7, suffix: '', label: 'roles ready on day one' },
  { to: 2, suffix: ' sec', label: 'for an order to reach every screen' },
  { to: 0, suffix: '', label: 'extra apps to pay for' },
]

function Hero() {
  return (
    <section className="pt-8 pb-12 sm:pt-12 lg:pb-16">
      <Wrap>
        <div className="mx-auto max-w-[980px] text-center">
          <Reveal>
            <Link to="/#guests" className="glass inline-flex items-center gap-2 rounded-md py-1 pr-3 pl-1 text-[14px] text-[var(--s-ink)]">
              <span className="rounded bg-[var(--s-brand)] px-2.5 py-0.5 text-[12px] font-semibold text-white">New</span>
              Guests order from the table with a QR code <CaretRight size={12} weight="bold" className="text-[var(--s-ink-3)]" />
            </Link>
            <p className="eyebrow mt-6 !text-[15px]">Restaurant POS for full service, quick service and bars</p>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="serif h-hero mt-4">One calm system for your busiest night.</h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="lead mx-auto mt-5 max-w-[540px]">
              The till, the kitchen, the floor, your guests and your team, all in one place. No stitched together apps and no hardware you are locked into.
            </p>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-5">
              <Link to="/contact?topic=demo" className="btn btn-primary w-full sm:w-auto">
                Book a demo
              </Link>
              <Link to="/auth?mode=restaurant" className="btn btn-ghost">
                Create your restaurant <CaretRight size={15} weight="bold" />
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[14px] text-[var(--s-ink-2)]">
              {['Works on phone, tablet and computer', 'Works with your card machine', 'Set up in an afternoon'].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check size={14} weight="bold" className="text-[var(--s-brand-2)]" /> {t}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <div className="mt-12 sm:mt-14">
          <Fan />
        </div>
        <Reveal delay={500} className="relative z-10 mx-auto -mt-2 flex max-w-[660px] justify-center sm:-mt-6">
          <div className="glass flex flex-col items-center gap-3 rounded-md py-3 pr-3 pl-5 text-center text-[15px] sm:flex-row sm:py-2 sm:pr-2 sm:text-left">
            <p className="text-[var(--s-ink-2)]">
              <strong className="font-semibold text-[var(--s-ink)]">One order.</strong> It reaches the kitchen, the floor plan and your reports at once.
            </p>
            <Link to="/#story" className="btn btn-sm btn-primary shrink-0">
              See how
            </Link>
          </div>
        </Reveal>

        <Reveal className="mt-12 lg:mt-16">
          <dl className="grid grid-cols-2 gap-y-8 border-y border-[var(--s-line)] py-8 lg:grid-cols-4">
            {FACTS.map((f, i) => (
              <div key={f.label} className={clsx('px-4 text-center', i > 0 && 'lg:border-l lg:border-[var(--s-line)]')}>
                <dt className="sr-only">{f.label}</dt>
                <dd>
                  <span className="serif block text-[clamp(2rem,3.4vw,2.75rem)] leading-none">
                    {f.to}
                    {f.suffix}
                  </span>
                  <span className="mt-2 block text-[14px] text-[var(--s-ink-2)]">{f.label}</span>
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </Wrap>
    </section>
  )
}

// ---- pick a screen ------------------------------------------------------------------------------

const SCREENS: { id: string; label: string; title: string; text: string; points: string[]; img: string; alt: string }[] = [
  {
    id: 'till',
    label: 'Till',
    title: 'A till your servers learn in one shift.',
    text: 'Dine in, takeout and delivery from one screen. Pick the table, tap the dishes, add the guest, and send.',
    points: ['Options, notes and discounts on every line', 'The table is held the moment you choose it', 'Guest profiles a tap away'],
    img: 'pos_order.webp',
    alt: 'The point of sale screen with an open order',
  },
  {
    id: 'floor',
    label: 'Floor',
    title: 'See the whole room at a glance.',
    text: 'Every table by area, with who is seated, for how long and what they owe. Add or move tables whenever the room changes.',
    points: ['Free, held, seated and ready to clear', 'Open check totals on each table', 'Your own layout, by area'],
    img: 'tables.webp',
    alt: 'The floor plan with tables by area',
  },
  {
    id: 'pay',
    label: 'Payment',
    title: 'Take payment without the pause.',
    text: 'Split the check, add the tip and take cash or card. Keep the card machine you already have and confirm on the till.',
    points: ['Split evenly or pay part now', 'Suggested tips or a custom amount', 'Refunds recorded against the check'],
    img: 'pay.webp',
    alt: 'The payment window with split and tip choices',
  },
  {
    id: 'menu',
    label: 'Menu',
    title: 'Change the menu in seconds, everywhere.',
    text: 'Categories, sizes, add ons and real dish photos, all yours to edit. Switch an item off and it disappears from every till and every phone.',
    points: ['Price, cost and margin side by side', 'Allergens on every dish', 'One switch when you run out'],
    img: 'menu.webp',
    alt: 'The menu screen with prices, costs and margins',
  },
]

function Screens() {
  const [tab, setTab] = useState(0)
  // the tabs move on by themselves until someone picks one
  const [auto, setAuto] = useState(true)
  const s = SCREENS[tab]
  return (
    <section id="product" className="py-14 lg:py-20">
      <Wrap className="seg-wrap">
        <Head center title="Start with the screen you need." />
        <Reveal delay={80} className="mt-9 flex justify-center">
          <div className="seg" role="tablist" aria-label="Screens">
            {SCREENS.map((x, i) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                id={`tab-${x.id}`}
                aria-selected={tab === i}
                aria-controls="screen-panel"
                onClick={() => {
                  setTab(i)
                  setAuto(false)
                }}
              >
                {x.label}
                {auto && tab === i && <span className="seg-bar" aria-hidden="true" onAnimationEnd={() => setTab((i + 1) % SCREENS.length)} />}
              </button>
            ))}
          </div>
        </Reveal>
        <Reveal delay={140} className="mt-10">
          <div id="screen-panel" role="tabpanel" aria-labelledby={`tab-${s.id}`} className="panel overflow-hidden rounded-2xl ">
            <div key={s.id} className="tab-in grid items-end gap-10 px-6 pt-9 sm:px-10 sm:pt-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12 lg:pl-14 lg:pr-0">
              <div className="pb-2 lg:self-center lg:pb-12">
                <h3 className="serif h-card max-w-[14ch]">{s.title}</h3>
                <p className="mt-3 text-[16px] text-[var(--s-ink-2)]">{s.text}</p>
                <Ticks items={s.points} className="mt-6" />
                <Link to="/contact?topic=demo" className="btn btn-sm btn-primary mt-8 !h-10 !px-5 !text-[15px]">
                  See it in a demo
                </Link>
              </div>
              <div className="shot overflow-hidden rounded-t-[10px] !border-b-0 lg:rounded-tr-none">
                <img src={asset(s.img)} alt={s.alt} width={1760} height={990} decoding="async" className="block h-auto w-full lg:w-[118%] lg:max-w-none" />
              </div>
            </div>
          </div>
        </Reveal>
      </Wrap>
    </section>
  )
}

// ---- the problem --------------------------------------------------------------------------------

const OLD_TOOLS: { icon: IconType; name: string; pain: string }[] = [
  { icon: CashRegister, name: 'The till', pain: 'Knows the sale, nothing else' },
  { icon: Receipt, name: 'The kitchen printer', pain: 'Paper tickets that get lost' },
  { icon: CalendarCheck, name: 'The booking app', pain: 'Never talks to the floor' },
  { icon: Clock, name: 'The schedule sheet', pain: 'Hours typed in twice' },
  { icon: ChatsCircle, name: 'The group chat', pain: 'Work mixed with everything else' },
]

function Problem() {
  return (
    <section className="py-14 lg:py-20">
      <Wrap className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div>
          <Head eyebrow="The problem" title="It is 7:40 on a Friday, and you are running five systems." />
          <Reveal delay={100}>
            <div className="mt-5 max-w-[500px] space-y-3.5 text-[15px] text-[var(--s-ink-2)]">
              <p>
                The till takes the order. A printer in the kitchen spits out a ticket. The host checks a separate app for the 8:00 party. Someone asks who is
                closing tonight, and the answer is buried in a chat thread.
              </p>
              <p>
                Every one of those tools does its small job. None of them knows about the others. So your people become the glue, carrying information from
                one screen to the next while the room fills up.
              </p>
              <p className="font-medium text-[var(--s-ink)]">That is where orders get lost, tables sit empty and good staff burn out.</p>
            </div>
          </Reveal>
        </div>
        <Reveal className="merge panel rounded-2xl p-4 sm:p-5">
          <ul className="space-y-2">
            {OLD_TOOLS.map((t, i) => (
              <Reveal key={t.name} delay={i * 90}>
                <li className="card flex items-center gap-4 rounded-lg px-4 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--s-sand)] text-[var(--s-ink-2)]">
                    <t.icon size={20} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold tracking-[-0.015em]">{t.name}</p>
                    <p className="text-[14px] text-[var(--s-ink-2)]">{t.pain}</p>
                  </div>
                  <span className="merge-chip ml-auto hidden shrink-0 justify-items-end text-[12px] font-medium sm:grid" aria-hidden="true">
                    <span className="is-before rounded-md bg-[var(--s-sand)] px-2.5 py-1 text-[var(--s-ink-2)]" style={{ transitionDelay: `${1500 + i * 160}ms` }}>
                      Separate
                    </span>
                    <span className="is-after inline-flex items-center gap-1 rounded-md bg-[var(--s-brand-soft)] px-2.5 py-1 text-[var(--s-brand)]" style={{ transitionDelay: `${1500 + i * 160}ms` }}>
                      <Check size={11} weight="bold" /> Connected
                    </span>
                  </span>
                </li>
              </Reveal>
            ))}
          </ul>
          <Reveal delay={520}>
            <div className="mt-2 flex items-center gap-4 rounded-lg bg-[var(--s-brand)] px-4 py-4 text-white shadow-[0_18px_36px_-18px_rgba(15,77,60,.8)]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-white/15">
                <Storefront size={22} />
              </span>
              <div>
                <p className="text-[17px] font-semibold tracking-[-0.015em]">Northline POS</p>
                <p className="text-[14px] text-white/75">All five, sharing the same information, on every screen at once.</p>
              </div>
            </div>
          </Reveal>
        </Reveal>
      </Wrap>
    </section>
  )
}

// ---- a night on Northline: the pinned story -----------------------------------------------------

const NIGHT: { time: string; kicker: string; title: string; text: string; img: string; alt: string }[] = [
  {
    time: '4:00 PM',
    kicker: 'Prep',
    title: 'Start with the truth about your stock.',
    text: 'Before anyone lights a burner, the kitchen knows what is running low. Northline proposes one purchase order per supplier, and receiving the delivery puts it straight back into stock.',
    img: 'inventory.webp',
    alt: 'The inventory screen with stock levels against par',
  },
  {
    time: '5:30 PM',
    kicker: 'Doors',
    title: 'The floor is set before the first guest.',
    text: 'Bookings from your own reservation link are waiting. The host sees who is coming, seats a walk in and works the waitlist without asking anyone.',
    img: 'reservations.webp',
    alt: 'The reservations screen with bookings and the waitlist',
  },
  {
    time: '7:45 PM',
    kicker: 'Rush',
    title: 'The rush hits. The kitchen stays quiet.',
    text: 'A server taps in table seven. Two seconds later the grill, the fryer and the bar each see their part of the ticket. A guest on the patio orders another round from their phone. Nobody shouts.',
    img: 'kitchen.webp',
    alt: 'The kitchen display with new, preparing and ready tickets',
  },
  {
    time: '11:15 PM',
    kicker: 'Close',
    title: 'You close out knowing how it went.',
    text: 'Checks are paid, tips are counted and the day is closed. Sales by hour, by category and by server are already there, and the hours your team worked flow into payroll.',
    img: 'reports.webp',
    alt: 'The reports screen with net sales and the sales trend',
  },
]

function Night() {
  const [active, setActive] = useState(0)
  const steps = useRef<(HTMLLIElement | null)[]>([])
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return
    // a step becomes the current one when it crosses the middle of the screen
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i))
      },
      { rootMargin: '-48% 0px -48% 0px' },
    )
    steps.current.forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [])
  return (
    <section id="story" className="py-14 lg:py-20">
      <Wrap>
        <Head center title="From first prep to last check." sub="Follow one evening through Northline POS. Each step is a screen your team already knows how to use." />
        <div className="mt-10 grid gap-10 lg:mt-0 lg:grid-cols-2 lg:gap-16">
          <ol className="relative lg:border-l lg:border-[var(--s-line)]">
            {NIGHT.map((n, i) => (
              <li
                key={n.time}
                data-i={i}
                data-on={active === i}
                ref={(el) => {
                  steps.current[i] = el
                }}
                className="story-step relative flex flex-col justify-center pb-14 lg:min-h-[56vh] lg:pb-0 lg:pl-11"
              >
                <span className="story-dot absolute top-1/2 -left-[15px] hidden h-[30px] w-[30px] -translate-y-1/2 items-center justify-center rounded-full border border-[rgba(11,44,35,.2)] bg-[var(--s-paper)] text-[13px] font-semibold text-[var(--s-ink-2)] lg:flex">
                  {i + 1}
                </span>
                <p className="eyebrow">
                  {n.kicker} <span className="font-normal text-[var(--s-ink-3)]">· {n.time}</span>
                </p>
                <h3 className="serif h-card mt-2 max-w-[16ch]">{n.title}</h3>
                <p className="mt-2.5 max-w-[440px] text-[15px] text-[var(--s-ink-2)]">{n.text}</p>
                <div className="panel mt-7 rounded-xl p-4 lg:hidden">
                  <Frame src={n.img} alt={n.alt} />
                </div>
              </li>
            ))}
          </ol>
          <div className="hidden lg:block">
            <div className="panel sticky top-24 h-[calc(100vh-8rem)] max-h-[520px] overflow-hidden rounded-2xl">
              {NIGHT.map((n, i) => (
                <div key={n.time} className="story-img" data-on={active === i} aria-hidden={active !== i}>
                  <Frame src={n.img} alt={n.alt} className="w-full" />
                </div>
              ))}
              <div className="absolute inset-x-0 bottom-7 flex justify-center gap-1.5" aria-hidden="true">
                {NIGHT.map((n, i) => (
                  <span key={n.time} className={clsx('h-1.5 rounded-full transition-all duration-500', active === i ? 'w-6 bg-[var(--s-brand)]' : 'w-1.5 bg-[rgba(15,77,60,.25)]')} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </Wrap>
    </section>
  )
}

// ---- everything included ------------------------------------------------------------------------

const FEATURES: { icon: IconType; title: string; text: string }[] = [
  { icon: CashRegister, title: 'Point of sale', text: 'Dine in, takeout and delivery from one screen, with options, discounts and guests attached to the check.' },
  { icon: CookingPot, title: 'Kitchen display', text: 'Tickets land by station with timers, so the line sees what to cook next and what is running late.' },
  { icon: Door, title: 'Floor plan', text: 'Add tables, group them by area and watch each one move from free to seated to paid.' },
  { icon: CalendarCheck, title: 'Reservations', text: 'Share your own booking link. Requests arrive as alerts, and you confirm or decline with one tap.' },
  { icon: QrCode, title: 'QR ordering', text: 'Print one code per table, once. Guests order from their phone and it joins the same check.' },
  { icon: ForkKnife, title: 'Menu', text: 'Categories, sizes, add ons and dish photos, all editable by you, live on every screen in seconds.' },
  { icon: Package, title: 'Inventory', text: 'Par levels, low stock alerts and purchase orders grouped by supplier, received back into stock.' },
  { icon: UsersThree, title: 'Team and roles', text: 'Invite staff with a restaurant ID, approve them, and decide exactly which screens each role opens.' },
  { icon: Wallet, title: 'Attendance and payroll', text: 'A manager marks attendance. Hours, overtime, tips and salary are worked out for each pay period.' },
  { icon: ChatsCircle, title: 'Team messages', text: 'A built in inbox for the whole team, so shift notes stay at work and out of personal chats.' },
  { icon: ChartLineUp, title: 'Reports', text: 'Sales by hour, category and server, taxes collected, labor cost and how today compares with usual.' },
  { icon: CreditCard, title: 'Payments', text: 'Cash, card and split checks. Keep the card machine you already have and confirm on the till.' },
]

function Features() {
  return (
    <section id="features" className="panel py-14 lg:py-20">
      <Wrap>
        <Head eyebrow="Everything included" title="Twelve tools. One to learn." sub="Nothing here is an add on. Every restaurant gets the whole system from the first day." />
        <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 70}>
              <article className="card hover-lift h-full rounded-xl p-6">
                <span className="icon-tile">
                  <f.icon size={22} />
                </span>
                <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.02em]">{f.title}</h3>
                <p className="mt-1.5 text-[15px] leading-[1.5] text-[var(--s-ink-2)]">{f.text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </Wrap>
    </section>
  )
}

// ---- roles --------------------------------------------------------------------------------------

const ROLES: { icon: IconType; role: string; sees: string }[] = [
  { icon: Crown, role: 'Owner', sees: 'Everything, including who can see what' },
  { icon: IdentificationBadge, role: 'Manager', sees: 'Service, team, stock, payroll and reports' },
  { icon: ForkKnife, role: 'Server', sees: 'The till, tables, orders and reservations' },
  { icon: ChefHat, role: 'Cook', sees: 'The kitchen display and nothing to distract from it' },
]

function Roles() {
  return (
    <section id="team" className="py-14 lg:py-20">
      <Wrap className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <Reveal className="panel order-2 rounded-2xl p-5 sm:p-9 lg:order-1">
          <Frame src="roles.webp" alt="The roles and access screen where the owner chooses which screens each role can open" />
        </Reveal>
        <div className="order-1 lg:order-2">
          <Head
            eyebrow="Built around your team"
            title="Everyone opens the app and sees only their job."
            sub="New hires join with your restaurant ID and wait for your approval. You pick a role, and a short guided tour does the rest."
          />
          <ul className="mt-8 divide-y divide-[var(--s-line)] border-y border-[var(--s-line)]">
            {ROLES.map((r, i) => (
              <Reveal key={r.role} delay={i * 70}>
                <li className="list-hover flex items-center gap-4 py-3.5">
                  <span className="icon-tile !h-10 !w-10 shrink-0">
                    <r.icon size={20} />
                  </span>
                  <p className="w-24 shrink-0 text-[15px] font-semibold tracking-[-0.015em]">{r.role}</p>
                  <p className="text-[15px] text-[var(--s-ink-2)]">{r.sees}</p>
                </li>
              </Reveal>
            ))}
          </ul>
        </div>
      </Wrap>
    </section>
  )
}

// ---- on the owner's phone, and on every screen ------------------------------------------------

const AWAY: { icon: IconType; title: string; text: string }[] = [
  { icon: ChartLineUp, title: 'Sales and open checks', text: 'Today against your goal, updated as checks are paid.' },
  { icon: Timer, title: 'Kitchen ticket times', text: 'How long tickets are taking and which ones are running late.' },
  { icon: Clock, title: 'Who is on the clock', text: 'Attendance, late arrivals and labor cost for the day.' },
  { icon: Receipt, title: 'Every report', text: 'Sales, menu, team and tax reports for any period.' },
]

const DEVICES: { icon: IconType; name: string; text: string }[] = [
  { icon: DeviceMobile, name: 'Phone', text: 'For the owner on the go and for servers on the floor.' },
  { icon: DeviceTablet, name: 'Tablet', text: 'At the till, at the host stand and at the table.' },
  { icon: Desktop, name: 'Computer', text: 'For the back office and the kitchen screen.' },
]

function Phone({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <div className={clsx('rounded-[26px] bg-[var(--s-ink)] p-[6px] shadow-[0_30px_50px_-28px_rgba(11,44,35,.55)] sm:rounded-[30px] sm:p-[7px]', className)}>
      <img src={asset(src)} alt={alt} width={780} height={1600} loading="lazy" decoding="async" className="block h-auto w-full rounded-[20px] sm:rounded-[23px]" />
    </div>
  )
}

function Anywhere() {
  return (
    <section id="mobile" className="py-14 lg:py-20">
      <Wrap>
        <div className="grid items-center gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
          <div>
            <Head
              eyebrow="From your phone"
              title="Not at the restaurant tonight? You still see all of it."
              sub="An owner should not have to call the manager to ask how the night is going. Open Northline POS on your phone and the whole restaurant is there, as it happens."
            />
            <ul className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {AWAY.map((p, i) => (
                <Reveal key={p.title} delay={i * 60}>
                  <li className="flex gap-3.5">
                    <span className="icon-tile !h-10 !w-10 shrink-0">
                      <p.icon size={20} />
                    </span>
                    <div>
                      <h3 className="text-[15px] font-semibold tracking-[-0.015em]">{p.title}</h3>
                      <p className="mt-1 text-[15px] leading-[1.5] text-[var(--s-ink-2)]">{p.text}</p>
                    </div>
                  </li>
                </Reveal>
              ))}
            </ul>
          </div>
          <Reveal delay={100} className="panel flex items-end justify-center overflow-hidden rounded-2xl px-4 pt-8 sm:px-8 sm:pt-10">
            <Phone src="phone_reports.webp" alt="The reports screen on a phone, with net sales, orders and the sales trend" className="-mr-[4%] -mb-[18%] w-[31%]" />
            <Phone src="phone_dash.webp" alt="The dashboard on a phone, with today's net sales, orders, average check and sales by hour" className="relative z-10 -mb-[10%] w-[37%]" />
            <Phone src="phone_kitchen.webp" alt="The kitchen display on a phone, with active tickets and their timers" className="-mb-[18%] -ml-[4%] w-[31%]" />
          </Reveal>
        </div>

        <div className="mt-14 grid items-center gap-10 border-t border-[var(--s-line)] pt-12 lg:mt-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <Reveal>
            <h3 className="serif h-card max-w-[20ch] !text-[clamp(1.4rem,2.2vw,1.75rem)]">One system that fits every screen you own.</h3>
            <p className="mt-4 max-w-[460px] text-[16px] leading-[1.55] text-[var(--s-ink-2)]">
              Northline POS adjusts itself to a phone, a tablet or a computer. There is no separate app to download and nothing to keep updated.
            </p>
            <ul className="mt-6 divide-y divide-[var(--s-line)] border-y border-[var(--s-line)]">
              {DEVICES.map((d) => (
                <li key={d.name} className="flex items-center gap-4 py-3">
                  <d.icon size={22} className="shrink-0 text-[var(--s-brand)]" />
                  <p className="w-20 shrink-0 text-[15px] font-semibold tracking-[-0.015em]">{d.name}</p>
                  <p className="text-[15px] text-[var(--s-ink-2)]">{d.text}</p>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={100} className="flex items-end justify-center gap-[3%]">
            <Phone src="phone_tables.webp" alt="The floor plan on a phone" className="w-[15%] !rounded-[14px] !p-[3px] sm:!rounded-[20px] sm:!p-[5px] [&>img]:!rounded-[11px] sm:[&>img]:!rounded-[15px]" />
            <div className="w-[34%] rounded-[10px] bg-[var(--s-ink)] p-[4px] shadow-[0_30px_50px_-28px_rgba(11,44,35,.55)] sm:rounded-[14px] sm:p-[7px]">
              <img src={asset('tablet_pos.webp')} alt="The point of sale on a tablet" width={2048} height={1480} loading="lazy" decoding="async" className="block h-auto w-full rounded-[6px] sm:rounded-[8px]" />
            </div>
            <Frame src="dashboard.webp" alt="The dashboard on a computer" className="w-[45%] !rounded-[8px] sm:!rounded-[10px]" />
          </Reveal>
        </div>
      </Wrap>
    </section>
  )
}

// ---- guest ordering -----------------------------------------------------------------------------

const GUEST_POINTS: { icon: IconType; title: string; text: string }[] = [
  { icon: QrCode, title: 'Print once, use for years', text: 'Each table has a permanent code. You never reprint because the menu changed.' },
  { icon: Key, title: 'A fresh code every day', text: 'Ordering to a table needs the code of the day from your till, so a photo of the QR is useless tomorrow or from home.' },
  { icon: ShieldCheck, title: 'Your team stays in control', text: 'Phone orders wait for a quick accept from staff before the kitchen starts cooking.' },
  { icon: Storefront, title: 'A menu link for takeout', text: 'Share one link anywhere. Guests order for pickup inside the hours and holidays you set.' },
]

function Guests() {
  return (
    <section id="guests" className="on-deep bg-[var(--s-deep)] py-14 lg:py-20">
      <Wrap className="grid items-center gap-14 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
        <div>
          <Head
            eyebrow="For your guests"
            title="Let the table order the next round themselves."
            sub="Guests scan, browse your menu with photos and send their order. No app to download, no account, and no way to abuse it from outside your walls."
          />
          <div className="mt-8 grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {GUEST_POINTS.map((p, i) => (
              <Reveal key={p.title} delay={i * 70}>
                <p.icon size={26} className="text-[#8fd6bd]" />
                <h3 className="mt-3 text-[16px] font-semibold tracking-[-0.02em]">{p.title}</h3>
                <p className="muted mt-1 text-[15px] leading-[1.5]">{p.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
        <Reveal delay={140} className="relative mx-auto w-full max-w-[310px]">
          <div className="relative rounded-[34px] bg-[#0f2a22] p-2.5 shadow-[0_50px_90px_-40px_rgba(0,0,0,.9)] ring-1 ring-white/10">
            <div className="mx-auto mb-2 h-5 w-24 rounded-full bg-black/50" aria-hidden="true" />
            <img src={asset('guest.webp')} alt="The menu a guest sees on their phone after scanning the table code" width={720} height={797} loading="lazy" decoding="async" className="block h-auto w-full rounded-[25px]" />
          </div>
          <div className="absolute top-1/3 -left-6 hidden items-center gap-2.5 rounded-lg bg-[#fbf9f6] py-2 pr-4 pl-2 text-[14px] font-medium text-[var(--s-ink)] shadow-[0_18px_36px_-14px_rgba(0,0,0,.6)] sm:flex">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--s-brand)] text-white">
              <Check size={14} weight="bold" />
            </span>
            Order accepted
          </div>
        </Reveal>
      </Wrap>
    </section>
  )
}

// ---- comparison ---------------------------------------------------------------------------------

const COMPARE: { label: string; us: string; legacy: string | false; tablet: string | false }[] = [
  { label: 'Hardware', us: 'Any computer, tablet or phone', legacy: 'Their terminals only', tablet: 'Their tablets and stands' },
  { label: 'Kitchen display', us: 'Included', legacy: 'Printer or extra hardware', tablet: 'Paid add on' },
  { label: 'Reservations and booking link', us: 'Included', legacy: false, tablet: 'Separate product' },
  { label: 'QR ordering at the table', us: 'Included, with a daily code', legacy: false, tablet: 'Paid add on' },
  { label: 'Inventory and purchase orders', us: 'Included', legacy: 'Basic counts', tablet: 'Paid add on' },
  { label: 'Roles, attendance and payroll prep', us: 'Included', legacy: 'Limited', tablet: 'Paid add on' },
  { label: 'Team messages', us: 'Included', legacy: false, tablet: false },
  { label: 'Card machine', us: 'Keep the one you have', legacy: 'Tied to their processor', tablet: 'Tied to their processor' },
  { label: 'Training a new hire', us: 'A guided tour for their role', legacy: 'A binder and a shift', tablet: 'Help articles' },
]

function Cell({ value, strong }: { value: string | false; strong?: boolean }) {
  if (value === false)
    return (
      <span className="inline-flex items-center gap-2 text-[var(--s-ink-3)]">
        <Minus size={14} weight="bold" /> Not offered
      </span>
    )
  return (
    <span className={clsx('inline-flex items-start gap-2', strong ? 'font-medium text-[var(--s-ink)]' : 'text-[var(--s-ink-2)]')}>
      {strong && (
        <span className="mt-[3px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[var(--s-brand)] text-white">
          <Check size={11} weight="bold" />
        </span>
      )}
      {value}
    </span>
  )
}

function Compare() {
  return (
    <section id="compare" className="py-14 lg:py-20">
      <Wrap>
        <Head center title="Included here. Extra everywhere else." sub="A fair look at Northline next to the two setups most restaurants are choosing between." />
        {/* wide screens: a table */}
        <Reveal className="mt-9 hidden md:block">
          <div className="card overflow-hidden rounded-xl">
            <table className="w-full border-collapse text-left text-[15px]">
              <thead>
                <tr>
                  <th scope="col" className="w-[26%] px-7 py-5 text-[14px] font-medium text-[var(--s-ink-2)]">
                    What you need
                  </th>
                  <th scope="col" className="w-[28%] bg-[var(--s-brand-soft)] px-7 py-5 text-[16px] font-semibold tracking-[-0.02em]">
                    Northline POS
                  </th>
                  <th scope="col" className="px-7 py-5 text-[14px] font-medium text-[var(--s-ink-2)]">
                    Legacy terminal system
                  </th>
                  <th scope="col" className="px-7 py-5 text-[14px] font-medium text-[var(--s-ink-2)]">
                    Tablet POS with add ons
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((r) => (
                  <tr key={r.label} className="row-hover border-t border-[var(--s-line)]">
                    <th scope="row" className="px-7 py-3.5 font-medium">
                      {r.label}
                    </th>
                    <td className="bg-[var(--s-brand-soft)] px-7 py-3.5">
                      <Cell value={r.us} strong />
                    </td>
                    <td className="px-7 py-3.5">
                      <Cell value={r.legacy} />
                    </td>
                    <td className="px-7 py-3.5">
                      <Cell value={r.tablet} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
        {/* phones: one card per row */}
        <div className="mt-10 space-y-3 md:hidden">
          {COMPARE.map((r) => (
            <Reveal key={r.label}>
              <div className="card rounded-lg p-5 text-[16px]">
                <p className="font-semibold tracking-[-0.015em]">{r.label}</p>
                <dl className="mt-3 space-y-3">
                  <div>
                    <dt className="text-[13px] font-semibold text-[var(--s-brand-2)]">Northline POS</dt>
                    <dd className="mt-0.5">
                      <Cell value={r.us} strong />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[13px] font-medium text-[var(--s-ink-3)]">Legacy terminal system</dt>
                    <dd className="mt-0.5">
                      <Cell value={r.legacy} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[13px] font-medium text-[var(--s-ink-3)]">Tablet POS with add ons</dt>
                    <dd className="mt-0.5">
                      <Cell value={r.tablet} />
                    </dd>
                  </div>
                </dl>
              </div>
            </Reveal>
          ))}
        </div>
        <p className="mt-5 text-center text-[13px] text-[var(--s-ink-3)]">Based on typical setups in each category. Your current provider may differ.</p>
      </Wrap>
    </section>
  )
}

// ---- trust and getting started ------------------------------------------------------------------

const TRUST: { icon: IconType; title: string; text: string }[] = [
  { icon: Lock, title: 'Private by design', text: 'Each restaurant has its own secure ID and its own data. Nobody joins your team until you approve them.' },
  { icon: ShieldCheck, title: 'Checked on the server', text: 'Roles are enforced where it counts. Hiding a button is not security, so every request is verified.' },
  { icon: Browsers, title: 'Nothing to install', text: 'Open a browser on the devices you already own. Updates arrive for everyone at the same moment.' },
]

const STEPS = [
  { title: 'Create your restaurant', text: 'Register in about a minute. You become the owner and receive a secure restaurant ID, with a sample menu and floor plan to edit.' },
  { title: 'Bring in your team', text: 'Share the ID. Staff sign up on their own phones, you approve each person and choose their role.' },
  { title: 'Open for service', text: 'Add your menu and tables, print your QR codes, and take the first order the same day.' },
]

function Start() {
  return (
    <section className="panel py-14 lg:py-20">
      <Wrap>
        <Head center eyebrow="Getting started" title="Live before tonight's service." sub="No installer, no site visit, no weekend lost to setup." />
        <ol className="mt-9 grid gap-3 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={i * 90}>
              <li className="card hover-lift h-full rounded-xl p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--s-brand)] text-[15px] font-semibold text-white">{i + 1}</span>
                <h3 className="mt-4 text-[18px] font-semibold tracking-[-0.02em]">{s.title}</h3>
                <p className="mt-1.5 text-[15px] leading-[1.5] text-[var(--s-ink-2)]">{s.text}</p>
              </li>
            </Reveal>
          ))}
        </ol>
        <div className="mt-10 grid gap-x-10 gap-y-7 border-t border-[var(--s-line)] pt-10 md:grid-cols-3">
          {TRUST.map((t, i) => (
            <Reveal key={t.title} delay={i * 80}>
              <t.icon size={26} className="text-[var(--s-brass)]" />
              <h3 className="mt-3 text-[16px] font-semibold tracking-[-0.02em]">{t.title}</h3>
              <p className="mt-1 text-[15px] leading-[1.5] text-[var(--s-ink-2)]">{t.text}</p>
            </Reveal>
          ))}
        </div>
      </Wrap>
    </section>
  )
}

// ---- questions ----------------------------------------------------------------------------------

const FAQ = [
  {
    q: 'Does it work on phones and tablets?',
    a: 'Yes. Northline POS adjusts to the screen it is opened on, so the same system works on a phone, a tablet and a computer. Owners check sales, open checks and the kitchen from their phone, servers take orders on a tablet, and the back office uses a computer. There is no separate app to download or keep updated.',
  },
  {
    q: 'What hardware do I need?',
    a: 'Any modern computer, tablet or phone with a browser. Most restaurants use a tablet or touchscreen at the till, a screen in the kitchen and the phones their staff already carry. There is nothing to install and no hardware you have to buy from us.',
  },
  {
    q: 'Can I keep my current card machine?',
    a: 'Yes. Every restaurant can use its existing machine from day one: key the amount on the machine, then confirm the payment on the till. Direct connections that send the amount to the reader for you are built for Stripe, Square and Clover readers, and we will tell you where each one stands for your setup when we talk.',
  },
  {
    q: 'How do sales taxes work for my state?',
    a: 'You set your own taxes. Add each tax with its name and rate, and choose whether it applies to everything, to food only or to alcohol only. If you do not charge tax, switch it off.',
  },
  {
    q: 'Does it handle payroll?',
    a: 'It prepares payroll: attendance, hours, overtime rules, tips and salaries are worked out for each pay period, and you approve them. Tax withholding is calculated for Canada today. In the United States, switch the deductions off and hand the approved totals to your payroll provider.',
  },
  {
    q: 'How does QR ordering stop people ordering from outside?',
    a: 'The printed code never changes, but ordering to a table also needs a short code of the day that only appears on your till, and staff accept each phone order before the kitchen sees it. A photo of the code is no use tomorrow or from down the street.',
  },
  {
    q: 'Do you connect to delivery apps?',
    a: 'Direct connections to the delivery apps are in progress and need each company to approve them. Today, delivery and takeout orders are entered at the till or come in through your own menu link.',
  },
  {
    q: 'How long does it take to train my team?',
    a: 'Minutes for most roles. Each person sees only the screens their role needs, and a guided tour walks new staff through them the first time they sign in.',
  },
  {
    q: 'How much does it cost?',
    a: 'Tell us how many locations you run and we will send you a clear quote. You can also create your restaurant and explore the whole system before you speak to anyone.',
  },
]

function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className="py-14 lg:py-20">
      <Wrap className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <Head title="Questions owners ask first." sub="Straight answers, including the parts that are still on the way." />
          <Reveal delay={100}>
            <Link to="/contact" className="btn btn-ghost mt-6 !px-0">
              Ask something else <CaretRight size={15} weight="bold" />
            </Link>
          </Reveal>
        </div>
        <Reveal delay={80}>
          <ul className="border-t border-[var(--s-line)]">
            {FAQ.map((f, i) => {
              const on = open === i
              return (
                <li key={f.q} className="border-b border-[var(--s-line)]">
                  <h3>
                    <button type="button" aria-expanded={on} aria-controls={`faq-${i}`} onClick={() => setOpen(on ? null : i)} className="group flex w-full items-center gap-5 py-4 text-left text-[16px] font-semibold tracking-[-0.015em] transition-colors hover:text-[var(--s-brand-2)]">
                      <span className="flex-1">{f.q}</span>
                      <span className={clsx('flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-all duration-300', on ? 'rotate-180 bg-[var(--s-brand)] text-white' : 'bg-[var(--s-sand)] text-[var(--s-ink-2)]')}>
                        <CaretDown size={14} weight="bold" />
                      </span>
                    </button>
                  </h3>
                  <div id={`faq-${i}`} className="faq-body" data-open={on} role="region" aria-hidden={!on}>
                    <div>
                      <p className="max-w-[620px] pb-5 text-[15px] text-[var(--s-ink-2)]">{f.a}</p>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </Reveal>
      </Wrap>
    </section>
  )
}

export default function Home() {
  return (
    <>
      <Hero />
      <Screens />
      <Problem />
      <Night />
      <Features />
      <Roles />
      <Anywhere />
      <Guests />
      <Compare />
      <Start />
      <Faq />
      <Closing title="Your next service can run on one system." sub="See Northline POS working with your own menu and your own tables. A walkthrough takes about twenty minutes." />
    </>
  )
}
