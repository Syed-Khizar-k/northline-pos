import { ArrowsClockwise, CheckCircle, Copy, Flask, LockKeyOpen, PlugsConnected } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { can } from '../config'
import { ApiError, request, uuid } from '../lib/api'
import { confirm } from '../lib/confirm'
import { drawerConfig, drawerSupport, openDrawer, pairDrawer, readerId, saveDrawerConfig, setReaderId } from '../lib/drawer'
import type { DrawerConfig } from '../lib/drawer'
import { safeStorage } from '../lib/platform'
import { copyText } from '../lib/share'
import { useCurrentUser, useStore } from '../store'
import type { ServerData } from '../store'
import type { ChannelInfo, Settings } from '../types'
import { Badge, Button, Card, Field, Input, Modal, Select, Switch } from './ui'

function Block({ title, sub, children }: { title: string; sub: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <p className="mt-0.5 text-[13px] text-ink-2">{sub}</p>
      <div className="mt-4">{children}</div>
    </Card>
  )
}

function Line({ label, sub, children }: { label: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-ink">{label}</p>
        {sub && <p className="mt-0.5 text-xs text-ink-3">{sub}</p>}
      </div>
      {children}
    </div>
  )
}

/** Address a delivery app (or the service relaying its orders) sends orders to. */
const hookUrl = (c: ChannelInfo) => new URL(`${(import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')}/hooks/${c.provider}/${c.key}`, location.origin).href

// ---- delivery apps ---------------------------------------------------------------------------

