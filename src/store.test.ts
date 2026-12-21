import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setRolePermissions } from './config'
import { todaySales } from './lib/analytics'
import { ApiError, request } from './lib/api'
import { getPayPeriods } from './lib/payroll'
import { balanceDue, orderTotals } from './lib/tax'
import { useStore } from './store'
import type { Employee, Me, OrderLine, RoleDef, Table } from './types'

// The server is replaced by a stub: these tests cover what the till does on its own before the
// server answers. The server's own rules are tested in pos_backend/core/tests.py.
vi.mock('./lib/api', async (original) => ({ ...(await original<typeof import('./lib/api')>()), request: vi.fn(async () => null) }))
const server = vi.mocked(request)

const initial = useStore.getState()
const st = () => useStore.getState()

const ROLES: RoleDef[] = [
  { id: 1, name: 'Owner', isOwner: true, screens: [], permissions: [] },
  { id: 2, name: 'Server', isOwner: false, screens: ['pos', 'tables', 'orders'], permissions: [] },
]
const person = (id: string, role: string): Employee => ({ id, name: role, role, roleId: role === 'Owner' ? 1 : 2, payType: 'hourly', rate: 20, email: '', phone: '', hireDate: '2026-01-01', status: 'active', hue: 1 })
const account = (id: string, role: string): Me => ({ id, name: role, email: '', role, status: 'active', isOwner: role === 'Owner', isPlatformOwner: false, screens: [], permissions: [], hue: 1 })
const tables: Table[] = ['T1', 'T6'].map((id) => ({ id, name: id, seats: 4, zone: 'Dining Room', shape: 'square', status: 'available', orderId: null, seatedAt: null }))
const signIn = (role: 'Owner' | 'Server') => useStore.setState({ me: account(role, role), userId: role })

let n = 0
const line = (unitPrice: number, qty = 1): OrderLine => ({
  id: `t${n++}`,
  itemId: 'm1',
  name: 'Test item',
  emoji: '',
  unitPrice,
  qty,
  modifiers: [],
  note: '',
  taxClass: 'food',
  station: 'Grill',
  sent: false,
})
/** Ring up a cheque and return its id. $10 of food in Ontario is $11.30. */
const ring = (price = 10, extra: Partial<ReturnType<typeof st>['draft']> = { type: 'takeout' }) => {
  st().clearDraft()
  st().setDraft(extra)
  st().addLine(line(price))
  const id = st().commitDraft()!
  st().clearDraft()
  return id
}
const order = (id: string) => st().orders.find((o) => o.id === id)!
const table = (id: string) => st().tables.find((t) => t.id === id)!
/** let queued requests and their replies run */
const settle = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  server.mockReset()
  server.mockResolvedValue(null)
  setRolePermissions(ROLES)
  useStore.setState({ ...initial, phase: 'ready', roles: ROLES, employees: [person('Owner', 'Owner'), person('Server', 'Server')], tables }, true)
  signIn('Owner')
})

