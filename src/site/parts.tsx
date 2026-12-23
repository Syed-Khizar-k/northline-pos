import { ArrowRight, CalendarCheck, CaretDown, CaretRight, CashRegister, ChartLineUp, CookingPot, DeviceMobile, List, QrCode, UsersThree, X } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { APP_NAME } from '../config'
import { YEAR, asset, useVisitor } from './util'

/** The page width every section shares. */
export function Wrap({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('relative mx-auto w-full max-w-[1180px] px-5 sm:px-10', className)}>{children}</div>
}

/** Calls `seen` the first time the element scrolls into view. */
function useSeen<T extends HTMLElement>(seen: (el: T) => void) {
  const ref = useRef<T>(null)
  const cb = useRef(seen)
  useEffect(() => {
    cb.current = seen
  })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!('IntersectionObserver' in window)) {
      cb.current(el)
      return
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        cb.current(el)
        io.disconnect()
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return ref
}

/** Fades its content up the first time it scrolls into view. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useSeen<HTMLDivElement>((el) => el.classList.add('in'))
  return (
    <div ref={ref} className={clsx('rv', className)} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </div>
  )
}

export function Logo({ light }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label={`${APP_NAME} home`}>
      <span className={clsx('flex h-8 w-8 items-center justify-center rounded-[7px]', light ? 'bg-[#fbf9f6]' : 'bg-[var(--s-brand)]')}>
        <svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true">
          <path d="M9 23V9l14 14V9" fill="none" stroke={light ? '#0f4d3c' : '#fff'} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="text-[17px] font-semibold tracking-[-0.02em] whitespace-nowrap">{APP_NAME}</span>
    </Link>
  )
}

const LINKS: { to: string; label: string; menu?: boolean }[] = [
  { to: '/#product', label: 'Product', menu: true },
  { to: '/#story', label: 'How a night runs' },
  { to: '/#compare', label: 'Compare' },
  { to: '/#faq', label: 'Questions' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
]

const MENU = [
  { icon: CashRegister, title: 'Point of sale', text: 'Tables, takeout and delivery', to: '/#product' },
  { icon: CookingPot, title: 'Kitchen display', text: 'Tickets by station, with timers', to: '/#story' },
  { icon: CalendarCheck, title: 'Reservations', text: 'Your own booking link', to: '/#story' },
  { icon: QrCode, title: 'QR ordering', text: 'Guests order from the table', to: '/#guests' },
  { icon: DeviceMobile, title: 'On your phone', text: 'The whole restaurant, wherever you are', to: '/#mobile' },
  { icon: UsersThree, title: 'Team and payroll', text: 'Roles, attendance and pay', to: '/#team' },
  { icon: ChartLineUp, title: 'Reports', text: 'Sales, taxes and labor', to: '/#features' },
]

/** The section of the home page that is in the middle of the screen, for the header to mark. */
function useSection(ids: string[], on: boolean) {
  const [id, setId] = useState<string | null>(null)
  const key = ids.join()
  useEffect(() => {
    if (!on || !('IntersectionObserver' in window)) return
    const seen = new Set<string>()
    const list = key.split(',')
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) seen.add(e.target.id)
          else seen.delete(e.target.id)
        }
        setId(list.find((x) => seen.has(x)) ?? null)
      },
      { rootMargin: '-40% 0px -55% 0px' },
    )
    // the sections arrive after the header, so look for them once the page has drawn
    const t = setTimeout(() => list.forEach((x) => document.getElementById(x) && io.observe(document.getElementById(x)!)), 300)
    return () => {
      clearTimeout(t)
      io.disconnect()
    }
  }, [key, on])
  return on ? id : null
}

/**
 * The header: a glass capsule that floats over the page, tightens as you scroll, marks the section
 * you are reading, shows how far down the page you are, and opens the product menu.
 */
