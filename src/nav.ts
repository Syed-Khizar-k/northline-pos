import { Armchair, BookOpenText, CalendarCheck, CashRegister, ChartLineUp, ChatCircleText, Clock, CookingPot, GearSix, IdentificationBadge, Money, Package, QrCode, Receipt, SquaresFour, UsersThree } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import type { Screen } from './types'

/**
 * Every screen and where it sits in the menu. Routes are built from this list.
 * Which of them a person sees is decided by their role (`screens` on the signed-in account).
 */
export const NAV: { group: string; items: { to: string; screen: Screen; label: string; icon: Icon }[] }[] = [
  {
    group: 'Service',
    items: [
      { to: '/', screen: 'dashboard', label: 'Dashboard', icon: SquaresFour },
      { to: '/pos', screen: 'pos', label: 'Point of Sale', icon: CashRegister },
      { to: '/tables', screen: 'tables', label: 'Floor Plan', icon: Armchair },
      { to: '/orders', screen: 'orders', label: 'Orders', icon: Receipt },
      { to: '/kitchen', screen: 'kitchen', label: 'Kitchen', icon: CookingPot },
      { to: '/reservations', screen: 'reservations', label: 'Reservations', icon: CalendarCheck },
    ],
  },
  {
    group: 'Management',
    items: [
      { to: '/menu', screen: 'menu', label: 'Menu', icon: BookOpenText },
      { to: '/qr', screen: 'qr', label: 'QR Codes', icon: QrCode },
      { to: '/inventory', screen: 'inventory', label: 'Inventory', icon: Package },
      { to: '/guests', screen: 'guests', label: 'Guests', icon: UsersThree },
    ],
  },
  {
    group: 'Team',
    items: [
      { to: '/staff', screen: 'staff', label: 'Staff', icon: IdentificationBadge },
      { to: '/attendance', screen: 'attendance', label: 'Attendance', icon: Clock },
      { to: '/payroll', screen: 'payroll', label: 'Payroll', icon: Money },
      { to: '/messages', screen: 'messages', label: 'Messages', icon: ChatCircleText },
    ],
  },
  {
    group: 'Insights',
    items: [
      { to: '/reports', screen: 'reports', label: 'Reports', icon: ChartLineUp },
      { to: '/settings', screen: 'settings', label: 'Settings', icon: GearSix },
    ],
  },
]

export const ALL_SCREENS = NAV.flatMap((g) => g.items)
/** Screens an owner switches on or off per role. Messages are open to everyone on the team. */
export const ROLE_SCREENS = ALL_SCREENS.filter((i) => i.screen !== 'messages')
/** The screens a person may open, in menu order. */
export const screensFor = (screens: readonly Screen[]) => ALL_SCREENS.filter((i) => screens.includes(i.screen))
