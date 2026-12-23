import { create } from 'zustand'
import { MANAGER_DISCOUNT_PCT, can, setRolePermissions } from './config'
import { ApiError, hasToken, request, setToken, uuid } from './lib/api'
import { dateKey, round2 } from './lib/format'
import { isLocked } from './lib/payroll'
import type { PayLine } from './lib/payroll'
import { safeStorage } from './lib/platform'
import { balanceDue, taxCode } from './lib/tax'
import type {
  AttendanceRecord,
  ChannelInfo,
  Connections,
  Customer,
  DaySales,
  Discount,
  Draft,
  Employee,
  InventoryItem,
  KitchenStatus,
  Me,
  MenuItem,
  ModifierGroup,
  PurchaseOrder,
  Message,
  Order,
  OrderLine,
  Payment,
  Reservation,
  RoleDef,
  Settings,
  Table,
  TableStatus,
  WaitlistEntry,
  WebOrder,
} from './types'

export interface Toast {
  id: string
  kind: 'success' | 'info' | 'error'
  text: string
}

const emptyDraft = (): Draft => ({
  orderId: null,
  type: 'dine-in',
  tableId: null,
  guests: 2,
  customerName: '',
  customerId: null,
  lines: [],
  discount: null,
  held: null,
})

/** A payroll run keeps the figures it was approved with, so later edits can never change what was paid. */
export interface PayrollRun {
  status: 'approved' | 'paid'
  lines: PayLine[]
  at: number
  /** last day of the period (YYYY-MM-DD) */
  end?: string
}

export interface RestaurantInfo {
  id: number
  name: string
  /** the ID staff type to join — only sent to people who may manage staff */
  joinCode: string | null
}

/** Areas of the app that change independently; the server keeps a change counter for each. */
type Domain = 'service' | 'floor' | 'menu' | 'inventory' | 'team' | 'guests' | 'settings' | 'mail'
type Versions = Record<Domain, number>

/** What the server sends: the whole state after sign-in, or just the parts that changed. */
interface ServerData {
  token?: string
  platform?: boolean
  reload?: boolean
  day?: string
  versions?: Partial<Versions>
  user?: Me
  restaurant?: RestaurantInfo
  roles?: RoleDef[]
  settings?: Settings
  employees?: Employee[]
  menu?: MenuItem[]
  menuItem?: MenuItem
  categories?: string[]
  modifierGroups?: ModifierGroup[]
  tables?: Table[]
  orders?: Order[]
  nextNumber?: number
  history?: DaySales[]
  attendance?: AttendanceRecord[]
  inventory?: InventoryItem[]
  purchaseOrders?: PurchaseOrder[]
  supplierEmails?: Record<string, string>
  emailReady?: boolean
  customers?: Customer[]
  reservations?: Reservation[]
  waitlist?: WaitlistEntry[]
  payrollRuns?: Record<string, PayrollRun>
  tips?: Record<string, Record<string, number>>
  messages?: Message[]
  /** temporary password, sent once after a reset */
  password?: string
  bookingCode?: string
  orderCode?: string
  webOrders?: WebOrder[]
  tableCode?: string | null
  connections?: Connections | null
  /** a card payment on the terminal */
  charge?: { id: string; status: 'pending' | 'succeeded' | 'failed' | 'cancelled'; message: string; amount: number }
  settled?: boolean
  readers?: { id: string; label: string; status: string; type: string }[]
}
export type { ServerData }

const DEFAULT_SETTINGS: Settings = {
  restaurantName: '',
  address: '',
  phone: '',
  taxNumber: '',
  province: 'ON',
  tipPresets: [15, 18, 20],
  autoGratuityParty: 8,
  autoGratuityPct: 18,
  receiptFooter: '',
  otThreshold: 44,
  otMultiplier: 1.5,
  vacationPct: 4,
  lateGraceMin: 5,
  unpaidBreakMin: 30,
  payFrequency: 'Bi-weekly',
  payWeekStart: 1,
  payDelayDays: 5,
  workDaysPerWeek: 5,
  otRule: 'weekly',
  otDailyThreshold: 8,
  salaryBasis: 'year',
  salaryDeduction: 'working',
  salaryProrate: true,
  paidLeave: true,
  labourTargetPct: 30,
  cashFloat: 300,
  networkName: '',
  booking: {
    enabled: false,
    hours: Array.from({ length: 7 }, () => ({ open: 690, close: 1320, closed: false })),
    slotMin: 30,
    durationMin: 90,
    maxParty: 8,
    maxCovers: 0,
    minNoticeMin: 60,
    maxDaysAhead: 30,
    autoConfirm: false,
    closedDates: [],
    note: '',
  },
  ordering: { qr: true, takeout: true, requireCode: true, requireLocation: false, lat: null, lng: null, radiusM: 150, autoAccept: false, passHours: 3, prepMin: 20, note: '', limitHours: false, closedDates: [], hours: Array.from({ length: 7 }, () => ({ open: 660, close: 1320, closed: false })) },
  terminal: { mode: 'standalone' },
}

const DRAFT_KEY = 'nl-pos-draft'
/** The cheque being built belongs to this tab only — two terminals must never share a half-entered order. */
const savedDraft: Draft | null = (() => {
  try {
    const raw = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null')
    return Array.isArray(raw?.lines) ? raw : null
  } catch {
    return null
  }
})()
const savedTheme: 'light' | 'dark' = safeStorage.get('nl-theme') === 'dark' ? 'dark' : 'light'
document.documentElement.dataset.theme = savedTheme

