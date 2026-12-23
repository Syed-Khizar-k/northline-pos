import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import About from './About'
import Contact from './Contact'
import Home from './Home'
import { SiteShell } from './parts'
import './site.css'

const TITLES: Record<string, string> = {
  '/': 'Northline POS | One system for the till, kitchen, floor and team',
  '/about': 'About us | Northline POS',
  '/contact': 'Contact and demo | Northline POS',
}

/** The public website: home, about and contact. Loaded only for visitors, never with the app. */
export default function Site() {
  const { pathname } = useLocation()
  useEffect(() => {
    const before = document.title
    document.title = TITLES[pathname] ?? TITLES['/']
    return () => {
      document.title = before
    }
  }, [pathname])
  return <SiteShell>{pathname === '/about' ? <About /> : pathname === '/contact' ? <Contact /> : <Home />}</SiteShell>
}
