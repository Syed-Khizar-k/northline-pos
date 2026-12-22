/** Name of a role. Roles belong to the restaurant: the owner decides which screens each one opens. */
export type Role = string

/** Every screen of the app; a role lists the ones it may open (src/nav.ts). */
export type Screen =
  | 'dashboard' | 'pos' | 'tables' | 'orders' | 'kitchen' | 'reservations' | 'menu' | 'qr' | 'inventory' | 'guests' | 'staff' | 'attendance' | 'payroll' | 'reports' | 'settings' | 'messages'
/** Sensitive actions inside a screen. The server checks the same list. */
export type Action = 'void' | 'refund' | 'comp' | 'editAttendance' | 'markAttendance' | 'viewAllPay' | 'editMenu' | 'closeDay' | 'manageStaff' | 'manageSettings' | 'resetPasswords' | 'openDrawer'

export interface RoleDef {
  id: number
  name: string
  /** the owner role always has everything and cannot be edited */
  isOwner: boolean
  screens: Screen[]
  permissions: Action[]
}

/** The signed-in account. */
export interface Me {
  id: string
  name: string
  email: string
  role: Role
  /** `pending`: joined with the restaurant ID, waiting for the owner to assign a role */
  status: 'pending' | 'active' | 'on_leave'
  isOwner: boolean
  /** owner of the whole platform — sees every restaurant, belongs to none */
  isPlatformOwner: boolean
  screens: Screen[]
  permissions: Action[]
  hue: number
  /** a manager reset this password: a new one must be chosen before anything else */
  mustChangePassword?: boolean
  /** false until a new team member has been through (or skipped) the welcome tour */
  tourSeen?: boolean
}

/** A note between team members: a subject and text, nothing attached. */
export interface Message {
  id: string
  fromId: string
  toIds: string[]
  subject: string
  body: string
  at: number
  /** it is in my inbox / in my sent list (both when I wrote to myself) */
  inbox: boolean
  sent: boolean
  read: boolean
}

export interface Employee {
  id: string
  name: string
  role: Role
  roleId: number | null
  payType: 'hourly' | 'salary'
  /** hourly wage, or annual salary when payType is "salary" */
  rate: number
  /** what `rate` means for salaried staff: an amount per year, month or week */
  salaryPer?: 'year' | 'month' | 'week'
  /** total claim amounts from the TD1 forms; null = the basic personal amount */
  taxClaimFed?: number | null
  taxClaimProv?: number | null
  /** extra income tax the person asked to have taken off each pay */
  extraTax?: number
  cppExempt?: boolean
  eiExempt?: boolean
  email: string
  phone: string
  hireDate: string
  status: 'active' | 'on_leave' | 'pending'
  hue: number
}

export type TaxClass = 'food' | 'alcohol'
export type Station = 'Grill' | 'Fry' | 'Cold' | 'Bar' | 'Pastry'

export interface ModifierOption {
  name: string
  price: number
}
export interface ModifierGroup {
  id: string
  name: string
  required: boolean
  multi: boolean
  options: ModifierOption[]
}

export interface MenuItem {
  id: string
  name: string
  category: string
  price: number
  cost: number
  emoji: string
  /** key of the dish's photo, when it has one (see photoUrl) */
  photo?: string | null
  taxClass: TaxClass
  station: Station
  description: string
  modifierGroups: string[]
  allergens: string[]
  dietary: string[]
  available: boolean
  popular: boolean
}

export interface OrderLine {
  id: string
  itemId: string
  name: string
  emoji: string
  unitPrice: number
  qty: number
  modifiers: string[]
  note: string
  taxClass: TaxClass
  station: Station
  sent: boolean
}

export type OrderType = 'dine-in' | 'takeout' | 'delivery'
/** `QR`: ordered by the guests from their table's QR code · `Online`: takeout from the menu link */
export type OrderSource = 'POS' | 'QR' | 'Online' | 'Uber Eats' | 'DoorDash' | 'SkipTheDishes'
/** The last three are delivery apps: they collect the money themselves and pay the restaurant later. */
export type PaymentMethod = 'Interac Debit' | 'Visa' | 'Mastercard' | 'Amex' | 'Cash' | 'Gift Card' | 'Uber Eats' | 'DoorDash' | 'SkipTheDishes'
export type KitchenStatus = 'none' | 'new' | 'preparing' | 'ready' | 'served'

