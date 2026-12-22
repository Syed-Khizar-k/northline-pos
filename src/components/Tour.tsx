import { Bell, HandWaving, RocketLaunch, UserCircle } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { screensFor } from '../nav'
import { useStore } from '../store'
import type { Me, Screen } from '../types'
import { Button } from './ui'

/** What each screen is for, in the words a new team member needs on day one. */
const ABOUT: Record<Screen, string> = {
  dashboard: 'Today at a glance: sales so far, open cheques, who is on shift and anything that needs attention.',
  pos: 'Ring in orders here. Choose dine-in, takeout or delivery, tap menu items to add them, then send the order to the kitchen or take payment.',
  tables: 'Every table and its status. Tap a table to seat guests, open its cheque, take payment or mark it clean after bussing.',
  orders: 'All of today’s cheques. Open one to add items, take payment or look up what was ordered.',
  kitchen: 'Tickets arrive here the moment an order is sent. Tap a ticket to start it, and again when the food is ready to go out.',
  reservations: 'Bookings and the waitlist. Add a reservation, and seat the party when they arrive.',
  menu: 'Dishes, prices and options. Mark an item sold out here and it is blocked on every till at once.',
  qr: 'The QR code for every table, ready to print, and the menu link for takeout orders.',
  inventory: 'Stock on hand against par levels. Update counts as you use or receive items, and add new items to track.',
  guests: 'Guest profiles: visits, spend and notes such as allergies or favourite tables.',
  staff: 'The team, their roles and contact details.',
  attendance: 'Your shifts and hours. You do not clock in yourself: when you arrive, ask a manager to mark you in, and to mark you out when you leave.',
  payroll: 'Pay periods, hours and tips, worked out from approved timesheets.',
  reports: 'Sales by day, category, hour and payment type, plus the end-of-day report.',
  settings: 'Restaurant details, taxes, tipping and payroll rules.',
  messages: 'Write to anyone on the team. Search for a person, add a subject and your message. New messages show a red count here.',
}

interface Step {
  icon: Icon
  title: string
  text: string
  /** screen to open while this step is shown */
  to?: string
  /** `data-tour` value of the element to point at (defaults to the screen's menu entry) */
  anchor?: string
}

const CARD_W = 340

/** A short walk-through for someone who has just joined the team. Mounted once in Layout. */
export function Tour() {
  const me = useStore((s) => s.me)
  const manual = useStore((s) => s.tourOpen)
  if (!me || !(manual || (me.tourSeen === false && !me.mustChangePassword))) return null
  return <TourSteps me={me} />
}

function TourSteps({ me }: { me: Me }) {
  const nav = useNavigate()
  const restaurant = useStore((s) => s.restaurant?.name ?? '')
  const [i, setI] = useState(0)
  const [, repaint] = useState(0)

  const steps = useMemo<Step[]>(() => {
    const mine = screensFor(me.screens)
    return [
      {
        icon: HandWaving,
        title: `Welcome, ${me.name.split(' ')[0]}`,
        text: `You have joined ${restaurant || 'the team'} as ${me.role || 'a team member'}. This one-minute tour shows the ${mine.length} screen${mine.length === 1 ? '' : 's'} your role opens and what each is for.`,
      },
      ...mine.map((s) => ({ icon: s.icon, title: s.label, text: ABOUT[s.screen], to: s.to })),
      { icon: Bell, title: 'Alerts', text: 'The bell lights up when something needs you: an order is ready, a new message has arrived. Tap an alert to jump straight to it.', anchor: 'bell' },
      { icon: UserCircle, title: 'Your account', text: 'Tap your name to change your password. The arrow beside it signs you out — do that when you leave a shared device.', anchor: 'account' },
      { icon: RocketLaunch, title: 'You are ready', text: 'That is everything. You can replay this tour any time from the bottom of the menu.' },
    ]
  }, [me.name, me.role, me.screens, restaurant])

  const last = steps.length - 1
  const step = steps[Math.min(i, last)]
  const selector = (s: Step) => (s.anchor || s.to ? `[data-tour="${s.anchor ?? s.to}"]` : null)

  const go = (n: number) => {
    const next = steps[n]
    if (!next) return
    if (next.to) nav(next.to)
    const sel = selector(next)
    // the menu scrolls: bring the entry into view before it is measured
    if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'nearest' })
    setI(n)
  }
  const finish = () => {
    useStore.getState().finishTour()
    nav(screensFor(me.screens)[0]?.to ?? '/')
  }

  useEffect(() => {
    const again = () => repaint((n) => n + 1)
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight') (i >= last ? finish : () => go(i + 1))()
      else if (e.key === 'ArrowLeft' && i > 0) go(i - 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  // where the thing being described is on screen — nothing on phones, where the menu is tucked away
  const sel = selector(step)
  const box = sel ? document.querySelector(sel)?.getBoundingClientRect() : undefined
  const vw = window.innerWidth
  const vh = window.innerHeight
  const spot = box && box.width > 0 && box.right > 4 && box.left < vw - 4 && box.bottom > 4 && box.top < vh - 4 ? box : null

  let place: React.CSSProperties | undefined
  if (spot && vw >= 640) {
    if (spot.right + 20 + CARD_W <= vw) place = { left: spot.right + 16, top: Math.max(12, Math.min(spot.top - 24, vh - 300)) }
    else place = { right: Math.max(12, vw - spot.right), top: Math.min(spot.bottom + 14, vh - 300) }
  }

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Welcome tour">
      {/* blocks the app underneath; the cut-out is drawn by the highlight's own shadow */}
      <div className={spot ? 'absolute inset-0' : 'absolute inset-0 animate-fade bg-black/55'} />
      {spot && (
        <div
          className="pointer-events-none absolute rounded-lg transition-all duration-200"
          style={{ left: spot.left - 4, top: spot.top - 4, width: spot.width + 8, height: spot.height + 8, boxShadow: '0 0 0 2px #2fae90, 0 0 0 9999px rgba(0,0,0,0.55)' }}
        />
      )}
      <div
        key={i}
        className={place ? 'absolute animate-fade rounded-xl bg-surface p-5 shadow-pop' : 'absolute inset-x-3 bottom-20 mx-auto max-w-[400px] animate-fade rounded-xl bg-surface p-5 shadow-pop sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2'}
        style={place ? { ...place, width: CARD_W } : undefined}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <step.icon size={22} weight="fill" />
          </span>
          <div className="min-w-0">
            <p className="tnum text-xs font-medium text-ink-3">
              {i + 1} of {steps.length}
            </p>
            <h2 className="truncate text-base font-semibold text-ink">{step.title}</h2>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">{step.text}</p>
        <div className="mt-4 flex h-1 gap-1" aria-hidden>
          {steps.map((_, n) => (
            <span key={n} className={n <= i ? 'flex-1 rounded-full bg-brand' : 'flex-1 rounded-full bg-surface-3'} />
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2">
          {i < last && (
            <Button size="sm" variant="ghost" className="mr-auto -ml-2" onClick={finish}>
              Skip tour
            </Button>
          )}
          <span className="flex-1" />
          {i > 0 && (
            <Button size="sm" onClick={() => go(i - 1)}>
              Back
            </Button>
          )}
          <Button size="sm" variant="primary" autoFocus onClick={() => (i >= last ? finish() : go(i + 1))}>
            {i === 0 ? 'Start tour' : i >= last ? 'Get started' : 'Next'}
          </Button>
        </div>
      </div>
    </div>
  )
}