describe('cheques', () => {
  it('sends a new order to the kitchen and seats the table', () => {
    const id = ring(10, { type: 'dine-in', tableId: 'T1', guests: 2 })
    expect(order(id)).toMatchObject({ status: 'open', kitchen: 'new', tableId: 'T1', serverId: 'Owner' })
    expect(table('T1')).toMatchObject({ status: 'occupied', orderId: id })
    expect(order(ring()).number).toBe(order(id).number + 1)
  })

  it('sends each change to the server in the order it was made', async () => {
    const id = ring()
    st().addPayment(id, { method: 'Visa', amount: 11.3 }, 0)
    await settle()
    expect(server.mock.calls.map((c) => `${c[0]} ${c[1]}`)).toEqual([`PUT orders/${id}`, `POST orders/${id}/payments`])
    // only what identifies the line is sent — the server prices it from the menu
    expect((server.mock.calls[0][2] as { lines: object[] }).lines[0]).not.toHaveProperty('unitPrice')
  })

  it('takes the cheque number and prices the server assigns', async () => {
    server.mockImplementationOnce(async (_m, path) => {
      const id = path.split('/')[1]
      return { orders: [{ ...order(id), number: 4242, lines: order(id).lines.map((l) => ({ ...l, unitPrice: 12 })) }], nextNumber: 4243 }
    })
    const id = ring()
    await settle()
    expect(order(id).number).toBe(4242)
    expect(order(id).lines[0].unitPrice).toBe(12)
    expect(st().nextNumber).toBe(4243)
  })

  it('reloads from the server when a change is refused', async () => {
    server.mockRejectedValueOnce(new ApiError(409, 'Table T1 already has an open cheque'))
    server.mockResolvedValueOnce({ user: account('Owner', 'Owner'), versions: {}, orders: [], tables })
    const id = ring(10, { type: 'dine-in', tableId: 'T1' })
    expect(order(id)).toBeDefined()
    await settle()
    await settle()
    expect(st().orders).toEqual([])
    expect(table('T1').orderId).toBeNull()
    expect(st().toasts.at(-1)).toMatchObject({ kind: 'error', text: 'Table T1 already has an open cheque' })
  })

  it('refuses a second cheque on a table that already has one', () => {
    ring(10, { type: 'dine-in', tableId: 'T1' })
    st().setDraft({ type: 'dine-in', tableId: 'T1' })
    st().addLine(line(5))
    expect(st().commitDraft()).toBeNull()
  })

  it('releases the old table when a party moves or the cheque becomes takeout', () => {
    const id = ring(10, { type: 'dine-in', tableId: 'T1' })
    st().loadOrder(id)
    st().setDraft({ tableId: 'T6' })
    st().commitDraft()
    expect(table('T1')).toMatchObject({ status: 'dirty', orderId: null })
    expect(table('T6').orderId).toBe(id)
    st().setDraft({ type: 'takeout' })
    st().commitDraft()
    expect(table('T6').orderId).toBeNull()
    expect(order(id).tableId).toBeNull()
  })

  it('never brings a voided cheque back to life', () => {
    const id = ring(10, { type: 'dine-in', tableId: 'T1' })
    st().loadOrder(id)
    expect(st().setOrderStatus(id, 'void')).toBe(true)
    expect(st().draft.orderId).toBeNull()
    expect(table('T1').orderId).toBeNull()
    // even if a stale screen still holds the old cheque
    st().setDraft({ orderId: id, type: 'takeout' })
    st().addLine(line(10))
    const fresh = st().commitDraft()
    expect(fresh).not.toBe(id)
    expect(order(id).status).toBe('void')
    expect(st().addPayment(id, { method: 'Visa', amount: 11.3 }, 0)).toBe(false)
    expect(order(id).status).toBe('void')
  })

  it('only allows open → void and paid → refunded', () => {
    const id = ring()
    expect(st().setOrderStatus(id, 'refunded')).toBe(false)
    st().addPayment(id, { method: 'Visa', amount: 11.3 }, 0)
    expect(st().setOrderStatus(id, 'void')).toBe(false)
    expect(st().setOrderStatus(id, 'refunded')).toBe(true)
  })
})