function Nav() {
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const visitor = useVisitor()
  const { pathname } = useLocation()
  const bar = useRef<HTMLSpanElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const items = useRef<Record<string, HTMLAnchorElement | null>>({})
  const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24)
      const max = document.documentElement.scrollHeight - window.innerHeight
      if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [pathname])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenu(false)
      setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // section links only make sense to a visitor: for someone signed in, "/" is the app
  const links = visitor ? LINKS : LINKS.filter((l) => !l.to.startsWith('/#'))
  const section = useSection(['product', 'story', 'compare', 'faq'], visitor && pathname === '/')
  const active = pathname === '/' ? (section ? `/#${section}` : null) : pathname
  const marked = hover ?? active

  // the highlight slides to the link under the pointer, and rests on the page or section being read
  useLayoutEffect(() => {
    const el = marked ? items.current[marked] : null
    const p = pill.current
    if (!p) return
    if (!el) {
      p.style.opacity = '0'
      return
    }
    p.style.opacity = '1'
    p.style.width = `${el.offsetWidth}px`
    p.style.transform = `translateX(${el.offsetLeft}px)`
  }, [marked, scrolled, links.length])

  const openMenu = () => {
    clearTimeout(closing.current)
    setMenu(true)
  }
  const closeSoon = () => {
    clearTimeout(closing.current)
    closing.current = setTimeout(() => setMenu(false), 140)
  }
  const shut = () => {
    setMenu(false)
    setOpen(false)
    setHover(null)
  }

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4" onMouseLeave={closeSoon}>
      <div className={clsx('nav-cap', (scrolled || open || menu) && 'is-solid', scrolled && 'is-tight')}>
        <nav aria-label="Main" className="flex h-full items-center gap-4">
          <Logo />
          <div className="relative mx-auto hidden items-center lg:flex" onMouseLeave={() => setHover(null)}>
            <span ref={pill} className="nav-pill" aria-hidden="true" />
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                ref={(el) => {
                  items.current[l.to] = el
                }}
                onMouseEnter={() => {
                  setHover(l.to)
                  if (l.menu) openMenu()
                  else closeSoon()
                }}
                onFocus={() => (l.menu ? openMenu() : setMenu(false))}
                onClick={shut}
                aria-haspopup={l.menu ? 'true' : undefined}
                aria-expanded={l.menu ? menu : undefined}
                aria-current={active === l.to ? 'true' : undefined}
                className={clsx('nav-link', marked === l.to && 'is-on')}
              >
                {l.label}
                {l.menu && <CaretDown size={11} weight="bold" className={clsx('transition-transform duration-300', menu && 'rotate-180')} />}
              </Link>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
            {visitor ? (
              <>
                <Link to="/auth" className="nav-link max-sm:!hidden">
                  Sign in
                </Link>
                <Link to="/contact?topic=demo" className="nav-cta">
                  Book a demo
                  <span>
                    <ArrowRight size={13} weight="bold" />
                  </span>
                </Link>
              </>
            ) : (
              <Link to="/" className="nav-cta">
                Open the app
                <span>
                  <ArrowRight size={13} weight="bold" />
                </span>
              </Link>
            )}
            <button type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-10 w-10 items-center justify-center rounded-md lg:hidden">
              {open ? <X size={20} /> : <List size={20} />}
            </button>
          </div>
        </nav>
        <span className="nav-progress" aria-hidden="true">
          <span ref={bar} />
        </span>
      </div>

      {/* the product menu */}
      {menu && visitor && (
        <div className="nav-drop glass-strong hidden lg:grid" onMouseEnter={openMenu}>
          <ul className="grid grid-cols-2 gap-1">
            {MENU.map((m, i) => (
              <li key={m.title} className="tab-in" style={{ animationDelay: `${i * 35}ms`, animationFillMode: 'backwards' }}>
                <Link to={m.to} onClick={shut} className="group flex items-center gap-3 rounded-lg p-3 transition-colors hover:bg-[rgba(11,44,35,.05)]">
                  <span className="icon-tile !h-10 !w-10 shrink-0 transition-transform duration-300 group-hover:scale-110">
                    <m.icon size={20} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold tracking-[-0.015em]">{m.title}</span>
                    <span className="block text-[13px] text-[var(--s-ink-2)]">{m.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/contact?topic=demo" onClick={shut} className="group panel flex flex-col overflow-hidden rounded-lg p-4">
            <span className="text-[13px] font-semibold text-[var(--s-brass)]">See it live</span>
            <span className="mt-1 text-[16px] leading-[1.25] font-semibold tracking-[-0.02em]">Your menu and your tables, in a twenty minute demo.</span>
            <span className="mt-2 inline-flex items-center gap-1 text-[14px] font-medium text-[var(--s-brand-2)]">
              Book a demo <CaretRight size={12} weight="bold" className="transition-transform duration-300 group-hover:translate-x-1" />
            </span>
            <img src={asset('dashboard.webp')} alt="" width={1760} height={990} loading="lazy" decoding="async" className="shot mt-4 -mb-10 block h-auto w-[130%] max-w-none rounded-[10px] transition-transform duration-500 group-hover:-translate-y-1.5" />
          </Link>
        </div>
      )}

      {/* phones */}
      {open && (
        <div className="glass-strong mx-auto mt-2 max-w-[1180px] rounded-xl p-2 lg:hidden">
          {links.map((l, i) => (
            <Link
              key={l.to}
              to={l.to}
              onClick={shut}
              className="tab-in flex items-center justify-between rounded-lg px-4 py-3.5 text-[17px] font-medium tracking-[-0.02em] active:bg-[rgba(11,44,35,.05)]"
              style={{ animationDelay: `${i * 40}ms`, animationFillMode: 'backwards' }}
            >
              {l.label} <CaretRight size={15} className="text-[var(--s-ink-3)]" />
            </Link>
          ))}
          {visitor && (
            <Link to="/auth" onClick={shut} className="tab-in flex items-center justify-between rounded-lg px-4 py-3.5 text-[17px] font-medium tracking-[-0.02em] sm:hidden" style={{ animationDelay: `${links.length * 40}ms`, animationFillMode: 'backwards' }}>
              Sign in <CaretRight size={15} className="text-[var(--s-ink-3)]" />
            </Link>
          )}
        </div>
      )}
    </header>
  )
}

function Footer() {
  const visitor = useVisitor()
  const cols = [
    {
      title: 'Product',
      links: [
        { to: '/#product', label: 'Everything included' },
        { to: '/#story', label: 'How a night runs' },
        { to: '/#guests', label: 'Guest ordering' },
        { to: '/#compare', label: 'Compare' },
      ],
    },
    {
      title: 'Company',
      links: [
        { to: '/about', label: 'About us' },
        { to: '/contact', label: 'Contact' },
        { to: '/#faq', label: 'Questions' },
      ],
    },
    {
      title: 'Get started',
      links: [
        { to: '/contact?topic=demo', label: 'Book a demo' },
        { to: '/auth?mode=restaurant', label: 'Create your restaurant' },
        { to: '/auth', label: 'Sign in' },
      ],
    },
  ]
  return (
    <footer className="panel">
      <Wrap className="grid gap-10 py-12 md:grid-cols-[1.5fr_1fr_1fr_1fr] lg:py-16">
        <div>
          <Logo />
          <p className="mt-5 max-w-[300px] text-[15px] leading-relaxed text-[var(--s-ink-2)]">
            The till, the kitchen, the floor, the guests and the team, running on one system your whole restaurant shares.
          </p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="text-[13px] font-semibold text-[var(--s-ink)]">{c.title}</p>
            <ul className="mt-4 space-y-3">
              {c.links
                .filter((l) => visitor || !l.to.startsWith('/#'))
                .map((l) => (
                  <li key={l.to}>
                    <Link to={l.to} className="text-[15px] text-[var(--s-ink-2)] transition-colors hover:text-[var(--s-ink)]">
                      {l.label}
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </Wrap>
      <Wrap>
        <div className="flex flex-col gap-2 border-t border-[var(--s-line)] py-6 text-[13px] text-[var(--s-ink-2)] sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {YEAR} {APP_NAME}. All rights reserved.
          </p>
          <p>Made for restaurants, bars and cafes.</p>
        </div>
      </Wrap>
    </footer>
  )
}

/** A screenshot of the product as a clean card. */
export function Frame({ src, alt, className, eager, width = 1760, height = 990 }: { src: string; alt: string; className?: string; eager?: boolean; width?: number; height?: number }) {
  return (
    <div className={clsx('shot overflow-hidden rounded-[8px] sm:rounded-[10px]', className)}>
      <img src={asset(src)} alt={alt} width={width} height={height} loading={eager ? 'eager' : 'lazy'} decoding="async" fetchPriority={eager ? 'high' : undefined} className="block h-auto w-full" />
    </div>
  )
}

const BAND = ['One system', 'One team', 'One set of numbers', 'Every service']

/** The closing invitation every page ends on. */
export function Closing({ title, sub }: { title: ReactNode; sub: string }) {
  const visitor = useVisitor()
  return (
    <section className="overflow-hidden pt-4 pb-16 lg:pb-24">
      <div aria-hidden="true" className="border-y border-[var(--s-line)] py-5">
        <Wrap className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-[13px] font-semibold tracking-[0.16em] text-[var(--s-brass)] uppercase">
          {BAND.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </Wrap>
      </div>
      <Wrap className="pt-16 text-center lg:pt-20">
        <Reveal>
          <h2 className="serif h-hero mx-auto max-w-[16ch] !text-[clamp(2.1rem,4.6vw,3.5rem)]">{title}</h2>
          <p className="lead mx-auto mt-6 max-w-[540px]">{sub}</p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
            <Link to="/contact?topic=demo" className="btn btn-primary w-full sm:w-auto">
              Book a demo
            </Link>
            {visitor && (
              <Link to="/auth?mode=restaurant" className="btn btn-ghost">
                Create your restaurant <CaretRight size={15} weight="bold" />
              </Link>
            )}
          </div>
        </Reveal>
      </Wrap>
    </section>
  )
}

/** Navigation and footer around a page of the website. */
export function SiteShell({ children }: { children: ReactNode }) {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    document.documentElement.classList.add('site-on')
    return () => document.documentElement.classList.remove('site-on')
  }, [])
  // a new page starts at the top; a link to a section goes to that section
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0)
      return
    }
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 60)
    return () => clearTimeout(t)
  }, [pathname, hash])
  return (
    <div className="site">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-md focus:bg-[var(--s-ink)] focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <Nav />
      <main id="main" className="pt-[72px]">{children}</main>
      <Footer />
    </div>
  )
}
