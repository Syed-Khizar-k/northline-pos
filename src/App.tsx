import { Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { PasswordGate } from './components/Password'
import { Layout } from './components/Layout'
import { ConfirmHost, Toasts } from './components/ui'
import { lazyPage } from './lib/platform'
import { screensFor } from './nav'
import Login, { ResetPassword, Waiting } from './pages/Login'
import Pos from './pages/Pos'
import { sessionEnded, useStore } from './store'

const Booking = lazyPage(() => import('./pages/Booking'))
const GuestOrder = lazyPage(() => import('./pages/GuestOrder'))
const Attendance = lazyPage(() => import('./pages/Attendance'))
const Dashboard = lazyPage(() => import('./pages/Dashboard'))
const Guests = lazyPage(() => import('./pages/Guests'))
const Inventory = lazyPage(() => import('./pages/Inventory'))
const Kitchen = lazyPage(() => import('./pages/Kitchen'))
const Menu = lazyPage(() => import('./pages/Menu'))
const Messages = lazyPage(() => import('./pages/Messages'))
const Orders = lazyPage(() => import('./pages/Orders'))
const Payroll = lazyPage(() => import('./pages/Payroll'))
const Platform = lazyPage(() => import('./pages/Platform'))
const Site = lazyPage(() => import('./site'))
const QrCodes = lazyPage(() => import('./pages/QrCodes'))
const Reports = lazyPage(() => import('./pages/Reports'))
const Reservations = lazyPage(() => import('./pages/Reservations'))
const Settings = lazyPage(() => import('./pages/Settings'))
const Staff = lazyPage(() => import('./pages/Staff'))
const Tables = lazyPage(() => import('./pages/Tables'))

const PAGES: Record<string, React.ReactNode> = {
  '/': <Dashboard />,
  '/pos': <Pos />,
  '/tables': <Tables />,
  '/orders': <Orders />,
  '/kitchen': <Kitchen />,
  '/reservations': <Reservations />,
  '/menu': <Menu />,
  '/qr': <QrCodes />,
  '/inventory': <Inventory />,
  '/guests': <Guests />,
  '/staff': <Staff />,
  '/attendance': <Attendance />,
  '/payroll': <Payroll />,
  '/messages': <Messages />,
  '/reports': <Reports />,
  '/settings': <Settings />,
}

/** Shown while a screen's code or the restaurant's data is fetched. */
function PageLoading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-3 p-3 sm:p-5 lg:p-7">
      <div className="h-7 w-40 animate-pulse rounded-md bg-surface-3/70" />
      <div className="h-24 animate-pulse rounded-xl bg-surface-3/50" />
      <div className="h-64 animate-pulse rounded-xl bg-surface-3/40" />
    </div>
  )
}

export default function App() {
  const phase = useStore((s) => s.phase)
  const screens = useStore((s) => s.me?.screens)
  const { pathname } = useLocation()

  // the public booking page: open to anyone with the link, signed in or not
  const book = pathname.startsWith('/book/')
  // a table's QR code (/t/…) and the public menu link (/m/…): the guest's own phone, no account
  const guest = pathname.startsWith('/t/') || pathname.startsWith('/m/')
  if (book || guest)
    return (
      <ErrorBoundary>
        <Suspense fallback={<PageLoading />}>{guest ? <GuestOrder /> : <Booking />}</Suspense>
      </ErrorBoundary>
    )
  // the link in a "forgot my password" email
  if (pathname.startsWith('/reset/')) return <ResetPassword />
  // the public website: about and contact for anyone, the home page for a visitor
  if (pathname === '/about' || pathname === '/contact' || (pathname === '/' && phase === 'signedOut' && !sessionEnded()))
    return (
      <ErrorBoundary>
        <Suspense fallback={<div className="h-full bg-[#fbf9f6]" />}>
          <Site />
        </Suspense>
      </ErrorBoundary>
    )
  if (phase === 'loading') return <PageLoading />
  // signing in and signing up live at /auth
  if (phase === 'signedOut' && pathname !== '/auth') return <Navigate to="/auth" replace />
  if (phase === 'signedOut' || phase === 'waiting' || !screens)
    return (
      <>
        {phase === 'waiting' ? <Waiting /> : <Login />}
        {phase === 'waiting' && <PasswordGate />}
        <Toasts />
      </>
    )
  if (phase === 'platform')
    return (
      <>
        <ErrorBoundary>
          <Suspense fallback={<PageLoading />}>
            <Platform />
          </Suspense>
        </ErrorBoundary>
        <ConfirmHost />
        <Toasts />
      </>
    )

  // the screens this person's role includes — nothing else has a route, so typing a URL does not open it
  const allowed = screensFor(screens)
  if (!allowed.length) return <Waiting />
  return (
    <>
      <Routes>
        <Route element={<Layout />}>
          {allowed.map((i) => (
            <Route
              key={i.to}
              path={i.to}
              element={
                // keyed by route: moving to another screen clears a screen that failed
                <ErrorBoundary key={i.to}>
                  <Suspense fallback={<PageLoading />}>{PAGES[i.to]}</Suspense>
                </ErrorBoundary>
              }
            />
          ))}
          <Route path="*" element={<Navigate to={allowed[0].to} replace />} />
        </Route>
      </Routes>
      <PasswordGate />
      <ConfirmHost />
      <Toasts />
    </>
  )
}
