import { useState } from 'react'
import { useStore } from '../store'
import { Button, Field, Input, Modal } from './ui'

/**
 * Change my own password. `forced`: a manager reset it, so the temporary password must be
 * replaced before the app can be used — the dialog cannot be dismissed, only signed out of.
 */
export function PasswordModal({ onClose, forced = false }: { onClose: () => void; forced?: boolean }) {
  const { changePassword, logout, toast } = useStore.getState()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const mismatch = again.length > 0 && next !== again
  const ready = current.length > 0 && next.length >= 8 && next === again

  const save = async () => {
    if (!ready || busy) return
    setBusy(true)
    const failed = await changePassword(current, next)
    setBusy(false)
    if (failed) return setError(failed)
    toast('Password changed')
    onClose()
  }

  return (
    <Modal
      open
      onClose={forced ? () => {} : onClose}
      title={forced ? 'Choose a new password' : 'Change password'}
      sub={forced ? 'Your password was reset by a manager. Replace the temporary one to continue.' : 'Other devices signed in to your account are signed out.'}
      width={440}
      footer={
        <>
          {forced ? (
            <Button className="mr-auto" onClick={logout}>
              Sign out
            </Button>
          ) : (
            <Button onClick={onClose}>Cancel</Button>
          )}
          <Button variant="primary" disabled={!ready || busy} onClick={() => void save()}>
            Save password
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Field label={forced ? 'Temporary password' : 'Current password'}>
          <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} autoFocus />
        </Field>
        <Field label="New password" hint="At least 8 characters, not only numbers">
          <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="New password again" hint={mismatch ? 'The two passwords do not match' : undefined}>
          <Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-[13px] font-medium text-bad">
            {error}
          </p>
        )}
        {/* lets Enter submit the form */}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  )
}

/** Blocks the app until a reset password has been replaced. Mounted once in App. */
export function PasswordGate() {
  const must = useStore((s) => s.me?.mustChangePassword)
  return must ? <PasswordModal forced onClose={() => {}} /> : null
}
