import { lazy, useSyncExternalStore } from 'react'
import type { ComponentType } from 'react'

/** localStorage that never throws (private browsing, blocked storage, quota). */
export const safeStorage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string): boolean {
    try {
      localStorage.setItem(key, value)
      return true
    } catch {
      return false
    }
  },
  remove(key: string) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* nothing to remove */
    }
  },
}

const RELOADED = 'nl-chunk-reload'

/**
 * `React.lazy` that survives a deploy: if a screen's file is gone because a newer build was
 * published while this tab was open, reload once to pick up the new build instead of crashing.
 */
export function lazyPage<T extends ComponentType<object>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const mod = await load()
      sessionStorage.removeItem(RELOADED)
      return mod
    } catch (err) {
      if (navigator.onLine && !sessionStorage.getItem(RELOADED)) {
        sessionStorage.setItem(RELOADED, '1')
        location.reload()
        return new Promise<{ default: T }>(() => {})
      }
      throw err
    }
  })
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}
/** Live network status. */
export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)

export type Link = 'wifi' | 'cellular' | 'ethernet' | null
type Conn = { type?: string; addEventListener?: (e: 'change', cb: () => void) => void; removeEventListener?: (e: 'change', cb: () => void) => void }
const conn = (): Conn | undefined => (navigator as Navigator & { connection?: Conn }).connection
const subscribeLink = (cb: () => void) => {
  conn()?.addEventListener?.('change', cb)
  return () => conn()?.removeEventListener?.('change', cb)
}
const linkNow = (): Link => {
  const t = conn()?.type
  return t === 'wifi' || t === 'cellular' || t === 'ethernet' ? t : null
}
/** How this device is connected, where the browser says (Chrome on Android and ChromeOS); null elsewhere. */
export const useLink = () => useSyncExternalStore(subscribeLink, linkNow, () => null)

/**
 * What to show as "the network". Browsers never reveal the Wi-Fi name (SSID), so the name is the
 * one saved in Settings; it is not shown when the device is known to be on mobile data or a cable.
 */
export function networkLabel(online: boolean, link: Link, saved: string | undefined): string {
  if (!online) return 'Offline'
  if (link === 'cellular') return 'Mobile data'
  if (link === 'ethernet') return 'Ethernet'
  return saved?.trim() || (link === 'wifi' ? 'Wi-Fi' : 'Online')
}
/** The label for this device, live. */
export function useNetworkLabel(saved: string | undefined) {
  return networkLabel(useOnline(), useLink(), saved)
}

/** Register the offline shell in production builds only (it would fight the dev server's hot reload). */
export function registerOfflineShell() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* offline support is an enhancement — the app works without it */
    })
  })
}
