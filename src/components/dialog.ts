import { useEffect, useRef } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
/** Open dialogs, outermost first — only the top one reacts to Escape and Tab. */
const stack: HTMLElement[] = []

/**
 * Keyboard behaviour every dialog needs: focus moves in when it opens and back to where it
 * was when it closes, Tab stays inside, Escape closes the top-most dialog only.
 */
export function useDialog<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const el = ref.current
    if (!open || !el) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    stack.push(el)
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true })

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== el) return
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null)
      if (!items.length) return e.preventDefault()
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || !el.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !el.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const i = stack.indexOf(el)
      if (i >= 0) stack.splice(i, 1)
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [open])

  return ref
}
