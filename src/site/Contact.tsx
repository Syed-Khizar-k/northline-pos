import { ArrowRight, CalendarCheck, ChatsCircle, CheckCircle, PaperPlaneTilt, Storefront } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError, request } from '../lib/api'
import { Reveal, Wrap } from './parts'
import { useVisitor } from './util'

const TOPICS = [
  { value: 'demo', label: 'I would like a demo' },
  { value: 'sales', label: 'Pricing and plans' },
  { value: 'support', label: 'Help with my restaurant' },
  { value: 'other', label: 'Something else' },
]
const SIZES = [
  { value: '', label: 'Choose one' },
  { value: '1', label: '1 location' },
  { value: '2-5', label: '2 to 5 locations' },
  { value: '6-20', label: '6 to 20 locations' },
  { value: '21+', label: 'More than 20' },
]

const NEXT = [
  { icon: PaperPlaneTilt, title: 'You send the form', text: 'It goes straight to our team, not to a ticket queue.' },
  { icon: ChatsCircle, title: 'We reply by email', text: 'A real person reads it and answers the question you asked.' },
  { icon: CalendarCheck, title: 'We walk you through it', text: 'If you asked for a demo, we set a time and show the system with your restaurant in mind.' },
]

const EMPTY = { name: '', email: '', business: '', phone: '', locations: '', message: '', website: '' }

function Label({ htmlFor, children, optional }: { htmlFor: string; children: string; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 flex items-baseline justify-between text-[14px] font-medium">
      {children}
      {optional && <span className="text-[12px] font-normal text-[var(--s-ink-3)]">Optional</span>}
    </label>
  )
}