/** Everything that belongs to a signed-in restaurant; cleared on sign-out. */
const emptyData = () => ({
  day: dateKey(new Date()),
  me: null as Me | null,
  userId: null as string | null,
  restaurant: null as RestaurantInfo | null,
  roles: [] as RoleDef[],
  settings: DEFAULT_SETTINGS,
  employees: [] as Employee[],
  menu: [] as MenuItem[],
  /** menu categories in display order, and the option groups items can offer — both the restaurant's own */
  categories: [] as string[],
  modifierGroups: [] as ModifierGroup[],
  tables: [] as Table[],
  orders: [] as Order[],
  history: [] as DaySales[],
  attendance: [] as AttendanceRecord[],
  inventory: [] as InventoryItem[],
  purchaseOrders: [] as PurchaseOrder[],
  /** the address each supplier's orders were last sent to */
  supplierEmails: {} as Record<string, string>,
  /** the server can send email (purchase orders to suppliers) */
  emailReady: false,
  customers: [] as Customer[],
  reservations: [] as Reservation[],
  waitlist: [] as WaitlistEntry[],
  payrollRuns: {} as Record<string, PayrollRun>,
  tips: {} as Record<string, Record<string, number>>,
  messages: [] as Message[],
  /** last part of the public booking link */
  bookingCode: '',
  /** last part of the public menu link */
  orderCode: '',
  /** orders guests sent from their phones that nobody has answered yet */
  webOrders: [] as WebOrder[],
  /** the code guests type today before ordering from a table (null when no code is asked for) */
  tableCode: null as string | null,
  /** delivery apps and card processor — only for people who may change settings */
  connections: null as Connections | null,
  /** the welcome tour was started by hand from the menu */
  tourOpen: false,
  nextNumber: 1001,
})

/**
 * `loading`: a saved sign-in is being checked. `signedOut`: show the sign-in page.
 * `waiting`: signed in, but the owner has not given this account a role yet (or it is on leave).
 * `platform`: the platform owner's console. `ready`: a working till.
 */
export type Phase = 'loading' | 'signedOut' | 'waiting' | 'platform' | 'ready'

interface State extends ReturnType<typeof emptyData> {
  phase: Phase
  theme: 'light' | 'dark'
  lang: 'en' | 'fr'
  navCollapsed: boolean
  draft: Draft
  toasts: Toast[]

  toast: (text: string, kind?: Toast['kind']) => void
  dismissToast: (id: string) => void
  toggleTheme: () => void
  setLang: (l: 'en' | 'fr') => void
  toggleNav: () => void

  /** Each resolves with an error message to show, or null when it worked. */
  login: (email: string, password: string) => Promise<string | null>
  registerRestaurant: (p: { restaurantName: string; name: string; email: string; password: string }) => Promise<string | null>
  joinRestaurant: (p: { restaurantId: string; name: string; email: string; password: string }) => Promise<string | null>
  logout: () => void
  updateSettings: (p: Partial<Settings>) => void

  setDraft: (p: Partial<Draft>) => void
  clearDraft: () => void
  addLine: (line: OrderLine) => void
  changeQty: (lineId: string, delta: number) => void
  updateLine: (lineId: string, line: OrderLine) => void
  setDiscount: (d: Discount | null) => void
  loadOrder: (orderId: string) => void
  startTable: (tableId: string) => void
  commitDraft: () => string | null
  /** Take one payment. Returns true when it settles the cheque. The tip is fixed by the first payment. */
  addPayment: (orderId: string, payment: Payment, tip: number) => boolean
  /** open → void, paid → refunded. Anything else is refused. */
  setOrderStatus: (orderId: string, status: 'void' | 'refunded') => boolean
  setKitchen: (orderId: string, k: KitchenStatus) => void
  setTableStatus: (tableId: string, s: TableStatus) => void
  /** Add a table to the floor plan, or change one. The name is the table's id and cannot change. */
  saveTable: (t: Pick<Table, 'name' | 'seats' | 'zone' | 'shape'>) => Promise<boolean>
  removeTable: (id: string) => Promise<boolean>