describe('payments', () => {
  it('keeps the kitchen ticket when a takeout order is paid before it is cooked', () => {
    const id = ring()
    expect(st().addPayment(id, { method: 'Interac Debit', amount: 11.3 }, 0)).toBe(true)
    expect(order(id)).toMatchObject({ status: 'paid', kitchen: 'new' })
  })

  it('frees the table and clears food on the pass when a table pays', () => {
    const id = ring(10, { type: 'dine-in', tableId: 'T1' })
    st().setKitchen(id, 'ready')
    st().addPayment(id, { method: 'Visa', amount: 11.3 }, 0)
    expect(order(id).kitchen).toBe('served')
    expect(table('T1')).toMatchObject({ status: 'dirty', orderId: null })
  })

  it('saves each part of a split cheque as it is taken', () => {
    const id = ring(100) // $113.00
    expect(st().addPayment(id, { method: 'Visa', amount: 40 }, 15)).toBe(false)
    expect(order(id)).toMatchObject({ status: 'open', tip: 15 })
    expect(order(id).payments).toHaveLength(1)
    expect(balanceDue(order(id), 'ON')).toBe(88)
    // the tip was fixed by the first payment — a later value is ignored
    expect(st().addPayment(id, { method: 'Mastercard', amount: 88 }, 0)).toBe(true)
    expect(order(id)).toMatchObject({ status: 'paid', tip: 15 })
  })

  it('reconciles the cash drawer to the cent with 5¢ rounding', () => {
    useStore.setState({ orders: [] })
    for (let i = 0; i < 3; i++) {
      const id = ring(8.87) // $10.02 with HST
      expect(orderTotals(order(id), 'ON').total).toBe(10.02)
      expect(st().addPayment(id, { method: 'Cash', amount: 10, rounding: -0.02 }, 0)).toBe(true)
    }
    const day = todaySales(st().orders, st().menu, 'ON')
    expect(day.byPayment.Cash).toBe(30)
    expect(day.rounding).toBe(-0.06)
    expect(Math.round((day.net + day.tax + day.tips + day.rounding) * 100) / 100).toBe(30)
  })

  it('keeps the tax a cheque was paid under when the province setting changes', () => {
    const id = ring(100)
    st().addPayment(id, { method: 'Visa', amount: 113 }, 0)
    st().updateSettings({ province: 'AB' })
    expect(orderTotals(order(id), st().settings.province).total).toBe(113)
    expect(orderTotals(order(ring(100)), st().settings.province).total).toBe(105)
  })

  it('rejects a negative or invalid amount', () => {
    const id = ring()
    expect(st().addPayment(id, { method: 'Visa', amount: -5 }, 0)).toBe(false)
    expect(st().addPayment(id, { method: 'Visa', amount: NaN }, 0)).toBe(false)
    expect(order(id).payments).toHaveLength(0)
  })
})

describe('roles', () => {
  it('stops a server voiding, refunding or comping', () => {
    const id = ring()
    signIn('Server')
    expect(st().setOrderStatus(id, 'void')).toBe(false)
    st().setDiscount({ type: 'pct', value: 100, reason: 'Comp' })
    expect(st().draft.discount).toBeNull()
    st().setDiscount({ type: 'pct', value: 10, reason: 'Loyalty reward' })
    expect(st().draft.discount?.value).toBe(10)
  })
})

describe('tables and reservations', () => {
  it('will not seat a reservation on a table that is in use', () => {
    const id = ring(10, { type: 'dine-in', tableId: 'T1' })
    useStore.setState({ reservations: [{ id: 'r', name: 'Roy', phone: '', party: 2, time: Date.now(), tableId: 'T1', status: 'confirmed', note: '', channel: 'Phone' }] })
    expect(st().seatReservation('r')).toBe('busy')
    expect(table('T1').orderId).toBe(id)
    st().addPayment(id, { method: 'Visa', amount: 11.3 }, 0)
    st().setTableStatus('T1', 'available')
    expect(st().seatReservation('r')).toBe('ok')
    expect(table('T1').status).toBe('occupied')
  })

  it('never changes the status of a table holding an open cheque', () => {
    const id = ring(10, { type: 'dine-in', tableId: 'T1' })
    st().setTableStatus('T1', 'available')
    expect(table('T1')).toMatchObject({ status: 'occupied', orderId: id })
  })
})

describe('payroll lock', () => {
  it('refuses timesheet edits once the period has been approved', () => {
    const period = getPayPeriods(2)[1]
    useStore.setState({ attendance: [{ id: 'a1', employeeId: 'Server', date: period.key, schedStart: 540, schedEnd: 1020, clockIn: 540, clockOut: 1020, status: 'present', approved: false, note: '' }] })
    expect(st().updateAttendance('a1', { clockOut: 990 })).toBe(true)
    signIn('Server')
    expect(st().updateAttendance('a1', { clockOut: 900 })).toBe(false)
    signIn('Owner')
    st().setPayrollRun(period.key, 'approved', [])
    expect(st().updateAttendance('a1', { clockOut: 930 })).toBe(false)
    expect(st().attendance[0].clockOut).toBe(990)
    expect(st().payrollRuns[period.key].status).toBe('approved')
  })
})