export default function Contact() {
  const [params] = useSearchParams()
  const asked = params.get('topic')
  const [topic, setTopic] = useState(TOPICS.some((t) => t.value === asked) ? asked! : 'demo')
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const visitor = useVisitor()

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setError(null)
    setF({ ...f, [k]: e.target.value })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await request('POST', 'public/contact', { ...f, topic })
      setSent(true)
      setF(EMPTY)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Your message could not be sent. Please try again.')
    }
    setBusy(false)
  }

  return (
    <section className="pt-8 pb-14 sm:pt-12 lg:pb-20">
      <Wrap className="grid gap-14 lg:grid-cols-[0.95fr_1.05fr] lg:gap-20">
        <div>
          <Reveal>
            <p className="eyebrow !text-[15px]">Contact</p>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="serif h-hero mt-3 max-w-[13ch] !text-[clamp(2.2rem,4.4vw,3.5rem)]">
              Tell us about your restaurant.
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="lead mt-5 max-w-[480px]">Ask for a demo, a quote or a hand with your setup. Share a few details and we will take it from there.</p>
          </Reveal>
          <ol className="mt-8 divide-y divide-[var(--s-line)] border-y border-[var(--s-line)]">
            {NEXT.map((n, i) => (
              <Reveal key={n.title} delay={200 + i * 70}>
                <li className="list-hover flex items-start gap-4 py-4">
                  <span className="icon-tile shrink-0">
                    <n.icon size={22} />
                  </span>
                  <div>
                    <p className="text-[16px] font-semibold tracking-[-0.015em]">{n.title}</p>
                    <p className="mt-0.5 text-[15px] leading-[1.5] text-[var(--s-ink-2)]">{n.text}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
          {visitor && (
            <Reveal delay={420}>
              <div className="panel mt-8 flex items-start gap-4 rounded-lg p-5">
                <Storefront size={24} className="mt-0.5 shrink-0 text-[var(--s-brand)]" />
                <p className="text-[15px] leading-[1.5] text-[var(--s-ink-2)]">
                  Prefer to look around first?{' '}
                  <Link to="/auth?mode=restaurant" className="font-semibold text-[var(--s-brand-2)] underline underline-offset-4">
                    Create your restaurant
                  </Link>{' '}
                  and explore the whole system on your own.
                </p>
              </div>
            </Reveal>
          )}
        </div>

        <Reveal delay={120}>
          <div className="panel rounded-2xl p-3 sm:p-4">
            <div className="card rounded-xl p-6 sm:p-9">
            {sent ? (
              <div role="status" className="tab-in flex min-h-[520px] flex-col items-center justify-center text-center">
                <CheckCircle size={64} weight="duotone" className="text-[var(--s-brand)]" />
                <h2 className="serif mt-5 text-[32px] leading-[1.1]">Thank you. Your message is with us.</h2>
                <p className="mt-3 max-w-[400px] text-[var(--s-ink-2)]">We will reply to the email address you gave us. There is nothing else you need to do.</p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link to="/" className="btn btn-primary">
                    Back to the home page
                  </Link>
                  <button type="button" className="btn btn-outline" onClick={() => setSent(false)}>
                    Send another message
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} aria-label="Contact form" className="relative">
                <h2 className="text-[20px] font-semibold tracking-[-0.025em]">Send us a message</h2>
                <p className="mt-1 text-[15px] text-[var(--s-ink-2)]">Everything not marked optional is required.</p>

                <fieldset className="mt-8">
                  <legend className="mb-3 text-[14px] font-medium">What can we help with?</legend>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {TOPICS.map((t) => (
                      <label
                        key={t.value}
                        className={`flex cursor-pointer items-center gap-3 rounded-md border px-4 py-3 text-[15px] transition-colors ${topic === t.value ? 'border-[var(--s-brand-2)] bg-[var(--s-brand-soft)] font-medium' : 'border-[rgba(11,44,35,.16)] bg-white hover:border-[rgba(11,44,35,.34)]'}`}
                      >
                        <input type="radio" name="topic" value={t.value} checked={topic === t.value} onChange={() => setTopic(t.value)} className="h-4 w-4 accent-[var(--s-brand)]" />
                        {t.label}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="c-name">Your name</Label>
                    <input id="c-name" className="field" value={f.name} onChange={set('name')} required maxLength={80} autoComplete="name" />
                  </div>
                  <div>
                    <Label htmlFor="c-email">Work email</Label>
                    <input id="c-email" type="email" className="field" value={f.email} onChange={set('email')} required maxLength={254} autoComplete="email" />
                  </div>
                  <div>
                    <Label htmlFor="c-business" optional>
                      Restaurant name
                    </Label>
                    <input id="c-business" className="field" value={f.business} onChange={set('business')} maxLength={120} autoComplete="organization" />
                  </div>
                  <div>
                    <Label htmlFor="c-phone" optional>
                      Phone
                    </Label>
                    <input id="c-phone" type="tel" className="field" value={f.phone} onChange={set('phone')} maxLength={30} autoComplete="tel" />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="c-locations" optional>
                      How many locations?
                    </Label>
                    <select id="c-locations" className="field" value={f.locations} onChange={set('locations')}>
                      {SIZES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="c-message">How can we help?</Label>
                    <textarea id="c-message" className="field" value={f.message} onChange={set('message')} required minLength={10} maxLength={2000} placeholder="A little about your restaurant and what you are looking for" />
                  </div>
                </div>

                {/* left empty by people; a script that fills every field gives itself away */}
                <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                  <label>
                    Website
                    <input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} />
                  </label>
                </div>

                {error && (
                  <p role="alert" className="mt-5 rounded-md border border-[#e9b9b3] bg-[#fdf1ef] px-4 py-3 text-[15px] text-[#9a2c20]">
                    {error}
                  </p>
                )}

                <button type="submit" disabled={busy} className="btn btn-primary mt-7 w-full">
                  {busy ? 'Sending' : 'Send message'} {!busy && <ArrowRight size={16} weight="bold" />}
                </button>
                <p className="mt-4 text-center text-[13px] text-[var(--s-ink-3)]">We use these details only to answer you.</p>
              </form>
            )}
            </div>
          </div>
        </Reveal>
      </Wrap>
    </section>
  )
}