  /** one order per supplier; resolves to the orders made, or null when refused */
  createPurchaseOrders: (orders: { supplier: string; email: string; note: string; lines: { itemId: string; qty: number }[] }[]) => Promise<PurchaseOrder[] | null>
  purchaseOrderAction: (id: string, action: 'receive' | 'cancel', received?: Record<string, number>) => Promise<boolean>
  /** `photoData` is a new picture for the item, as a data URL */
  upsertMenuItem: (item: MenuItem, photoData?: string) => void
  removeMenuItem: (id: string) => Promise<boolean>
  /** the whole category list in order; `was` is a category's name before it was renamed */
  saveCategories: (list: { name: string; was?: string }[]) => Promise<boolean>
  saveGroup: (g: ModifierGroup) => Promise<boolean>
  removeGroup: (id: string) => Promise<boolean>
  toggleAvailable: (id: string) => void
  adjustStock: (id: string, onHand: number) => void
  saveStockItem: (item: InventoryItem) => void
  removeStockItem: (id: string) => void
  saveCustomer: (c: Pick<Customer, 'id' | 'name' | 'phone' | 'email' | 'note'>) => void
  setReservationStatus: (id: string, s: Reservation['status']) => void
  setReservationTable: (id: string, tableId: string | null) => void
  /** Answer an order from a delivery app, or hand it to the courier (which closes it). */
  channelAction: (orderId: string, action: 'accept' | 'reject' | 'complete') => Promise<boolean>
  saveChannel: (provider: ChannelInfo['provider'], p: Partial<Pick<ChannelInfo, 'enabled' | 'storeId' | 'autoAccept' | 'prepMin'>> & { secret?: string; newAddress?: boolean }) => Promise<boolean>
  testChannel: (provider: ChannelInfo['provider']) => Promise<boolean>
  newBookingLink: () => Promise<boolean>
  /** Accept an order a guest sent from their phone (it goes to the kitchen), or turn it down. */
  answerWebOrder: (id: string, action: 'accept' | 'reject', reason?: string) => Promise<boolean>
  newTableCode: () => Promise<boolean>
  newMenuLink: () => Promise<boolean>
  /** Replace one table's QR code: the old print stops working. */
  newTableQr: (tableId: string) => Promise<boolean>
  /** Connect a card processor, or make a bridge key (null disconnects). Resolves with an error message, or null when it worked. */
  connectTerminal: (provider: 'stripe' | 'square' | 'clover' | 'bridge', body: { key?: string; sandbox?: boolean; code?: string; merchantId?: string } | null) => Promise<string | null>
  seatReservation: (id: string) => 'ok' | 'busy'
  addReservation: (r: Reservation) => void
  removeWaitlist: (id: string) => void
  addWaitlist: (w: WaitlistEntry) => void

  /** Staff and role changes wait for the server: they resolve true when saved. */
  updateStaff: (id: string, p: Partial<Pick<Employee, 'name' | 'roleId' | 'payType' | 'salaryPer' | 'rate' | 'phone' | 'hireDate' | 'status' | 'taxClaimFed' | 'taxClaimProv' | 'extraTax' | 'cppExempt' | 'eiExempt'>>) => Promise<boolean>
  removeStaff: (id: string) => Promise<boolean>
  saveRole: (r: Pick<RoleDef, 'name' | 'screens' | 'permissions'> & { id?: number }) => Promise<boolean>
  deleteRole: (id: number) => Promise<boolean>
  regenerateJoinCode: () => Promise<boolean>
  /** Sets the person's password — the one given, or a generated one — and resolves with it (null when refused). */
  resetPassword: (id: string, opts?: { password?: string; mustChange?: boolean }) => Promise<string | null>
  startTour: () => void
  /** The tour was finished or skipped: it is not shown again on any device. */
  finishTour: () => void
  /** Change my own password. Resolves with an error message to show, or null when it worked. */
  changePassword: (current: string, password: string) => Promise<string | null>
  sendMessage: (m: { to: string[]; subject: string; body: string }) => Promise<boolean>
  markRead: (id: string) => void
  deleteMessage: (id: string) => void
  /** A manager records that someone arrived, left, or is absent or on leave today. */
  markAttendance: (employeeId: string, action: 'in' | 'out' | 'absent' | 'leave') => Promise<boolean>
  approveAttendance: (ids: string[]) => void
  /** Returns false when the shift belongs to a pay period that has already been approved. */
  updateAttendance: (id: string, p: Partial<AttendanceRecord>) => boolean
  setPayrollRun: (key: string, s: 'approved' | 'paid', lines?: PayLine[], end?: string) => void
  /** Load everything again from the server. */
  refresh: () => Promise<void>
}

// ---- talking to the server -------------------------------------------------------------------

/** change counters this device has seen, per area */
let known: Partial<Versions> = {}

/**
 * Changes are shown on screen at once and sent to the server one at a time, in the order they
 * were made (a payment must never arrive before the cheque it pays). If the server refuses one,
 * the message is shown, anything queued behind it is dropped and the screen reloads the truth.
 */
let chain: Promise<unknown> = Promise.resolve()
let queued = 0
let failed = false
let skipped = false

function send(method: string, path: string, body?: unknown): Promise<ServerData | null> {
  queued++
  const run = chain.then(async () => {
    try {
      if (failed) return null
      const res = await request<ServerData | null>(method, path, body)
      // a later change is still on its way: applying this reply now would briefly undo it on screen
      if (res && queued === 1) applyServer(res, 'reply')
      else if (res) skipped = true
      return res
    } catch (e) {
      failed = true
      reportError(e)
      return null
    } finally {
      queued--
      if (queued === 0) {
        if (failed) void useStore.getState().refresh()
        else if (skipped) void sync()
        failed = skipped = false
      }
    }
  })
  chain = run
  return run
}

function reportError(e: unknown) {
  const err = e instanceof ApiError ? e : new ApiError(0, 'Something went wrong')
  if (err.status === 401) return signedOut()
  useStore.getState().toast(err.status === 0 ? `${err.message}. That change was not saved.` : err.message, 'error')
}

/** True once someone has been signed out in this tab: they are a user, so "/" is the sign-in page for them, not the website. */
let ended = false
export const sessionEnded = () => ended

function signedOut() {
  ended = true
  setToken(null)
  known = {}
  clearTimeout(settingsTimer)
  settingsPatch = null
  useStore.setState({ ...emptyData(), phase: 'signedOut', draft: emptyDraft() })
}

