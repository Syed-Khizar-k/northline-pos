import { safeStorage } from './platform'

/**
 * Talks to the Django backend. In development Vite forwards /api to it (vite.config.ts); in
 * production the two are served from one domain, or VITE_API_URL names the API's address.
 */
const BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')
const TOKEN_KEY = 'nl-token'

let token = safeStorage.get(TOKEN_KEY)
export const hasToken = () => !!token
export function setToken(t: string | null) {
  token = t
  if (t) safeStorage.set(TOKEN_KEY, t)
  else safeStorage.remove(TOKEN_KEY)
}

/** Where a dish photo is served from. The address never changes for a given picture, so it caches well. */
export const photoUrl = (key: string) => `${BASE}/public/photo/${encodeURIComponent(key)}`

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, message: string, code = '') {
    super(message)
    this.status = status
    this.code = code
  }
}

/** One request. Resolves with the JSON body (null for "no change"); rejects with an ApiError. */
export async function request<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}/${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server — check the connection', 'network')
  }
  if (res.status === 204) return null as T
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    /* an empty or non-JSON reply — handled below */
  }
  if (!res.ok) {
    const e = (data ?? {}) as { error?: string; code?: string }
    throw new ApiError(res.status, e.error || (res.status >= 500 ? 'The server had a problem — try again' : 'Request failed'), e.code)
  }
  return data as T
}

/** Random id for records created on this device. Works on plain-http LAN addresses, where crypto.randomUUID is unavailable. */
export function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
