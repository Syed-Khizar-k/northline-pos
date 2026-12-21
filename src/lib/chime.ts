import { safeStorage } from './platform'

const KEY = 'nl-pos-sound'
let ctx: AudioContext | null = null

/** Sound is a per-device choice: a kitchen screen may want it, a host stand may not. */
export const soundOn = () => safeStorage.get(KEY) !== 'off'
export const setSoundOn = (on: boolean) => safeStorage.set(KEY, on ? 'on' : 'off')

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext()
    // browsers keep audio suspended until the first tap or key press on the page
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

/** Call from a tap or key press so the browser allows sound later, when nobody is touching the screen. */
export const unlockSound = () => void audio()

/** Two soft rising notes (E5 → A5), about half a second. Synthesised, so there is no file to load offline. */
export function chime(force = false) {
  if (!force && !soundOn()) return
  const ac = audio()
  if (!ac) return
  const t0 = ac.currentTime + 0.02
  ;[
    [659.25, 0],
    [880, 0.14],
  ].forEach(([freq, at]) => {
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t0 + at)
    gain.gain.exponentialRampToValueAtTime(0.22, t0 + at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.42)
    osc.connect(gain).connect(ac.destination)
    osc.start(t0 + at)
    osc.stop(t0 + at + 0.45)
  })
}