const byId = <T extends { id: string }>(list: T[], next: T[]) => {
  const incoming = new Map(next.map((x) => [x.id, x]))
  const merged = list.map((x) => incoming.get(x.id) ?? x)
  const have = new Set(list.map((x) => x.id))
  for (const x of next) if (!have.has(x.id)) merged.push(x)
  return merged
}

/**
 * Put server data on screen.
 * `full`: a sign-in or reload — replaces everything. `sync`: areas that changed on other devices.
 * `reply`: the answer to a change made here.
 */
function applyServer(d: ServerData, mode: 'full' | 'sync' | 'reply') {
  const s = useStore.getState()
  const next: Partial<State> = {}
  if (d.user) {
    next.me = d.user
    next.userId = d.user.id
  }
  if (d.restaurant) next.restaurant = d.restaurant
  if (d.roles) {
    next.roles = d.roles
    setRolePermissions(d.roles)
  }
  if (d.day) next.day = d.day
  // text being typed in Settings is ahead of the server until it has been sent
  if (d.settings && !settingsPatch) next.settings = { ...DEFAULT_SETTINGS, ...d.settings }
  if (d.employees) next.employees = d.employees
  if (d.menu) next.menu = d.menu
  if (d.categories) next.categories = d.categories
  if (d.modifierGroups) next.modifierGroups = d.modifierGroups
  if (d.menuItem) next.menu = byId(next.menu ?? s.menu, [d.menuItem])
  if (d.tables) next.tables = d.tables
  if (d.orders) next.orders = mode === 'full' ? d.orders : byId(s.orders, d.orders).sort((a, b) => a.createdAt - b.createdAt)
  if (d.nextNumber) next.nextNumber = d.nextNumber
  if (d.history) next.history = d.history
  if (d.attendance) next.attendance = d.attendance
  if (d.inventory) next.inventory = d.inventory
  if (d.purchaseOrders) next.purchaseOrders = d.purchaseOrders
  if (d.supplierEmails) next.supplierEmails = d.supplierEmails
  if (d.emailReady !== undefined) next.emailReady = d.emailReady
  if (d.customers) next.customers = d.customers
  if (d.reservations) next.reservations = d.reservations
  if (d.waitlist) next.waitlist = d.waitlist
  if (d.payrollRuns) next.payrollRuns = d.payrollRuns
  if (d.tips) next.tips = d.tips
  if (d.messages) next.messages = d.messages
  if (d.bookingCode) next.bookingCode = d.bookingCode
  if (d.orderCode) next.orderCode = d.orderCode
  if (d.webOrders) next.webOrders = d.webOrders
  if (d.tableCode !== undefined) next.tableCode = d.tableCode
  if (d.connections !== undefined) next.connections = d.connections

  // the cheque open on this screen: take the server's prices, and let go of it if it was closed elsewhere
  const mine = s.draft.orderId && next.orders?.find((o) => o.id === s.draft.orderId)
  if (mine && mine.status !== 'open') next.draft = emptyDraft()
  else if (mine && s.draft.lines.every((l) => l.sent)) {
    const server = new Map(mine.lines.map((l) => [l.id, l]))
    next.draft = { ...s.draft, lines: s.draft.lines.map((l) => server.get(l.id) ?? l) }
  }

  if (d.versions) {
    if (mode === 'reply') {
      // only step forward when nothing else changed in between; otherwise the next sync fills the gap
      for (const [k, v] of Object.entries(d.versions) as [Domain, number][]) if (known[k] != null && v === known[k]! + 1) known[k] = v
    } else known = { ...known, ...d.versions }
  }
  if (mode === 'full') {
    next.phase = d.platform ? 'platform' : d.user?.status === 'active' && d.versions ? 'ready' : 'waiting'
    if (next.phase !== 'ready') known = {}
  }
  useStore.setState(next)
}

let syncing = false
/** Ask the server whether anything changed elsewhere. Usually the answer is an empty 204. */
async function sync() {
  const s = useStore.getState()
  if (syncing || queued > 0 || document.visibilityState !== 'visible') return
  if (s.phase === 'waiting') return s.refresh()
  if (s.phase !== 'ready') return
  if (dateKey(new Date()) !== s.day) return s.refresh()
  syncing = true
  try {
    const v = Object.entries(known).map(([k, n]) => `${k}:${n}`).join(',')
    const d = await request<ServerData | null>('GET', `sync?day=${s.day}&v=${v}`)
    if (queued > 0) return // a change was made here while waiting — its reply is newer
    if (d?.reload) await s.refresh()
    else if (d) applyServer(d, 'sync')
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) signedOut()
    else if (e instanceof ApiError && e.status === 403) await s.refresh()
    // offline or a server hiccup: keep what is on screen and try again on the next tick
  } finally {
    syncing = false
  }
}

/** Changes made on this device that are still on their way to the server. Await before asking the server about them. */
export const pendingChanges = () => chain
/** Put the server's answer to a direct request on screen (card terminal payments are not sent through the queue). */
export const applyReply = (d: ServerData) => applyServer(d, 'reply')

/**
 * A table chosen for a cheque that has not been sent yet is held on the floor plan, so another
 * till or the host does not seat someone there. Changing the table, switching to takeout or
 * clearing the cheque lets it go again. Once the cheque is sent the table is simply occupied.
 */
