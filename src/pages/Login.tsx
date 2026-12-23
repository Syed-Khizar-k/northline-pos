import { Buildings, HourglassMedium, IdentificationBadge, SignIn, SignOut } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { ApiError, request } from '../lib/api'
import type { ReactNode } from 'react'
import { Button, Field, Input } from '../components/ui'
import { APP_NAME } from '../config'
import { fmtDateLong, fmtTime } from '../lib/format'
import { useNow } from '../lib/hooks'
import { useStore } from '../store'

type Mode = 'signin' | 'restaurant' | 'staff'

const MODES: { id: Mode; label: string; icon: typeof SignIn; title: string; sub: string }[] = [
  { id: 'signin', label: 'Sign in', icon: SignIn, title: 'Welcome back', sub: 'Sign in to open the screens for your role.' },
  { id: 'restaurant', label: 'New restaurant', icon: Buildings, title: 'Register your restaurant', sub: 'You become the owner and get a restaurant ID to share with your team.' },
  { id: 'staff', label: 'Join as staff', icon: IdentificationBadge, title: 'Join your restaurant', sub: 'Enter the restaurant ID your owner or manager gave you.' },
]

// a full page load, so the website opens even for someone who has just signed out in this tab
const HOME = import.meta.env.BASE_URL
const AUTH = `${import.meta.env.BASE_URL}auth`

/** Left-hand panel shared by the sign-in and waiting screens. */
function Shell({ children }: { children: ReactNode }) {
  const now = useNow(10000)
  return (
    <div className="grid h-full lg:grid-cols-[1.1fr_1fr]">
      <div className="hidden flex-col justify-between bg-side p-10 text-white lg:flex xl:p-12">
        <a href={HOME} className="flex items-center gap-2.5 self-start" title="Back to the website">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2fae90] font-bold text-[#06231c]">N</span>
          <span className="text-base font-semibold">{APP_NAME}</span>
        </a>
        <div>
          <p className="tnum text-6xl font-semibold tracking-tight xl:text-7xl">{fmtTime(now)}</p>
          <p className="mt-3 text-lg text-white/60">{fmtDateLong(now)}</p>
        </div>
        <p className="text-sm text-white/50">One sign-in per person. Each role opens only the screens it needs.</p>
      </div>
      <div className="flex flex-col items-center overflow-y-auto bg-bg px-5 py-8">
        <div className="my-auto w-full max-w-[380px]">
          <a href={HOME} className="mb-6 flex items-center justify-center gap-2.5 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2fae90] text-sm font-bold text-[#06231c]">N</span>
            <span className="text-[15px] font-semibold">{APP_NAME}</span>
          </a>
          {children}
        </div>
      </div>
    </div>
  )
}

export default function Login() {
  // the website links straight to a tab: /auth?mode=restaurant
  const [mode, setMode] = useState<Mode>(() => {
    const asked = new URLSearchParams(window.location.search).get('mode')
    return MODES.some((x) => x.id === asked) ? (asked as Mode) : 'signin'
  })
  const [f, setF] = useState({ restaurantName: '', restaurantId: '', name: '', email: '', password: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)
  const { login, registerRestaurant, joinRestaurant } = useStore.getState()
  const m = MODES.find((x) => x.id === mode)!
  const field = (k: keyof typeof f) => ({
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setError(null)
      setF({ ...f, [k]: e.target.value })
    },
  })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const err =
      mode === 'signin'
        ? await login(f.email, f.password)
        : mode === 'restaurant'
          ? await registerRestaurant({ restaurantName: f.restaurantName, name: f.name, email: f.email, password: f.password })
          : await joinRestaurant({ restaurantId: f.restaurantId, name: f.name, email: f.email, password: f.password })
    // on success the app replaces this screen
    if (err) {
      setError(err)
      setBusy(false)
    }
  }

  if (forgot) return <Forgot email={f.email} onBack={() => setForgot(false)} />

  return (
    <Shell>
      <div className="mb-6 grid grid-cols-3 rounded-lg bg-surface-3/70 p-0.5" role="tablist">
        {MODES.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={mode === x.id}
            onClick={() => {
              setMode(x.id)
              setError(null)
            }}
            className={clsx('flex h-10 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium', mode === x.id ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--border)]' : 'text-ink-2')}
          >
            <x.icon size={15} className="hidden sm:block" /> {x.label}
          </button>
        ))}
      </div>
      <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{m.title}</h1>
      <p className="mt-1 text-sm text-ink-2">{m.sub}</p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        {mode === 'restaurant' && (
          <Field label="Restaurant name">
            <Input {...field('restaurantName')} required maxLength={120} autoFocus autoComplete="organization" />
          </Field>
        )}
        {mode === 'staff' && (
          <Field label="Restaurant ID" hint="Looks like R-7KQ2-M9XA-4TZP">
            <Input {...field('restaurantId')} required maxLength={30} autoFocus autoCapitalize="characters" autoCorrect="off" spellCheck={false} className="tnum uppercase" placeholder="R-XXXX-XXXX-XXXX" />
          </Field>
        )}
        {mode !== 'signin' && (
          <Field label="Your full name">
            <Input {...field('name')} required maxLength={80} autoComplete="name" />
          </Field>
        )}
        <Field label="Email">
          <Input {...field('email')} type="email" required autoFocus={mode === 'signin'} autoComplete="email" />
        </Field>
        <Field label="Password" hint={mode === 'signin' ? undefined : 'At least 8 characters, not only numbers'}>
          <Input {...field('password')} type="password" required minLength={mode === 'signin' ? undefined : 8} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />
        </Field>
        <p role="alert" className={clsx('min-h-5 text-sm font-medium text-bad', !error && 'invisible')}>
          {error}
        </p>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
          {busy ? 'One moment…' : mode === 'signin' ? 'Sign in' : mode === 'restaurant' ? 'Create restaurant' : 'Request to join'}
        </Button>
      </form>
      {mode === 'signin' && (
        <button type="button" onClick={() => setForgot(true)} className="mt-4 block w-full text-center text-[13px] font-semibold text-brand hover:underline">
          Forgot your password?
        </button>
      )}
      {mode === 'staff' && <p className="mt-4 text-xs text-ink-3">After you join, the owner assigns your role. Your screens open as soon as they do.</p>}
    </Shell>
  )
}

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Could not reach the server. Check the connection and try again.')