function ChannelRow({ c }: { c: ChannelInfo }) {
  const { saveChannel, testChannel, toast } = useStore.getState()
  const [storeId, setStoreId] = useState(c.storeId)
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (p: Promise<boolean>, done?: string) => {
    setBusy(true)
    const ok = await p
    setBusy(false)
    if (ok && done) toast(done)
    return ok
  }
  const newAddress = async () => {
    if (!(await confirm({ title: `Replace the ${c.label} order address?`, body: 'Orders sent to the current address will be refused until the new address has been entered at the other end.', confirmLabel: 'Replace address', danger: true }))) return
    void run(saveChannel(c.provider, { newAddress: true }), 'New order address made')
  }
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold">
            {c.label}
            {c.enabled ? <Badge tone="good">Taking orders</Badge> : c.key ? <Badge tone="warn">Paused</Badge> : <Badge>Not connected</Badge>}
          </p>
          <p className="mt-0.5 text-xs text-ink-3">{c.enabled ? 'Orders sent to the address below appear in Orders and ring the bell.' : c.key ? 'Orders sent now are refused, so the app can show you as closed.' : 'Turn on to get the address orders are sent to.'}</p>
        </div>
        <Switch checked={c.enabled} onChange={(v) => void run(saveChannel(c.provider, { enabled: v }))} label={`Take ${c.label} orders`} />
      </div>
      {c.key && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Order address" hint="Give this to the delivery app's integration team or to your order-relay service" className="sm:col-span-2">
            <span className="flex gap-2">
              <Input readOnly value={hookUrl(c)} onFocus={(e) => e.target.select()} className="tnum min-w-0 !bg-surface-2 text-xs" />
              <Button onClick={async () => toast((await copyText(hookUrl(c))) ? 'Order address copied' : 'Select the address and copy it by hand', 'info')}>
                <Copy size={16} /> Copy
              </Button>
            </span>
          </Field>
          <Field label={`${c.label} store ID`} hint="For your own reference when you talk to their support">
            <Input value={storeId} maxLength={80} onChange={(e) => setStoreId(e.target.value)} onBlur={() => storeId.trim() !== c.storeId && void run(saveChannel(c.provider, { storeId: storeId.trim() }))} />
          </Field>
          <Field label="Kitchen time quoted" hint="Minutes the app is told an order takes">
            <Select value={c.prepMin} onChange={(e) => void run(saveChannel(c.provider, { prepMin: Number(e.target.value) }))}>
              {[10, 15, 20, 25, 30, 40, 50, 60].map((n) => (
                <option key={n} value={n}>{n} minutes</option>
              ))}
            </Select>
          </Field>
          <Field label="Signing secret" hint={c.hasSecret ? 'Set. Every order must carry a matching signature (X-Signature, HMAC-SHA256 of the body).' : 'Optional second check. At least 16 characters, shared with the sender.'} className="sm:col-span-2">
            <span className="flex gap-2">
              <Input type="password" autoComplete="off" value={secret} maxLength={128} placeholder={c.hasSecret ? '••••••••••••••••' : 'None'} onChange={(e) => setSecret(e.target.value)} />
              <Button disabled={busy || secret.trim().length < 16} onClick={async () => (await run(saveChannel(c.provider, { secret: secret.trim() }), 'Signing secret saved')) && setSecret('')}>
                Save
              </Button>
              {c.hasSecret && (
                <Button disabled={busy} onClick={() => void run(saveChannel(c.provider, { secret: '' }), 'Signing secret removed')}>
                  Remove
                </Button>
              )}
            </span>
          </Field>
          <div className="sm:col-span-2">
            <Line label="Accept orders automatically" sub="On: orders go straight to the kitchen. Off: someone accepts or rejects each one on the Orders screen.">
              <Switch checked={c.autoAccept} onChange={(v) => void run(saveChannel(c.provider, { autoAccept: v }))} label={`Accept ${c.label} orders automatically`} />
            </Line>
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button disabled={busy || !c.enabled} title={c.enabled ? undefined : 'Turn it on first'} onClick={() => void run(testChannel(c.provider), 'Sample order sent — look at Orders and the bell')}>
              <Flask size={16} /> Send test order
            </Button>
            <Button disabled={busy} variant="ghost" onClick={newAddress}>
              <ArrowsClockwise size={16} /> New address
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

export function DeliveryApps() {
  const channels = useStore((s) => s.connections?.channels)
  if (!channels) return null
  return (
    <Block
      title="Delivery apps"
      sub="Orders from Uber Eats, DoorDash and SkipTheDishes arrive on the Orders screen and the kitchen display. The guest pays in the app, so the cheque closes under the app's name when the order is handed over."
    >
      <ul className="divide-y divide-line">
        {channels.map((c) => (
          <ChannelRow key={c.provider} c={c} />
        ))}
      </ul>
      <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-ink-2">
        Each app only sends orders to systems it has approved. Ask the app's merchant support for "POS integration" and give them the order address, or use an order-relay service that already has their approval and point it at the address. Until then, "Send test order" shows exactly what your team will see.
      </p>
    </Block>
  )
}

// ---- card terminal ---------------------------------------------------------------------------

type Reader = NonNullable<ServerData['readers']>[number]
type Mode = Settings['terminal']['mode']

/** Processors the server talks to directly. Any other machine is attached through the bridge. */
const PROCESSORS: Record<'stripe' | 'square' | 'clover', { name: string; keyLabel: string; placeholder: string; hint: string; readers: string; find: string }> = {
  stripe: {
    name: 'Stripe',
    keyLabel: 'Stripe secret key',
    placeholder: 'sk_test_… or rk_live_…',
    hint: 'Stripe dashboard → Developers → API keys. A restricted key with write access to Terminal, PaymentIntents and Refunds is safest. Start with a test key.',
    readers: 'Readers are registered in the Stripe dashboard under Terminal.',
    find: 'Find readers',
  },
  square: {
    name: 'Square',
    keyLabel: 'Square access token',
    placeholder: 'EAAA…',
    hint: 'Square developer dashboard → your application → Credentials. It needs the payments, refunds and devices permissions.',
    readers: 'A Square Terminal is paired here with "Pair a Square Terminal" — a code from the Square dashboard does not work for this.',
    find: 'Find readers',
  },
  clover: {
    name: 'Clover',
    keyLabel: '',
    placeholder: '',
    hint: '',
    readers: 'The machine must have the "Cloud Pay Display" app open and be connected to the internet.',
    find: 'Find machines',
  },
}
/** Kept while the owner is away signing in at Clover, so that only a connection started here is finished here. */
const CLOVER_FLAG = 'nl-clover-connect'
const ABOUT: Record<Mode, string> = {
  standalone: 'Works with every card machine from every bank or processor, with nothing to set up. The cashier keys the amount on the machine, then confirms on the till that it was approved.',
  stripe: 'The till sends the exact amount to a Stripe Terminal reader, and the payment is recorded only when Stripe approves it. Refunds go back to the card.',
  square: 'The till sends the exact amount to a Square Terminal, and the payment is recorded only when Square approves it. Refunds go back to the card.',
  clover: 'The till sends the exact amount to a Clover Flex, Mini or Compact over the internet — no cable. The payment is recorded only when Clover approves it. Refunds go back through the machine.',
  bridge: 'For any other machine (Moneris, Global Payments, PAX, Ingenico, Verifone…). A small adapter program on a computer in the restaurant takes each payment from the till, drives the machine, and reports the result.',
  simulated: 'For training and demos only: the "terminal" approves every payment after three seconds. No card is charged.',
}

/** What Square says about a pairing code. */
type Pairing = { id: string; code: string; pairBy: string; location: string }
type PairState = { status: 'waiting' | 'paired' | 'expired'; reader?: string; label?: string }

/**
 * Pairs a Square Terminal: a code is made through Square (one from the Square dashboard does not
 * work), the owner types it on the terminal within five minutes, and this window notices by itself.
 */
function SquarePair({ onClose, onPaired }: { onClose: () => void; onPaired: (id: string, label: string) => void }) {
  const [name, setName] = useState('Front till')
  const [made, setMade] = useState<Pairing | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)
  const [left, setLeft] = useState(300)

  const make = async () => {
    setBusy(true)
    setError(null)
    setExpired(false)
    try {
      const d = await request<{ pairing: Pairing }>('POST', 'terminal/square/pair', { name: name.trim() || 'Till' })
      setLeft(300)
      setMade(d.pairing)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  // while a code is showing: count down, and ask every three seconds whether the terminal has been paired
  useEffect(() => {
    if (!made || expired) return
    let stop = false
    const end = Date.parse(made.pairBy) || Date.now() + 300000
    const tick = setInterval(() => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) setExpired(true)
    }, 1000)
    const ask = setInterval(async () => {
      try {
        const d = await request<{ pairing: PairState }>('GET', `terminal/square/pair/${encodeURIComponent(made.id)}`)
        if (stop) return
        if (d.pairing.status === 'paired' && d.pairing.reader) onPaired(d.pairing.reader, d.pairing.label || name.trim() || 'Square Terminal')
        else if (d.pairing.status === 'expired') setExpired(true)
      } catch {
        // a dropped connection: the next ask tries again
      }
    }, 3000)
    return () => {
      stop = true
      clearInterval(tick)
      clearInterval(ask)
    }
    // `name` and `onPaired` are read when the answer arrives; the timers follow the code only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made, expired])

  return (
    <Modal open onClose={onClose} title="Pair a Square Terminal" sub="Do this once for each terminal. It stays paired until someone signs it out." width={520} footer={<Button onClick={onClose}>Close</Button>}>
      <ol className="list-decimal space-y-1.5 pl-5 text-[13px] text-ink-2">
        <li>Switch the terminal on and connect it to Wi-Fi. If it is signed in, sign it out first (Settings → Sign out).</li>
        <li>On its sign-in screen, choose the <b>device code</b> option.</li>
        <li>Type the code shown below.</li>
      </ol>
      {!made || expired ? (
        <div className="mt-4">
          {expired && <p className="mb-3 rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] font-medium text-warn">That code ran out before it was used. Make a new one.</p>}
          <Field label="Name for this terminal" hint="Shown in the list of readers, so each till can pick its own.">
            <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Front till" />
          </Field>
          <Button variant="primary" className="mt-3" disabled={busy} onClick={() => void make()}>
            <PlugsConnected size={16} /> {busy ? 'Asking Square…' : expired ? 'Get a new code' : 'Get pairing code'}
          </Button>
        </div>
      ) : (
        <div className="mt-4 rounded-xl bg-surface-2 p-4 text-center">
          <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">Type this on the terminal</p>
          <p className="tnum mt-1 text-4xl font-bold tracking-[0.3em] text-ink" aria-label={`Pairing code ${made.code.split('').join(' ')}`}>
            {made.code}
          </p>
          <p className="mt-2 text-[13px] text-ink-2" role="status">
            Waiting for the terminal… the code works for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} more.
            {made.location && <span className="block text-xs text-ink-3">Square location: {made.location}</span>}
          </p>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-[13px] font-medium text-bad">{error}</p>}
    </Modal>
  )
}

export function CardTerminal() {
  const mode = useStore((s) => s.settings.terminal?.mode ?? 'standalone')
  const held = useStore((s) => s.connections?.terminal)
  const user = useCurrentUser()
  const isOwner = useStore((s) => !!s.me?.isOwner)
  const { updateSettings, connectTerminal, toast } = useStore.getState()
  const [key, setKey] = useState('')
  const [sandbox, setSandbox] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [readers, setReaders] = useState<Reader[] | null>(null)
  const [reader, setReader] = useState(readerId)
  const [pairing, setPairing] = useState(false)
  const editable = can(user?.role, 'manageSettings')
  const direct = mode === 'stripe' || mode === 'square' || mode === 'clover'
  const processor = direct ? PROCESSORS[mode] : null
  const mine = direct ? held?.[mode] : undefined
  const clover = useStore((s) => s.connections?.clover)
  const blockRef = useRef<HTMLDivElement>(null)

  // Back from signing in at Clover: the address carries a one-time code, which the server swaps for the connection.
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const code = q.get('code')
    const merchantId = q.get('merchant_id')
    if (!code || !merchantId) return
    const started = safeStorage.get(CLOVER_FLAG)
    safeStorage.remove(CLOVER_FLAG)
    history.replaceState(null, '', location.pathname)
    void (async () => {
      // only a connection started from this browser is finished; if Clover hands the marker back, it must match
      if (!started || (q.get('state') && q.get('state') !== started)) {
        await Promise.resolve()
        return setError('That Clover sign-in was not started from this screen — press "Connect Clover" to try again')
      }
      const err = await connectTerminal('clover', { code, merchantId })
      setError(err)
      if (!err) {
        updateSettings({ terminal: { mode: 'clover' } })
        toast('Clover connected — now choose the machine for this till', 'success')
        setTimeout(() => blockRef.current?.scrollIntoView({ block: 'center' }), 300)
      }
    })()
    // runs once, when the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const signInAtClover = () => {
    if (!clover?.ready) return
    const marker = uuid()
    safeStorage.set(CLOVER_FLAG, marker)
    const back = `${location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/settings`
    location.href = `${clover.authorizeUrl}?${new URLSearchParams({ client_id: clover.appId, redirect_uri: back, response_type: 'code', state: marker })}`
  }

  const connect = async (provider: 'stripe' | 'square' | 'clover' | 'bridge', body: { key?: string; sandbox?: boolean } | null, done: string) => {
    setBusy(true)
    const err = await connectTerminal(provider, body)
    setBusy(false)
    setError(err)
    if (!err) {
      setKey('')
      toast(done, body ? 'success' : 'info')
    }
  }
  const findReaders = async () => {
    setBusy(true)
    setError(null)
    try {
      setReaders((await request<ServerData>('GET', 'terminal/readers')).readers ?? [])
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }
  const pick = (id: string) => {
    setReaderId(id)
    setReader(id)
  }
  const newBridgeKey = async () => {
    if (held?.bridge.key && !(await confirm({ title: 'Make a new bridge key?', body: 'The adapter running in the restaurant stops working until it is restarted with the new key.', confirmLabel: 'Make new key', danger: true }))) return
    void connect('bridge', {}, 'Bridge key made')
  }
  const server = new URL((import.meta.env.VITE_API_URL || '/api').replace(/\/api\/?$/, '') || '/', location.origin).origin

  return (
    <Block title="Card terminal" sub="How card payments get from the till to the payment machine. Every option can be changed at any time; payments already taken are not affected.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Card payments are taken with" hint={ABOUT[mode]} className="sm:col-span-2">
          <Select
            value={mode}
            disabled={!editable}
            onChange={(e) => {
              setError(null)
              setReaders(null)
              updateSettings({ terminal: { mode: e.target.value as Mode } })
            }}
          >
            <option value="standalone">Any card machine — amount keyed by hand</option>
            <option value="stripe">Stripe Terminal — connected to the till</option>
            <option value="square">Square Terminal — connected to the till</option>
            <option value="clover">Clover — connected to the till, no cable</option>
            <option value="bridge">Another machine — connected through a bridge</option>
            <option value="simulated">Demo terminal (no real payments)</option>
          </Select>
        </Field>

        {processor && direct && (
          <>
            <div className="sm:col-span-2" ref={blockRef}>
              {mode === 'clover' && !mine?.hasKey ? (
                !clover?.ready ? (
                  <p className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] font-medium text-warn">Clover is not switched on for this system yet. Whoever runs the system adds the Clover app details (CLOVER_APP_ID, CLOVER_APP_SECRET, CLOVER_RAID) on the server; then restaurants can connect here.</p>
                ) : isOwner ? (
                  <>
                    <Line label="Clover account" sub="You sign in at Clover and allow this POS to send payments to your machines. Nothing is typed here, and Clover can be disconnected at any time.">
                      <Button variant="primary" disabled={busy} onClick={signInAtClover}>
                        <PlugsConnected size={16} /> {busy ? 'Connecting…' : 'Connect Clover'}
                      </Button>
                    </Line>
                    <ol className="mt-3 list-decimal space-y-1 pl-5 text-[13px] text-ink-2">
                      <li>Press Connect Clover and sign in with the restaurant's Clover account.</li>
                      <li>On the Clover machine, install and open the <b>Cloud Pay Display</b> app (Clover dashboard → More Tools → search "Cloud Pay Display").</li>
                      <li>Back here, press Find machines and choose the machine for this till.</li>
                    </ol>
                  </>
                ) : (
                  <p className="text-[13px] text-ink-2">The owner connects the restaurant's Clover account here.</p>
                )
              ) : mine?.hasKey ? (
                <Line label={`${processor.name} account${mode === 'clover' && clover?.merchant ? ` · ${clover.merchant}` : ''}`} sub={mine.live ? 'Live — real cards are charged.' : 'Test mode — only test cards and simulated readers work.'}>
                  <span className="flex items-center gap-2">
                    <Badge tone={mine.live ? 'good' : 'warn'}>
                      <CheckCircle size={13} weight="fill" /> {mine.live ? 'Connected · live' : 'Connected · test'}
                    </Badge>
                    {isOwner && (
                      <Button size="sm" disabled={busy} onClick={() => void connect(mode, null, `${processor.name} disconnected`)}>
                        Disconnect
                      </Button>
                    )}
                  </span>
                </Line>
              ) : isOwner ? (
                <>
                  <Field label={processor.keyLabel} hint={`${processor.hint} The key is kept on the server and never shown again.`}>
                    <span className="flex gap-2">
                      <Input type="password" autoComplete="off" spellCheck={false} placeholder={processor.placeholder} value={key} onChange={(e) => setKey(e.target.value.trim())} />
                      <Button variant="primary" disabled={busy || key.length < 20} onClick={() => mode !== 'clover' && void connect(mode, { key, sandbox: mode === 'square' && sandbox }, `${processor.name} connected`)}>
                        <PlugsConnected size={16} /> Connect
                      </Button>
                    </span>
                  </Field>
                  {mode === 'square' && (
                    <div className="mt-3">
                      <Line label="This is a sandbox (test) token" sub="Turn on while trying it out with Square's sandbox. Off for the real account.">
                        <Switch checked={sandbox} onChange={setSandbox} label="This is a sandbox token" />
                      </Line>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[13px] text-ink-2">The owner connects the restaurant's {processor.name} account here.</p>
              )}
            </div>
            <Field label={mode === 'clover' ? 'Clover machine for this device' : 'Card reader for this device'} hint={`Each till sends payments to its own ${mode === 'clover' ? 'machine' : 'reader'}. ${processor.readers}`} className="sm:col-span-2">
              <span className="flex gap-2">
                <Select value={reader} onChange={(e) => pick(e.target.value)}>
                  <option value="">{readers ? (mode === 'clover' ? 'Choose a machine' : 'Choose a reader') : mode === 'clover' ? 'No machine chosen' : 'No reader chosen'}</option>
                  {!readers?.some((r) => r.id === reader) && reader && <option value={reader}>Saved reader ({reader})</option>}
                  {readers?.map((r) => (
                    <option key={r.id} value={r.id}>
                      {mode === 'clover' ? r.label : `${r.label} · ${r.type.replaceAll('_', ' ')} · ${r.status || 'unknown'}`}
                    </option>
                  ))}
                </Select>
                <Button disabled={busy} onClick={() => void findReaders()}>
                  {processor.find}
                </Button>
              </span>
            </Field>
            {mode === 'square' && mine?.hasKey && editable && (
              <div className="sm:col-span-2">
                {mine.live ? (
                  <Line label="Add a Square Terminal" sub="Makes a code to type on the terminal's sign-in screen. Do this once for each terminal.">
                    <Button disabled={busy} onClick={() => setPairing(true)}>
                      <PlugsConnected size={16} /> Pair a Square Terminal
                    </Button>
                  </Line>
                ) : (
                  <p className="text-[13px] text-ink-2">Square's test system has no real terminals. Press Find readers to choose one of its test terminals; each acts out one ending (approved, Interac, cancelled, timed out).</p>
                )}
              </div>
            )}
            {readers?.length === 0 && <p className="text-[13px] text-warn sm:col-span-2">{mode === 'clover' ? 'This Clover account has no machines yet.' : `No readers are registered on this ${processor.name} account yet.`}</p>}
          </>
        )}

        {mode === 'bridge' && (
          <>
            <div className="sm:col-span-2">
              {held?.bridge.key ? (
                <>
                  <Line label="Bridge" sub={held.bridge.online ? 'The adapter is running and asking for payments.' : 'No adapter has asked for payments in the last few seconds. Card payments fail until one is running.'}>
                    <Badge tone={held.bridge.online ? 'good' : 'warn'}>{held.bridge.online ? 'Adapter running' : 'Adapter not running'}</Badge>
                  </Line>
                  <Field label="Start the adapter with" hint="Run this on a computer in the restaurant that can reach the card machine. The file is pos_backend/tools/terminal_bridge.py; as delivered it asks the person at the keyboard, and your machine's own commands go in its Machine class." className="mt-3">
                    <span className="flex gap-2">
                      <Input readOnly onFocus={(e) => e.target.select()} value={`python terminal_bridge.py --server ${server} --key ${held.bridge.key}`} className="tnum min-w-0 !bg-surface-2 text-xs" />
                      <Button onClick={async () => toast((await copyText(`python terminal_bridge.py --server ${server} --key ${held.bridge.key}`)) ? 'Command copied' : 'Select the command and copy it by hand', 'info')}>
                        <Copy size={16} /> Copy
                      </Button>
                    </span>
                  </Field>
                  {isOwner && (
                    <span className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" disabled={busy} onClick={() => void newBridgeKey()}>
                        <ArrowsClockwise size={15} /> New key
                      </Button>
                      <Button size="sm" disabled={busy} onClick={() => void connect('bridge', null, 'Bridge switched off')}>
                        Switch bridge off
                      </Button>
                    </span>
                  )}
                </>
              ) : isOwner ? (
                <Line label="Bridge key" sub="The adapter uses this key to collect payments from the till. Treat it like a password.">
                  <Button variant="primary" disabled={busy} onClick={() => void newBridgeKey()}>
                    <PlugsConnected size={16} /> Make bridge key
                  </Button>
                </Line>
              ) : (
                <p className="text-[13px] text-ink-2">The owner sets up the bridge here.</p>
              )}
            </div>
            <Field label="Terminal name for this device" hint="Only needed with more than one card machine: start each adapter with --terminal and the same name, and this till's payments go to that machine." className="sm:col-span-2">
              <Input value={reader} maxLength={80} placeholder="e.g. Front till" onChange={(e) => pick(e.target.value)} />
            </Field>
          </>
        )}
        {error && <p role="alert" className="text-[13px] font-medium text-bad sm:col-span-2">{error}</p>}
        {pairing && (
          <SquarePair
            onClose={() => setPairing(false)}
            onPaired={(id, label) => {
              pick(id)
              setReaders((list) => [{ id, label, status: 'paired', type: 'square_terminal' }, ...(list ?? []).filter((r) => r.id !== id)])
              setPairing(false)
              toast(`${label} is paired and chosen for this till`, 'success')
            }}
          />
        )}
      </div>
    </Block>
  )
}

// ---- cash drawer -----------------------------------------------------------------------------

export function CashDrawer() {
  const [c, setC] = useState(drawerConfig)
  const toast = useStore((s) => s.toast)
  const support = drawerSupport()
  const save = (p: Partial<DrawerConfig>) => {
    const next = { ...c, ...p }
    setC(next)
    saveDrawerConfig(next)
  }
  const act = (p: Promise<void>, done: string) =>
    p.then(
      () => toast(done),
      (e: Error) => e.name !== 'NotFoundError' && toast(e.message, 'error'), // closing the browser's chooser is not an error
    )
  const hints: Record<DrawerConfig['kind'], string> = {
    none: 'The till never tries to open a drawer.',
    serial: 'For a receipt printer that appears as a COM/serial port. Works in Chrome and Edge.',
    usb: 'For a USB receipt printer driven directly. Works in Chrome and Edge; on Windows the printer must use the WinUSB driver, otherwise choose the serial option.',
    epson: 'For an Epson network receipt printer with ePOS-Print switched on in its settings page.',
  }
  return (
    <Block title="Cash drawer on this device" sub="A drawer plugs into the receipt printer, and the printer opens it. These choices are saved on this device only, because every till has its own drawer.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="The drawer's printer is connected by" hint={hints[c.kind]} className="sm:col-span-2">
          <Select value={c.kind} onChange={(e) => save({ kind: e.target.value as DrawerConfig['kind'] })}>
            <option value="none">No cash drawer on this device</option>
            <option value="serial" disabled={!support.serial}>USB or serial port (COM){support.serial ? '' : ' — not available in this browser'}</option>
            <option value="usb" disabled={!support.usb}>USB, direct{support.usb ? '' : ' — not available in this browser'}</option>
            <option value="epson">Network (Epson ePOS-Print)</option>
          </Select>
        </Field>
        {c.kind === 'serial' && (
          <Field label="Speed (baud)" hint="Printed on the printer's self-test page. 9600 is the most common.">
            <Select value={c.baud} onChange={(e) => save({ baud: Number(e.target.value) })}>
              {[9600, 19200, 38400, 57600, 115200].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </Select>
          </Field>
        )}
        {c.kind === 'epson' && (
          <Field label="Printer address" hint="Its IP address on your network, for example 192.168.1.50">
            <Input value={c.host} placeholder="192.168.1.50" autoCapitalize="off" spellCheck={false} onChange={(e) => save({ host: e.target.value })} />
          </Field>
        )}
        {c.kind !== 'none' && (
          <>
            <div className="flex flex-wrap items-end gap-2">
              {(c.kind === 'serial' || c.kind === 'usb') && <Button onClick={() => void act(pairDrawer(c.kind), 'Printer chosen for this device')}>Choose printer…</Button>}
              <Button variant="primary" onClick={() => void act(openDrawer(c), 'Drawer opened')}>
                <LockKeyOpen size={16} /> Test — open drawer
              </Button>
            </div>
            <div className="sm:col-span-2">
              <Line label="Open the drawer when cash is taken" sub="Off: the drawer only opens with the drawer button in the top bar, which needs the “Open the cash drawer without a sale” permission and is recorded each time.">
                <Switch checked={c.auto} onChange={(v) => save({ auto: v })} label="Open the drawer when cash is taken" />
              </Line>
            </div>
          </>
        )}
      </div>
    </Block>
  )
}
