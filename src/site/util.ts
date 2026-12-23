import { useStore } from '../store'

export const asset = (name: string) => `${import.meta.env.BASE_URL}site/${name}`

/** True for a visitor. Someone signed in sees "Open the app" instead of the sign-up buttons. */
export function useVisitor() {
  const phase = useStore((s) => s.phase)
  return phase === 'signedOut' || phase === 'loading'
}

export const YEAR = new Date().getFullYear()