export interface Payment {
  method: PaymentMethod
  /** what was actually collected — a cash amount is already rounded to the nearest 5 cents */
  amount: number
  /** cash rounding: collected minus the amount applied to the cheque (e.g. -0.02) */
  rounding?: number
  /** the card processor's reference, when the payment went through a connected terminal */
  ref?: string
}

/** Set on an order that came from a delivery app. */
export interface OrderExt {
  /** `pending`: waiting for the restaurant to accept or reject it */
  state: 'pending' | 'accepted' | 'rejected' | 'cancelled'
  /** the short code the courier asks for */
  display?: string
  note?: string
  prepMin?: number
  pickupAt?: number
  /** a sample order made with "Send test order" */
  test?: boolean
}
export interface Discount {
  type: 'pct' | 'amt'
  value: number
  reason: string
}

export interface Order {
  id: string
  number: number
  type: OrderType
  source: OrderSource
  tableId: string | null
  guests: number
  serverId: string
  customerName: string
  /** guest profile the cheque belongs to, when one was chosen at the till */
  customerId?: string | null
  lines: OrderLine[]
  status: 'open' | 'paid' | 'void' | 'refunded'
  kitchen: KitchenStatus
  createdAt: number
  sentAt: number | null
  paidAt: number | null
  discount: Discount | null
  /** payments taken so far — a split cheque stays `open` until the balance reaches zero */
  payments: Payment[]
  tip: number
  /** province the tax was charged under, fixed at the first payment so old receipts never change */
  province?: string
  ext?: OrderExt
}

export interface Draft {
  orderId: string | null
  type: OrderType
  tableId: string | null
  guests: number
  customerName: string
  customerId?: string | null
  lines: OrderLine[]
  discount: Discount | null
  /** table this unsent cheque is holding on the floor plan, so nobody else seats it */
  held?: string | null
}

export type TableStatus = 'available' | 'occupied' | 'reserved' | 'dirty'
export interface Table {
  id: string
  name: string
  seats: number
  zone: 'Dining Room' | 'Patio' | 'Bar'
  shape: 'round' | 'square' | 'rect'
  status: TableStatus
  orderId: string | null
  seatedAt: number | null
  /** what the table's printed QR code holds */
  qr?: string | null
}

/** What a guest sent from their own phone, waiting for the restaurant to accept it. */
export interface WebOrder {
  id: string
  kind: 'table' | 'takeout'
  tableId: string | null
  name: string
  phone: string
  note: string
  lines: OrderLine[]
  createdAt: number
}

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'leave' | 'scheduled'
export interface AttendanceRecord {
  id: string
  employeeId: string
  date: string // YYYY-MM-DD
  schedStart: number // minutes from midnight
  schedEnd: number
  clockIn: number | null
  clockOut: number | null
  status: AttendanceStatus
  approved: boolean
  note: string
}

export interface InventoryItem {
  id: string
  name: string
  category: string
  unit: string
  onHand: number
  par: number
  unitCost: number
  supplier: string
  lastCount: string
}

export interface PurchaseOrder {
  id: string
  number: string
  supplier: string
  email: string
  /** the order was emailed to the supplier */
  emailed: boolean
  lines: { itemId: string; name: string; unit: string; qty: number; unitCost: number; received?: number }[]
  total: number
  status: 'ordered' | 'received' | 'cancelled'
  note: string
  createdBy: string
  createdAt: number
  receivedAt: number | null
}

export interface Customer {
  id: string
  name: string
  phone: string
  email: string
  visits: number
  spend: number
  points: number
  lastVisit: string
  note: string
}

export interface Reservation {
  id: string
  name: string
  phone: string
  party: number
  time: number // timestamp
  tableId: string | null
  status: 'confirmed' | 'pending' | 'seated' | 'cancelled' | 'no-show'
  note: string
  /** `Online`: made by the guest through the restaurant's booking link */
  channel: 'Phone' | 'Website' | 'Walk-in' | 'Google' | 'Online'
  createdAt?: number
}

/** Guests ordering on their own phones: from a table's QR code, or takeout from the menu link. */
export interface Ordering {
  qr: boolean
  takeout: boolean
  /** a guest types today's code once before ordering from a table */
  requireCode: boolean
  /** the guest's phone must be at the restaurant */
  requireLocation: boolean
  lat: number | null
  lng: number | null
  radiusM: number
  /** table orders go straight to the kitchen instead of waiting to be accepted */
  autoAccept: boolean
  passHours: number
  prepMin: number
  note: string
  /** takeout orders only during `hours`; off = whenever takeout is switched on */
  limitHours: boolean
  /** holidays (YYYY-MM-DD): no takeout orders on these days, whatever the hours say */
  closedDates: string[]
  /** minutes from midnight, Sunday first; a closing time at or before opening runs past midnight */
  hours: { open: number; close: number; closed: boolean }[]
}

