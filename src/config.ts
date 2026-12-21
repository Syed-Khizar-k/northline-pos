import type { Action, Role, RoleDef, Station } from './types'

export type { Action }

/** Product-level constants. Per-restaurant values that an owner can change live in `Settings` (store). */
export const APP_NAME = 'Northline POS'

export const ZONES = ['Dining Room', 'Patio', 'Bar'] as const
export const STATIONS: Station[] = ['Grill', 'Fry', 'Cold', 'Pastry', 'Bar']

/** Minutes a kitchen ticket may take before it is flagged late. */
export const KITCHEN_TARGET_MIN = 15
/** Minutes seated after which a table is flagged on the floor plan. */
export const TABLE_LINGER_MIN = 75
/** Shifts longer than this (minutes) include the unpaid meal break. */
export const BREAK_AFTER_MIN = 5 * 60
/** Longest believable shift (minutes). A punch pair further apart than this is treated as a mistake. */
export const MAX_SHIFT_MIN = 16 * 60
/** A second punch this soon after clocking in is a double tap, not a clock-out (minutes). */
export const DOUBLE_PUNCH_MIN = 2

/** Provinces where the legal drinking age is 18; it is 19 everywhere else in Canada. */
const AGE_18 = ['AB', 'MB', 'QC']
export const legalDrinkingAge = (province: string) => (AGE_18.includes(province) ? 18 : 19)

/**
 * What each role may do. Screens are filtered by role in the navigation; these cover the
 * sensitive actions inside a screen. The table comes from the server with the sign-in (the owner
 * edits it under Staff → Roles) and the server enforces it — the front end only hides controls.
 */
const PERMISSIONS = new Map<Role, ReadonlySet<Action>>()
export function setRolePermissions(roles: RoleDef[]) {
  PERMISSIONS.clear()
  for (const r of roles) PERMISSIONS.set(r.name, new Set(r.isOwner ? ACTIONS.map((a) => a.id) : r.permissions))
}
export const can = (role: Role | undefined | null, action: Action) => !!role && !!PERMISSIONS.get(role)?.has(action)

/** Every permission, with the wording shown in the role editor. */
export const ACTIONS: { id: Action; label: string }[] = [
  { id: 'void', label: 'Void open cheques' },
  { id: 'refund', label: 'Refund paid cheques' },
  { id: 'comp', label: 'Discounts above 25% and comps' },
  { id: 'markAttendance', label: 'Mark staff attendance' },
  { id: 'editAttendance', label: 'Correct and approve timesheets' },
  { id: 'viewAllPay', label: 'See pay rates and run payroll' },
  { id: 'editMenu', label: 'Edit the menu' },
  { id: 'closeDay', label: 'Close the day' },
  { id: 'manageSettings', label: 'Change restaurant settings' },
  { id: 'manageStaff', label: 'Approve staff and assign roles' },
  { id: 'resetPasswords', label: 'Reset staff passwords' },
  { id: 'openDrawer', label: 'Open the cash drawer without a sale' },
]

/** Discounts above this percentage need a manager. */
export const MANAGER_DISCOUNT_PCT = 25
