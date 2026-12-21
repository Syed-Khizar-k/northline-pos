import { ArrowsClockwise, Check, Copy, EnvelopeSimple, Key, PencilSimple, Phone, Plus, ShieldCheck, Trash, X } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useState } from 'react'
import { Avatar, Badge, Button, Card, CardTitle, Field, IconButton, Input, Modal, Page, PageHeader, Segmented, Select, Switch } from '../components/ui'
import { ACTIONS, can } from '../config'
import { confirm } from '../lib/confirm'
import { fmtDate, money, money0 } from '../lib/format'
import { useT } from '../lib/i18n'
import { SALARY_SUFFIX } from '../lib/payroll'
import { ROLE_SCREENS } from '../nav'
import { useStore } from '../store'
import type { Action, Employee, RoleDef, Screen } from '../types'

const PER_YEAR = { year: 1, month: 12, week: 52 } as const

type RoleDraft = Pick<RoleDef, 'name' | 'screens' | 'permissions'> & { id?: number }

export default function Staff() {
  const t = useT()
  const me = useStore((s) => s.me)!
  const employees = useStore((s) => s.employees)
  const roles = useStore((s) => s.roles)
  const salaryBasis = useStore((s) => s.settings.salaryBasis ?? 'year')
  const restaurant = useStore((s) => s.restaurant)
  const { updateStaff, removeStaff, saveRole, deleteRole, regenerateJoinCode, resetPassword, toast } = useStore.getState()
  const manage = can(me.role, 'manageStaff')
  const mayReset = can(me.role, 'resetPasswords')
  /** temporary password just created for someone — shown once */
  const [temp, setTemp] = useState<{ name: string; password: string } | null>(null)
  /** the reset-password dialog: let the app make a password, or type one */
  const [pw, setPw] = useState<{ who: Employee; mode: 'auto' | 'typed'; value: string; again: string; mustChange: boolean } | null>(null)
  const pwOk = !!pw && (pw.mode === 'auto' || (pw.value.length >= 8 && pw.value === pw.again))
  const [view, setView] = useState<'team' | 'roles'>('team')
  const [filter, setFilter] = useState('All')
  const [edit, setEdit] = useState<Employee | null>(null)
  const [role, setRole] = useState<RoleDraft | null>(null)
  const [busy, setBusy] = useState(false)
  /** role picked for each person waiting to be approved */
  const [picked, setPicked] = useState<Record<string, number>>({})

  const pending = employees.filter((e) => e.status === 'pending')
  const team = employees.filter((e) => e.status !== 'pending')
  const list = team.filter((e) => filter === 'All' || e.role === filter)
  const defaultRole = roles.find((r) => r.name === 'Server') ?? roles.find((r) => !r.isOwner)
  const ownerRoleId = roles.find((r) => r.isOwner)?.id
  // the business must always keep one person who can sign in to everything
  const lastOwner = !!edit && employees.filter((e) => e.roleId === ownerRoleId && e.status === 'active').every((e) => e.id === edit.id) && employees.some((e) => e.id === edit.id && e.roleId === ownerRoleId) && (edit.roleId !== ownerRoleId || edit.status !== 'active')
  const rateOk = !!edit && Number.isFinite(edit.rate) && edit.rate >= 0

  const run = async (work: () => Promise<boolean>, done: string) => {
    setBusy(true)
    const ok = await work()
    setBusy(false)
    if (ok) toast(done)
    return ok
  }
  const copyCode = async () => {
    if (!restaurant?.joinCode) return
    try {
      await navigator.clipboard.writeText(restaurant.joinCode)
      toast('Restaurant ID copied')
    } catch {
      toast('Copy failed — select the ID and copy it by hand', 'error')
    }
  }
  const newCode = async () => {
    const ok = await confirm({
      title: 'Create a new restaurant ID?',
      body: 'The current ID stops working at once. People already on your team are not affected — only new staff need the new ID.',
      confirmLabel: 'Create new ID',
      danger: true,
    })
    if (ok) void run(regenerateJoinCode, 'New restaurant ID created')
  }
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(done)
    } catch {
      toast('Copy failed — select it and copy it by hand', 'error')
    }
  }
  const reset = async () => {
    if (!pw || !pwOk || busy) return
    setBusy(true)
    const password = await resetPassword(pw.who.id, pw.mode === 'typed' ? { password: pw.value, mustChange: pw.mustChange } : { mustChange: pw.mustChange })
    setBusy(false)
    if (!password) return
    if (pw.mode === 'auto') setTemp({ name: pw.who.name, password })
    else toast(`${pw.who.name}'s password changed`)
    setPw(null)
  }
  const remove = async (e: Employee, pendingRequest = false) => {
    const ok = await confirm({
      title: pendingRequest ? `Decline ${e.name}?` : `Remove ${e.name}?`,
      body: pendingRequest ? 'Their request to join is deleted.' : 'They are signed out everywhere and can no longer sign in. Their past shifts and cheques are kept.',
      confirmLabel: pendingRequest ? 'Decline' : 'Remove',
      danger: true,
    })
    if (ok && (await run(() => removeStaff(e.id), pendingRequest ? 'Request declined' : `${e.name} removed`))) setEdit(null)
  }

  return (
    <Page>
      <PageHeader title={t('Staff')} sub={`${team.filter((e) => e.status === 'active').length} active team members · ${team.filter((e) => e.status === 'on_leave').length} on leave${pending.length ? ` · ${pending.length} waiting for a role` : ''}`}>
        <Segmented value={view} onChange={setView} options={[{ value: 'team', label: 'Team' }, { value: 'roles', label: 'Roles & access' }]} />
      </PageHeader>

      {view === 'team' ? (
        <>
          {manage && restaurant?.joinCode && (
            <Card className="mb-3 sm:mb-4">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <div className="min-w-0 flex-1 basis-64">
                  <h3 className="text-[15px] font-semibold">Restaurant ID</h3>
                  <p className="mt-0.5 text-[13px] text-ink-2">Send this ID to new staff. They choose “Join as staff” on the sign-in page, then appear below for you to give them a role.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="tnum rounded-lg bg-surface-2 px-3 py-2 text-base font-semibold tracking-wider select-all">{restaurant.joinCode}</code>
                  <Button onClick={copyCode}>
                    <Copy size={16} /> Copy
                  </Button>
                  {me.isOwner && (
                    <IconButton label="Create a new restaurant ID" onClick={newCode}>
                      <ArrowsClockwise size={18} />
                    </IconButton>
                  )}
                </div>
              </div>
            </Card>
          )}

          {manage && pending.length > 0 && (
            <Card className="mb-3 sm:mb-4">
              <CardTitle title="Waiting for a role" sub="These people joined with your restaurant ID. They cannot open anything until you approve them." />
              <ul className="divide-y divide-line">
                {pending.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                    <Avatar name={e.name} hue={e.hue} size={36} />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate font-medium">{e.name}</p>
                      <p className="truncate text-[13px] text-ink-2">{e.email}</p>
                    </div>
                    <Select aria-label={`Role for ${e.name}`} className="w-40" value={picked[e.id] ?? defaultRole?.id ?? ''} onChange={(ev) => setPicked({ ...picked, [e.id]: Number(ev.target.value) })}>
                      {roles.filter((r) => !r.isOwner || me.isOwner).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </Select>
                    <div className="flex gap-2">
                      <Button variant="primary" disabled={busy} onClick={() => void run(() => updateStaff(e.id, { roleId: picked[e.id] ?? defaultRole?.id ?? null }), `${e.name} approved`)}>
                        <Check size={16} weight="bold" /> Approve
                      </Button>
                      <Button variant="ghost" disabled={busy} aria-label={`Decline ${e.name}`} onClick={() => void remove(e, true)}>
                        <X size={16} weight="bold" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="mb-3 overflow-x-auto sm:mb-4">
            <Segmented value={filter} onChange={setFilter} size="sm" options={['All', ...roles.map((r) => r.name)].map((r) => ({ value: r, label: r }))} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
            {list.map((e) => (
              <article key={e.id} className="rounded-xl bg-surface p-4 shadow-card">
                <div className="flex items-start gap-3">
                  <Avatar name={e.name} hue={e.hue} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{e.name}</p>
                    <p className="text-[13px] text-ink-2">{e.role || 'No role'}</p>
                  </div>
                  <div className="-mt-1 -mr-2 flex">
                    {mayReset && e.id !== me.id && (me.isOwner || e.roleId !== ownerRoleId) && (
                      <IconButton label={`Reset ${e.name}'s password`} disabled={busy} onClick={() => setPw({ who: e, mode: 'auto', value: '', again: '', mustChange: true })}>
                        <Key size={17} />
                      </IconButton>
                    )}
                    {manage && (
                      <IconButton label="Edit team member" onClick={() => setEdit(e)}>
                        <PencilSimple size={17} />
                      </IconButton>
                    )}
                  </div>
                </div>
                <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-[13px] text-ink-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="tnum font-medium text-ink">{e.rate > 0 ? (e.payType === 'hourly' ? `${money(e.rate)}/h` : `${money0(e.rate)}${SALARY_SUFFIX[e.salaryPer ?? 'year']}`) : 'Pay not set'}</span>
                    <Badge tone={e.status === 'active' ? 'good' : 'warn'}>{e.status === 'active' ? 'Active' : 'On leave'}</Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone size={14} /> {e.phone || '—'}
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <EnvelopeSimple size={14} /> {e.email || '—'}
                  </div>
                </dl>
                {e.hireDate && <p className="mt-3 text-xs text-ink-3">Joined {fmtDate(e.hireDate, { year: 'numeric', month: 'short', day: 'numeric' })}</p>}
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="mb-3 text-[13px] text-ink-2 sm:mb-4">
            A role decides which screens a person sees after signing in and which sensitive actions they may take. {me.isOwner ? 'Changes apply to everyone holding the role within a couple of seconds.' : 'Only the owner can change roles.'}
          </p>
          <div className="grid gap-3 sm:gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {roles.map((r) => {
              const holders = team.filter((e) => e.roleId === r.id).length
              return (
                <article key={r.id} className="rounded-xl bg-surface p-4 shadow-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-2 text-[15px] font-semibold">
                        {r.name} {r.isOwner && <ShieldCheck size={16} weight="fill" className="text-brand" />}
                      </h3>
                      <p className="text-[13px] text-ink-2">
                        {holders} {holders === 1 ? 'person' : 'people'}
                      </p>
                    </div>
                    {me.isOwner && !r.isOwner && (
                      <IconButton label={`Edit ${r.name}`} onClick={() => setRole({ id: r.id, name: r.name, screens: r.screens, permissions: r.permissions })} className="-mt-1 -mr-2">
                        <PencilSimple size={17} />
                      </IconButton>
                    )}
                  </div>
                  <p className="mt-3 text-xs font-medium text-ink-2">Screens</p>
                  <p className="mt-1 flex flex-wrap gap-1">
                    {r.isOwner ? <Badge tone="good">Everything</Badge> : ROLE_SCREENS.filter((s) => r.screens.includes(s.screen)).map((s) => <Badge key={s.screen}>{s.label}</Badge>)}
                    {!r.isOwner && r.screens.length === 0 && <span className="text-[13px] text-ink-3">None</span>}
                  </p>
                  {!r.isOwner && r.permissions.length > 0 && (
                    <>
                      <p className="mt-3 text-xs font-medium text-ink-2">May also</p>
                      <p className="mt-1 text-[13px] text-ink">{ACTIONS.filter((a) => r.permissions.includes(a.id)).map((a) => a.label.toLowerCase()).join(' · ')}</p>
                    </>
                  )}
                </article>
              )
            })}
          </div>
          {me.isOwner && (
            <Button className="mt-4" variant="primary" onClick={() => setRole({ name: '', screens: ['attendance'], permissions: [] })}>
              <Plus size={16} weight="bold" /> Add role
            </Button>
          )}
        </>
      )}

      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title="Edit team member"
          sub={edit.email}
          footer={
            <>
              {edit.id !== me.id && (
                <Button variant="danger" className="mr-auto" disabled={busy} onClick={() => void remove(edit)}>
                  <Trash size={16} /> Remove
                </Button>
              )}
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={busy || !edit.name.trim() || !rateOk || lastOwner || edit.roleId == null}
                onClick={async () => {
                  const { name, roleId, payType, rate, phone, hireDate } = edit
                  const ok = await run(() => updateStaff(edit.id, { name: name.trim(), roleId, payType, salaryPer: edit.salaryPer ?? 'year', rate, phone: phone.trim(), hireDate, status: edit.status, taxClaimFed: edit.taxClaimFed ?? null, taxClaimProv: edit.taxClaimProv ?? null, extraTax: edit.extraTax ?? 0, cppExempt: !!edit.cppExempt, eiExempt: !!edit.eiExempt }), `${name.trim()} saved`)
                  if (ok) setEdit(null)
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Full name" className="col-span-2">
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="Role" hint="Decides which screens they see">
              <Select value={edit.roleId ?? ''} onChange={(e) => setEdit({ ...edit, roleId: Number(e.target.value) })}>
                {roles.filter((r) => !r.isOwner || me.isOwner).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status" hint={lastOwner ? 'The only active owner cannot be changed' : 'On leave: cannot sign in'}>
              <Select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as Employee['status'] })}>
                <option value="active">Active</option>
                <option value="on_leave">On leave</option>
              </Select>
            </Field>
            <Field label="Pay type">
              <Select
                value={edit.payType}
                onChange={(e) => {
                  // switching starts from a sensible figure, entered the way this restaurant usually enters salaries
                  if (e.target.value === 'hourly') setEdit({ ...edit, payType: 'hourly', rate: 18 })
                  else setEdit({ ...edit, payType: 'salary', salaryPer: salaryBasis, rate: Math.round(55000 / PER_YEAR[salaryBasis]) })
                }}
              >
                <option value="hourly">Hourly</option>
                <option value="salary">Salaried</option>
              </Select>
            </Field>
            {edit.payType === 'salary' && (
              <Field label="Salary is set" hint="Changing this converts the amount">
                <Select
                  value={edit.salaryPer ?? 'year'}
                  onChange={(e) => {
                    const per = e.target.value as NonNullable<Employee['salaryPer']>
                    const annual = edit.rate * PER_YEAR[edit.salaryPer ?? 'year']
                    setEdit({ ...edit, salaryPer: per, rate: Math.round((annual / PER_YEAR[per]) * 100) / 100 })
                  }}
                >
                  <option value="year">Per year</option>
                  <option value="month">Per month</option>
                  <option value="week">Per week</option>
                </Select>
              </Field>
            )}
            <Field label={edit.payType === 'hourly' ? 'Hourly wage (CAD)' : `Salary per ${edit.salaryPer ?? 'year'} (CAD)`}>
              <Input type="number" min={0} step={edit.payType === 'hourly' ? 0.25 : edit.salaryPer === 'week' ? 10 : edit.salaryPer === 'month' ? 50 : 500} value={Number.isFinite(edit.rate) && edit.rate !== 0 ? edit.rate : ''} onChange={(e) => setEdit({ ...edit, rate: e.target.value === '' ? 0 : Number(e.target.value) })} />
            </Field>
            <Field label="Phone">
              <Input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            </Field>
            <Field label="Hire date">
              <Input type="date" value={edit.hireDate} onChange={(e) => setEdit({ ...edit, hireDate: e.target.value })} />
            </Field>
            <details className="col-span-2 rounded-xl border border-line px-3.5 py-2.5" open={edit.taxClaimFed != null || edit.taxClaimProv != null || !!edit.extraTax || !!edit.cppExempt || !!edit.eiExempt}>
              <summary className="cursor-pointer text-sm font-semibold">Tax set-up (from their TD1 forms)</summary>
              <p className="mt-1 text-xs text-ink-2">Leave the claim amounts empty to use the basic personal amount, which is right for most staff.</p>
              <div className="mt-3 grid grid-cols-2 gap-4">
                <Field label="Federal claim amount (CAD)" hint="TD1, line 13">
                  <Input type="number" min={0} step={1} placeholder="Basic amount" value={edit.taxClaimFed ?? ''} onChange={(e) => setEdit({ ...edit, taxClaimFed: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} />
                </Field>
                <Field label="Provincial claim amount (CAD)" hint="Provincial TD1, total claim">
                  <Input type="number" min={0} step={1} placeholder="Basic amount" value={edit.taxClaimProv ?? ''} onChange={(e) => setEdit({ ...edit, taxClaimProv: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} />
                </Field>
                <Field label="Extra tax each pay (CAD)" hint="Only if they asked for it on the TD1" className="col-span-2 sm:col-span-1">
                  <Input type="number" min={0} step={5} placeholder="0" value={edit.extraTax || ''} onChange={(e) => setEdit({ ...edit, extraTax: Math.max(0, Number(e.target.value) || 0) })} />
                </Field>
                <div className="col-span-2 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={!!edit.cppExempt} onChange={(e) => setEdit({ ...edit, cppExempt: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" /> No CPP (under 18, over 70, or elected to stop)
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={!!edit.eiExempt} onChange={(e) => setEdit({ ...edit, eiExempt: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" /> No EI (not insurable)
                  </label>
                </div>
              </div>
            </details>
          </div>
        </Modal>
      )}

      {pw && (
        <Modal
          open
          onClose={() => setPw(null)}
          title={`Reset ${pw.who.name}'s password`}
          sub="They are signed out on every device and sign in again with the new password."
          width={460}
          footer={
            <>
              <Button onClick={() => setPw(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy || !pwOk} onClick={() => void reset()}>
                <Key size={16} /> Reset password
              </Button>
            </>
          }
        >
          <Segmented value={pw.mode} onChange={(mode) => setPw({ ...pw, mode })} options={[{ value: 'auto', label: 'Create one for me' }, { value: 'typed', label: 'Type a password' }]} />
          {pw.mode === 'auto' ? (
            <p className="mt-4 text-sm text-ink-2">A random temporary password is created and shown to you once, to give to {pw.who.name.split(' ')[0]} in person.</p>
          ) : (
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                void reset()
              }}
            >
              <Field label="New password" hint="At least 8 characters, not only numbers">
                <Input type="password" autoComplete="new-password" autoFocus value={pw.value} onChange={(e) => setPw({ ...pw, value: e.target.value })} />
              </Field>
              <Field label="New password again" hint={pw.again && pw.value !== pw.again ? 'The two passwords do not match' : undefined}>
                <Input type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} />
              </Field>
              <button type="submit" className="hidden" />
            </form>
          )}
          <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-4">
            <div>
              <p className="text-sm font-medium">Ask for a new password at next sign-in</p>
              <p className="text-[13px] text-ink-2">{pw.who.name.split(' ')[0]} must replace this one with a password only they know.</p>
            </div>
            <Switch checked={pw.mustChange} onChange={(mustChange) => setPw({ ...pw, mustChange })} label="Ask for a new password at next sign-in" />
          </div>
        </Modal>
      )}

      {temp && (
        <Modal
          open
          onClose={() => setTemp(null)}
          title="Temporary password"
          sub={`For ${temp.name}. It is shown only this once.`}
          width={440}
          footer={
            <>
              <Button onClick={() => void copy(temp.password, 'Password copied')}>
                <Copy size={16} /> Copy
              </Button>
              <Button variant="primary" onClick={() => setTemp(null)}>
                Done
              </Button>
            </>
          }
        >
          <code className="block rounded-lg bg-surface-2 px-3 py-3 text-center text-xl font-semibold tracking-widest select-all">{temp.password}</code>
          <p className="mt-3 text-[13px] text-ink-2">Give this to {temp.name.split(' ')[0]} in person. They sign in with it and are asked to choose a new password straight away.</p>
        </Modal>
      )}

      {role && (
        <Modal
          open
          onClose={() => setRole(null)}
          title={role.id ? `Edit role — ${role.name}` : 'Add role'}
          width={560}
          footer={
            <>
              {role.id && (
                <Button
                  variant="danger"
                  className="mr-auto"
                  disabled={busy}
                  onClick={async () => {
                    if (await run(() => deleteRole(role.id!), 'Role deleted')) setRole(null)
                  }}
                >
                  <Trash size={16} /> Delete
                </Button>
              )}
              <Button onClick={() => setRole(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={busy || !role.name.trim()}
                onClick={async () => {
                  if (await run(() => saveRole({ ...role, name: role.name.trim() }), `${role.name.trim()} saved`)) setRole(null)
                }}
              >
                Save role
              </Button>
            </>
          }
        >
          <Field label="Role name">
            <Input value={role.name} maxLength={40} onChange={(e) => setRole({ ...role, name: e.target.value })} autoFocus={!role.id} placeholder="e.g. Shift lead" />
          </Field>
          <p className="mt-5 mb-2 text-sm font-semibold">Screens this role opens</p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {ROLE_SCREENS.map((s) => (
              <Toggle key={s.screen} on={role.screens.includes(s.screen)} label={s.label} onChange={(on) => setRole({ ...role, screens: on ? [...role.screens, s.screen] : role.screens.filter((x: Screen) => x !== s.screen) })} />
            ))}
          </div>
          <p className="mt-5 mb-2 text-sm font-semibold">Sensitive actions</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {ACTIONS.map((a) => (
              <Toggle key={a.id} on={role.permissions.includes(a.id)} label={a.label} onChange={(on) => setRole({ ...role, permissions: on ? [...role.permissions, a.id] : role.permissions.filter((x: Action) => x !== a.id) })} />
            ))}
          </div>
        </Modal>
      )}
    </Page>
  )
}

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={clsx('flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors', on ? 'bg-brand text-on-brand' : 'bg-surface-2 text-ink hover:bg-surface-3')}
    >
      <span className={clsx('flex h-4 w-4 shrink-0 items-center justify-center rounded border', on ? 'border-transparent bg-white/25' : 'border-ink-3/60')}>{on && <Check size={12} weight="bold" />}</span>
      {label}
    </button>
  )
}