/** Ask for a link by email to choose a new password. */
function Forgot({ email: initial, onBack }: { email: string; onBack: () => void }) {
  const [email, setEmail] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await request('POST', 'auth/forgot', { email: email.trim() })
      setSent(true)
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }
  return (
    <Shell>
      <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Forgot your password?</h1>
      {sent ? (
        <>
          <p className="mt-2 text-sm text-ink-2">
            If <b className="text-ink">{email.trim()}</b> has an account, an email with a link to choose a new password is on its way. The link works for one hour. Check the spam folder if it does not arrive.
          </p>
          <p className="mt-3 text-sm text-ink-2">No email? Your restaurant's owner or a manager can also reset your password from the Staff page.</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-2">Enter the email you sign in with. We send a link to choose a new password.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Email">
              <Input type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <p role="alert" className={clsx('min-h-5 text-sm font-medium text-bad', !error && 'invisible')}>
              {error}
            </p>
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
              {busy ? 'One moment…' : 'Email me a link'}
            </Button>
          </form>
        </>
      )}
      <button type="button" onClick={onBack} className="mt-4 block w-full text-center text-[13px] font-semibold text-brand hover:underline">
        Back to sign in
      </button>
    </Shell>
  )
}

/** The page the emailed link opens (/reset/<token>): choose a new password. */
export function ResetPassword() {
  const token = window.location.pathname.split('/')[2] ?? ''
  const [email, setEmail] = useState<string | null>(null)
  const [dead, setDead] = useState<string | null>(null)
  const [pw, setPw] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  useEffect(() => {
    request<{ email: string }>('GET', `auth/reset/${encodeURIComponent(token)}`).then(
      (d) => setEmail(d.email),
      (e) => setDead(errorText(e)),
    )
  }, [token])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pw !== again) return setError('The two passwords do not match')
    setBusy(true)
    setError(null)
    try {
      await request('POST', `auth/reset/${encodeURIComponent(token)}`, { password: pw })
      setDone(true)
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }
  const home = (
    <a href={AUTH} className="mt-5 block w-full text-center text-[13px] font-semibold text-brand hover:underline">
      Go to sign in
    </a>
  )
  return (
    <Shell>
      <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Choose a new password</h1>
      {done ? (
        <>
          <p className="mt-2 text-sm text-ink-2">Your password is changed and every device was signed out. Sign in with the new password.</p>
          {home}
        </>
      ) : dead ? (
        <>
          <p className="mt-2 text-sm font-medium text-bad">{dead}</p>
          {home}
        </>
      ) : email === null ? (
        <p className="mt-2 text-sm text-ink-2">Checking the link…</p>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-4">
          <p className="text-sm text-ink-2">
            For <b className="text-ink">{email}</b>
          </p>
          <Field label="New password" hint="At least 8 characters, not only numbers">
            <Input type="password" required minLength={8} autoFocus autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </Field>
          <Field label="New password again">
            <Input type="password" required minLength={8} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          </Field>
          <p role="alert" className={clsx('min-h-5 text-sm font-medium text-bad', !error && 'invisible')}>
            {error}
          </p>
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
            {busy ? 'One moment…' : 'Save new password'}
          </Button>
        </form>
      )}
    </Shell>
  )
}

/** Signed in, but nothing to open yet: waiting for a role, or the account is on leave. */
export function Waiting() {
  const me = useStore((s) => s.me)
  const restaurant = useStore((s) => s.restaurant)
  const logout = useStore((s) => s.logout)
  const leave = me?.status === 'on_leave'
  return (
    <Shell>
      <div className="text-center">
        <HourglassMedium size={40} className="mx-auto text-brand" />
        <h1 className="mt-3 text-xl font-semibold tracking-tight">{leave ? 'Your account is on leave' : 'Waiting for your role'}</h1>
        <p className="mt-2 text-sm text-ink-2">
          {leave ? (
            <>Ask the owner of {restaurant?.name ?? 'your restaurant'} to set your account back to active.</>
          ) : (
            <>
              You have joined <b className="text-ink">{restaurant?.name ?? 'the restaurant'}</b> as {me?.name}. The owner needs to give you a role before any screens open — this page updates by itself when they do.
            </>
          )}
        </p>
        <Button className="mt-6" onClick={logout}>
          <SignOut size={16} /> Sign out
        </Button>
      </div>
    </Shell>
  )
}