/** Rules of the public booking page. Times are minutes from midnight. */
export interface Booking {
  enabled: boolean
  /** one entry per weekday, 0 = Sunday */
  hours: { open: number; close: number; closed: boolean }[]
  slotMin: number
  durationMin: number
  maxParty: number
  /** guests seated at once through bookings; 0 = every seat on the floor plan */
  maxCovers: number
  minNoticeMin: number
  maxDaysAhead: number
  /** bookings are confirmed at once instead of waiting for the restaurant */
  autoConfirm: boolean
  closedDates: string[]
  note: string
}

/** A delivery app the restaurant can take orders from. */
export interface ChannelInfo {
  provider: 'ubereats' | 'doordash' | 'skip'
  label: string
  enabled: boolean
  storeId: string
  /** last part of the address orders are sent to; null until the app is switched on once */
  key: string | null
  hasSecret: boolean
  autoAccept: boolean
  prepMin: number
}
/** Connected services, sent only to people who may change settings. Secrets never leave the server. */
export interface Connections {
  channels: ChannelInfo[]
  terminal: {
    stripe: { hasKey: boolean; live: boolean }
    square: { hasKey: boolean; live: boolean }
    clover: { hasKey: boolean; live: boolean }
    /** the key an adapter in the restaurant uses to collect payments; `online` while one is asking */
    bridge: { key: string | null; online: boolean }
  }
  /** Clover is connected by signing in at Clover: where to send the owner, and whether this system has its Clover app details */
  clover?: { ready: boolean; appId: string; authorizeUrl: string; merchant: string | null }
}

export interface WaitlistEntry {
  id: string
  name: string
  party: number
  addedAt: number
  quoted: number
  phone: string
}

export interface DaySales {
  date: string
  net: number
  orders: number
  guests: number
  tips: number
  labour: number
  byCategory: Record<string, number>
  byHour: number[] // 24 buckets
  byPayment: Record<string, number>
  byType: Record<OrderType, number>
}

export interface Settings {
  restaurantName: string
  address: string
  phone: string
  taxNumber: string
  province: string
  tipPresets: number[]
  autoGratuityParty: number
  autoGratuityPct: number
  receiptFooter: string
  otThreshold: number
  otMultiplier: number
  vacationPct: number
  lateGraceMin: number
  unpaidBreakMin: number
  /** Weekly | Bi-weekly | Semi-monthly | Monthly */
  payFrequency: string
  /** day the work week starts: 0 Sunday … 6 Saturday */
  payWeekStart: number
  /** the pay date is this many days after a period ends */
  payDelayDays: number
  /** working days in a week, counted from payWeekStart */
  workDaysPerWeek: number
  /** overtime after a number of hours in a week, in a day, whichever is greater, or never */
  otRule: 'weekly' | 'daily' | 'both' | 'none'
  otDailyThreshold: number
  /** how a salary is entered for someone newly made salaried */
  salaryBasis: 'year' | 'month' | 'week'
  /** an unpaid day costs 1/working days of the period, 1/calendar days, or nothing */
  salaryDeduction: 'working' | 'calendar' | 'none'
  /** someone hired part-way through a period is paid only for the days employed */
  salaryProrate: boolean
  /** leave days are paid */
  paidLeave: boolean
  labourTargetPct: number
  cashFloat: number
  /** Wi-Fi name typed in by the owner — a web page is not allowed to read it from the device. */
  networkName: string
  booking: Booking
  ordering: Ordering
  /** sales tax on cheques: the province's, the restaurant's own list, or none */
  salesTax?: { mode: 'province' | 'custom' | 'none'; taxes: { name: string; rate: number; appliesTo: 'all' | TaxClass }[] }
  /** which source deductions payroll takes off */
  payrollOn?: { cpp: boolean; ei: boolean; tax: boolean }
  /** payroll deduction figures changed from the built-in tables */
  payrollTax?: import('./lib/deductions').TaxOverrides
  /** standalone: keyed on the machine by hand · stripe, square, clover: sent to that processor's machine · bridge: any other machine, through an adapter · simulated: demo */
  terminal: { mode: 'standalone' | 'stripe' | 'square' | 'clover' | 'bridge' | 'simulated' }
}