function withHold(prev: Draft, next: Draft): Draft {
  const want = next.type === 'dine-in' ? next.tableId : null
  const had = prev.held ?? null
  if (had === want) return { ...next, held: had }
  const { tables, setTableStatus } = useStore.getState()
  const old = tables.find((t) => t.id === had)
  if (old && !old.orderId && old.status === 'reserved') setTableStatus(old.id, 'available')
  const table = tables.find((t) => t.id === want)
  if (!table || table.orderId || table.status !== 'available') return { ...next, held: null }
  setTableStatus(table.id, 'reserved')
  return { ...next, held: table.id }
}

/** Settings are saved as they are typed: send one request per pause, not one per key. */
let settingsPatch: Partial<Settings> | null = null
let settingsTimer: number | undefined
const flushSettings = () => {
  clearTimeout(settingsTimer)
  if (!settingsPatch) return
  const patch = settingsPatch
  settingsPatch = null
  void send('PATCH', 'settings', patch)
}
/** Stock counts are tapped up and down quickly — send the final figure per item. */
const stockTimers = new Map<string, number>()

/** For changes that must be confirmed before the screen moves on (staff, roles, attendance marks). */
async function confirmed(method: string, path: string, body?: unknown): Promise<boolean> {
  return (await send(method, path, body)) !== null
}

async function signIn(path: string, body: unknown): Promise<string | null> {
  try {
    const d = await request<ServerData>('POST', path, body)
    setToken(d.token ?? null)
    applyServer(d, 'full')
    return null
  } catch (e) {
    return e instanceof ApiError ? e.message : 'Something went wrong'
  }
}

export const useStore = create<State>()((set, get) => ({
  ...emptyData(),
  phase: hasToken() ? 'loading' : 'signedOut',
  theme: savedTheme,
  lang: safeStorage.get('nl-lang') === 'fr' ? 'fr' : 'en',
  navCollapsed: window.innerWidth < 1280,
  draft: savedDraft ?? emptyDraft(),
  toasts: [],

  toast: (text, kind = 'success') => {
    const id = uuid()
    set((s) => ({ toasts: [...s.toasts, { id, text, kind }] }))
    setTimeout(() => get().dismissToast(id), kind === 'error' ? 5000 : 3200)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  toggleTheme: () =>
    set((s) => {
      const theme = s.theme === 'light' ? 'dark' : 'light'
      document.documentElement.dataset.theme = theme
      safeStorage.set('nl-theme', theme)
      return { theme }
    }),
  setLang: (lang) => {
    safeStorage.set('nl-lang', lang)
    set({ lang })
  },
  toggleNav: () => set((s) => ({ navCollapsed: !s.navCollapsed })),

  login: (email, password) => signIn('auth/login', { email, password }),
  registerRestaurant: (p) => signIn('auth/register-restaurant', { ...p, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  joinRestaurant: (p) => signIn('auth/join', p),
  logout: () => {
    flushSettings()
    // the server forgets this device's sign-in; the screen does not wait for it
    void chain.then(() => request('POST', 'auth/logout').catch(() => {})).then(signedOut)
  },
  refresh: async () => {
    try {
      applyServer(await request<ServerData>('GET', 'bootstrap'), 'full')
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        if (e.status === 403) get().toast(e.message, 'error')
        signedOut()
      } else if (get().phase === 'loading') {
        // the server cannot be reached while starting up: keep trying rather than dropping the sign-in
        setTimeout(() => void get().refresh(), 3000)
      }
    }
  },
  updateSettings: (p) => {
    set((s) => ({ settings: { ...s.settings, ...p } }))
    settingsPatch = { ...settingsPatch, ...p }
    clearTimeout(settingsTimer)
    settingsTimer = window.setTimeout(flushSettings, 600)
  },

  setDraft: (p) => set({ draft: withHold(get().draft, { ...get().draft, ...p }) }),
  clearDraft: () => set({ draft: withHold(get().draft, emptyDraft()) }),
  addLine: (line) =>
    set((s) => {
      const same = s.draft.lines.find(
        (l) => !l.sent && l.itemId === line.itemId && l.note === line.note && l.modifiers.join('|') === line.modifiers.join('|'),
      )
      const lines = same
        ? s.draft.lines.map((l) => (l === same ? { ...l, qty: l.qty + line.qty } : l))
        : [...s.draft.lines, line]
      return { draft: { ...s.draft, lines } }
    }),
  changeQty: (lineId, delta) =>
    set((s) => ({
      draft: {
        ...s.draft,
        lines: s.draft.lines.map((l) => (l.id === lineId ? { ...l, qty: l.qty + delta } : l)).filter((l) => l.qty > 0),
      },
    })),
  updateLine: (lineId, line) => set((s) => ({ draft: { ...s.draft, lines: s.draft.lines.map((l) => (l.id === lineId ? { ...line, id: lineId } : l)) } })),
  setDiscount: (discount) => {
    const s = get()
    // the screen hides what a role may not do; the server enforces the same rule
    if (discount?.type === 'pct' && discount.value > MANAGER_DISCOUNT_PCT && !can(s.me?.role, 'comp')) {
      s.toast('A manager must sign in to apply that discount', 'error')
      return
    }
    set({ draft: { ...s.draft, discount } })
  },
  loadOrder: (orderId) => {
    const o = get().orders.find((x) => x.id === orderId)
    if (!o) return
    set({
      draft: withHold(get().draft, {
        orderId: o.id,
        type: o.type,
        tableId: o.tableId,
        guests: o.guests,
        customerName: o.customerName,
        customerId: o.customerId ?? null,
        lines: o.lines.map((l) => ({ ...l })),
        discount: o.discount,
      }),
    })
  },
  startTable: (tableId) => {
    const t = get().tables.find((x) => x.id === tableId)
    if (t?.orderId) return get().loadOrder(t.orderId)
    set({ draft: withHold(get().draft, { ...emptyDraft(), tableId, guests: Math.min(2, t?.seats ?? 2) }) })
  },
  commitDraft: () => {
    const s = get()
    const d = s.draft
    if (d.lines.length === 0) return null
    const now = Date.now()
    // The cheque being edited may have been paid or voided elsewhere since it was opened here.
    // Never bring it back to life — what is on screen becomes a new cheque instead.
    const existing = s.orders.find((o) => o.id === d.orderId && o.status === 'open')
    if (d.orderId && !existing) get().toast('That cheque was closed on another screen — saved as a new one', 'info')
    const tableId = d.type === 'dine-in' ? d.tableId : null
    const target = s.tables.find((t) => t.id === tableId)
    if (target?.orderId && target.orderId !== existing?.id) {
      get().toast(`Table ${target.name} already has an open cheque`, 'error')
      return null
    }
    const hasNew = !existing || d.lines.some((l) => !l.sent)
    const lines = d.lines.map((l) => ({ ...l, sent: true }))
    // the id is chosen here so the cheque is usable at once; the server assigns the final number
    const id = existing?.id ?? uuid()
    let orders: Order[]
    let nextNumber = s.nextNumber
    if (existing) {
      orders = s.orders.map((o) =>
        o.id === id
          ? {
              ...o,
              type: d.type,
              tableId,
              guests: d.guests,
              customerName: d.customerName,
              customerId: d.customerId ?? null,
              lines,
              discount: d.discount,
              kitchen: hasNew ? 'new' : o.kitchen,
              sentAt: hasNew ? now : o.sentAt,
            }
          : o,
      )
    } else {
      orders = [
        ...s.orders,
        {
          id,
          number: nextNumber++,
          type: d.type,
          source: 'POS',
          tableId,
          guests: d.guests,
          serverId: s.userId ?? '',
          customerName: d.customerName,
          customerId: d.customerId ?? null,
          lines,
          status: 'open',
          kitchen: 'new',
          createdAt: now,
          sentAt: now,
          paidAt: null,
          discount: d.discount,
          payments: [],
          tip: 0,
        },
      ]
    }
    const tables = s.tables.map((t) => {
      if (t.id === tableId) return { ...t, status: 'occupied' as const, orderId: id, seatedAt: t.seatedAt ?? now }
      // the party moved, or the cheque became takeout: release the table it used to hold
      if (t.orderId === id) return { ...t, status: 'dirty' as const, orderId: null, seatedAt: null }
      return t
    })
    set({ orders, tables, nextNumber, draft: { ...d, orderId: id, tableId, lines } })
    void send('PUT', `orders/${id}`, {
      type: d.type,
      tableId,
      guests: d.guests,
      customerName: d.customerName,
      customerId: d.customerId ?? null,
      discount: d.discount,
      lines: d.lines.map((l) => ({ id: l.id, itemId: l.itemId, qty: l.qty, modifiers: l.modifiers, note: l.note })),
    })
    return id
  },
  addPayment: (orderId, payment, tip) => {
    const s = get()
    const o = s.orders.find((x) => x.id === orderId)
    if (!o || o.status !== 'open' || !Number.isFinite(payment.amount) || payment.amount < 0) return false
    const next: Order = {
      ...o,
      payments: [...o.payments, payment],
      // the tip and the tax province are settled by the first payment and cannot drift afterwards
      tip: o.payments.length ? o.tip : round2(Math.max(0, tip) || 0),
      province: o.province ?? taxCode(s.settings),
    }
    const settled = balanceDue(next, taxCode(s.settings)) <= 0
    if (!settled) set({ orders: s.orders.map((x) => (x.id === orderId ? next : x)) })
    else
      set({
        // food already on the pass leaves with the guest; anything still cooking stays on the kitchen display
        orders: s.orders.map((x) => (x.id === orderId ? { ...next, status: 'paid', paidAt: Date.now(), kitchen: next.kitchen === 'ready' ? 'served' : next.kitchen } : x)),
        tables: s.tables.map((t) => (t.orderId === orderId ? { ...t, status: 'dirty', orderId: null, seatedAt: null } : t)),
        draft: s.draft.orderId === orderId ? emptyDraft() : s.draft,
      })
    void send('POST', `orders/${orderId}/payments`, { payment, tip: next.tip })
    return settled
  },
  setOrderStatus: (orderId, status) => {
    const s = get()
    const o = s.orders.find((x) => x.id === orderId)
    if (!o || (status === 'void' && o.status !== 'open') || (status === 'refunded' && o.status !== 'paid')) return false
    if (!can(s.me?.role, status === 'void' ? 'void' : 'refund')) return false
    set({
      orders: s.orders.map((x) => (x.id === orderId ? { ...x, status } : x)),
      tables: status === 'void' ? s.tables.map((t) => (t.orderId === orderId ? { ...t, status: 'dirty', orderId: null, seatedAt: null } : t)) : s.tables,
      // a voided cheque must not stay loaded on the order screen, where "Pay" would reopen it
      draft: s.draft.orderId === orderId ? emptyDraft() : s.draft,
    })
    void send('POST', `orders/${orderId}/status`, { status })
    return true
  },
  setKitchen: (orderId, kitchen) => {
    set((s) => ({ orders: s.orders.map((o) => (o.id === orderId ? { ...o, kitchen } : o)) }))
    void send('POST', `orders/${orderId}/kitchen`, { kitchen })
  },
  setTableStatus: (tableId, status) => {
    // a table with an open cheque is only ever released by paying or voiding that cheque
    const t = get().tables.find((x) => x.id === tableId)
    if (!t || t.orderId) return
    set((s) => ({
      tables: s.tables.map((x) => (x.id === tableId ? { ...x, status, seatedAt: status === 'occupied' ? Date.now() : status === 'available' ? null : x.seatedAt } : x)),
    }))
    void send('POST', `tables/${encodeURIComponent(tableId)}/status`, { status })
  },
  saveTable: (t) => confirmed('PUT', `tables/${encodeURIComponent(t.name)}`, { seats: t.seats, zone: t.zone, shape: t.shape }),
  removeTable: (id) => confirmed('DELETE', `tables/${encodeURIComponent(id)}`),

  upsertMenuItem: (item, photoData) => {
    set((s) => ({ menu: s.menu.some((m) => m.id === item.id) ? s.menu.map((m) => (m.id === item.id ? item : m)) : [...s.menu, item] }))
    void send('PUT', `menu/${item.id}`, photoData ? { ...item, photoData } : item)
  },
  createPurchaseOrders: async (orders) => {
    const before = new Set(get().purchaseOrders.map((p) => p.id))
    const d = await send('POST', 'purchase-orders', { orders })
    return d === null ? null : (d.purchaseOrders ?? []).filter((p) => !before.has(p.id))
  },
  purchaseOrderAction: (id, action, received) => confirmed('POST', `purchase-orders/${id}`, { action, received }),
  removeMenuItem: (id) => confirmed('DELETE', `menu/${id}`),
  saveCategories: (categories) => confirmed('PUT', 'menu/categories', { categories }),
  saveGroup: (g) => confirmed('PUT', `menu/groups/${encodeURIComponent(g.id)}`, g),
  removeGroup: (id) => confirmed('DELETE', `menu/groups/${encodeURIComponent(id)}`),
  toggleAvailable: (id) => {
    const available = !get().menu.find((m) => m.id === id)?.available
    set((s) => ({ menu: s.menu.map((m) => (m.id === id ? { ...m, available } : m)) }))
    void send('POST', `menu/${id}/available`, { available })
  },
  adjustStock: (id, onHand) => {
    const value = Math.max(0, onHand)
    set((s) => ({ inventory: s.inventory.map((i) => (i.id === id ? { ...i, onHand: value, lastCount: dateKey(new Date()) } : i)) }))
    // hold back live updates until the count has been sent, so they cannot undo it on screen
    if (!stockTimers.has(id)) queued++
    clearTimeout(stockTimers.get(id))
    stockTimers.set(
      id,
      window.setTimeout(() => {
        stockTimers.delete(id)
        queued--
        void send('POST', `inventory/${id}/stock`, { onHand: get().inventory.find((i) => i.id === id)?.onHand ?? value })
      }, 500),
    )
  },
  saveStockItem: (item) => {
    set((s) => ({ inventory: s.inventory.some((i) => i.id === item.id) ? s.inventory.map((i) => (i.id === item.id ? item : i)) : [...s.inventory, item] }))
    void send('PUT', `inventory/${item.id}`, item)
  },
  removeStockItem: (id) => {
    set((s) => ({ inventory: s.inventory.filter((i) => i.id !== id) }))
    void send('DELETE', `inventory/${id}`)
  },
  saveCustomer: (c) => {
    set((s) => ({
      customers: s.customers.some((x) => x.id === c.id)
        ? s.customers.map((x) => (x.id === c.id ? { ...x, ...c } : x))
        : [...s.customers, { ...c, visits: 0, spend: 0, points: 0, lastVisit: '' }],
    }))
    void send('PUT', `customers/${c.id}`, c)
  },
  setReservationStatus: (id, status) => {
    set((s) => ({ reservations: s.reservations.map((r) => (r.id === id ? { ...r, status } : r)) }))
    void send('POST', `reservations/${id}/status`, { status })
  },
  setReservationTable: (id, tableId) => {
    set((s) => ({ reservations: s.reservations.map((r) => (r.id === id ? { ...r, tableId } : r)) }))
    void send('POST', `reservations/${id}/table`, { tableId })
  },
  channelAction: (orderId, action) => confirmed('POST', `orders/${orderId}/channel`, { action }),
  saveChannel: (provider, p) => confirmed('PUT', `connections/channels/${provider}`, p),
  testChannel: (provider) => confirmed('POST', `connections/channels/${provider}/test`, {}),
  newBookingLink: () => confirmed('POST', 'booking/new-link', {}),
  answerWebOrder: (id, action, reason = '') => confirmed('POST', `web-orders/${id}`, { action, reason }),
  newTableCode: () => confirmed('POST', 'ordering/new-code', {}),
  newMenuLink: () => confirmed('POST', 'ordering/new-link', {}),
  newTableQr: (tableId) => confirmed('POST', `tables/${encodeURIComponent(tableId)}/qr`, {}),
  connectTerminal: async (provider, body) => {
    try {
      applyServer(await request<ServerData>(body ? 'PUT' : 'DELETE', `connections/terminal/${provider}`, body ?? undefined), 'reply')
      return null
    } catch (e) {
      return e instanceof ApiError ? e.message : 'Something went wrong'
    }
  },
  seatReservation: (id) => {
    const s = get()
    const r = s.reservations.find((x) => x.id === id)
    if (!r) return 'busy'
    const t = s.tables.find((x) => x.id === r.tableId)
    if (t && (t.orderId || t.status === 'occupied' || t.status === 'dirty')) return 'busy'
    set({
      reservations: s.reservations.map((x) => (x.id === id ? { ...x, status: 'seated' } : x)),
      tables: t ? s.tables.map((x) => (x.id === t.id ? { ...x, status: 'occupied', seatedAt: Date.now() } : x)) : s.tables,
    })
    void send('POST', `reservations/${id}/seat`, {})
    return 'ok'
  },
  addReservation: (r) => {
    set((s) => ({ reservations: [...s.reservations, r] }))
    void send('POST', 'reservations', r)
  },
  removeWaitlist: (id) => {
    set((s) => ({ waitlist: s.waitlist.filter((w) => w.id !== id) }))
    void send('DELETE', `waitlist/${id}`)
  },
  addWaitlist: (w) => {
    set((s) => ({ waitlist: [...s.waitlist, w] }))
    void send('POST', 'waitlist', w)
  },

  updateStaff: (id, p) => confirmed('PATCH', `staff/${id}`, p),
  removeStaff: (id) => confirmed('DELETE', `staff/${id}`),
  saveRole: (r) => (r.id ? confirmed('PUT', `roles/${r.id}`, r) : confirmed('POST', 'roles', r)),
  deleteRole: (id) => confirmed('DELETE', `roles/${id}`),
  regenerateJoinCode: () => confirmed('POST', 'restaurant/join-code', {}),
  resetPassword: async (id, opts) => (await send('POST', `staff/${id}/password`, opts ?? {}))?.password ?? null,
  startTour: () => set({ tourOpen: true }),
  finishTour: () => {
    const first = get().me?.tourSeen === false
    set((s) => ({ tourOpen: false, me: s.me && { ...s.me, tourSeen: true } }))
    if (first) void send('POST', 'auth/tour', {})
  },
  changePassword: async (current, password) => {
    try {
      applyServer(await request<ServerData>('POST', 'auth/password', { current, password }), 'reply')
      return null
    } catch (e) {
      return e instanceof ApiError ? e.message : 'Something went wrong'
    }
  },
  sendMessage: (m) => confirmed('POST', 'messages', { id: uuid(), ...m }),
  markRead: (id) => {
    if (!get().messages.some((m) => m.id === id && m.inbox && !m.read)) return
    set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, read: true } : m)) }))
    void send('POST', `messages/${id}/read`, {})
  },
  deleteMessage: (id) => {
    set((s) => ({ messages: s.messages.filter((m) => m.id !== id) }))
    void send('DELETE', `messages/${id}`)
  },
  markAttendance: (employeeId, action) => confirmed('POST', 'attendance/mark', { employeeId, action }),
  approveAttendance: (ids) => {
    if (!ids.length) return
    set((s) => ({ attendance: s.attendance.map((a) => (ids.includes(a.id) ? { ...a, approved: true } : a)) }))
    void send('POST', 'attendance/approve', { ids })
  },
  updateAttendance: (id, p) => {
    const s = get()
    const rec = s.attendance.find((a) => a.id === id)
    if (!rec || isLocked(s.payrollRuns, rec.date) || !can(s.me?.role, 'editAttendance')) return false
    const next = { ...rec, ...p, id: rec.id, employeeId: rec.employeeId, date: rec.date }
    set({ attendance: s.attendance.map((a) => (a.id === id ? next : a)) })
    void send('PATCH', `attendance/${id}`, { status: next.status, clockIn: next.clockIn, clockOut: next.clockOut, note: next.note })
    return true
  },
  setPayrollRun: (key, status, lines, end) => {
    set((s) => ({ payrollRuns: { ...s.payrollRuns, [key]: { status, lines: lines ?? s.payrollRuns[key]?.lines ?? [], at: Date.now(), end: end ?? s.payrollRuns[key]?.end } } }))
    void send('PUT', `payroll/${key}`, { status, lines })
  },
}))

// keep this tab's cheque in progress across a reload
useStore.subscribe((s, prev) => {
  if (s.draft === prev.draft) return
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(s.draft))
  } catch {
    /* private mode — the cheque simply does not survive a reload */
  }
})

/** How often a device asks for changes made elsewhere (ms). A kitchen display follows the tills this closely. */
const SYNC_MS = 2000
if (import.meta.env.MODE !== 'test') {
  if (hasToken()) void useStore.getState().refresh()
  setInterval(() => void sync(), SYNC_MS)
  document.addEventListener('visibilitychange', () => void sync())
  window.addEventListener('online', () => void sync())
  window.addEventListener('pagehide', flushSettings)
  // signing out (or in as someone else) in one tab applies to the others
  window.addEventListener('storage', (e) => e.key === 'nl-token' && location.reload())
}

/** The signed-in person as a team member (name, colour, role). */
export const useCurrentUser = (): Employee | null =>
  useStore((s) => s.employees.find((e) => e.id === s.userId) ?? null)
export const isManager = (e: Employee | null) => !!e && can(e.role, 'viewAllPay')
