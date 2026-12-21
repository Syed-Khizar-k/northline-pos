import { describe, expect, it } from 'vitest'
import { networkLabel } from './platform'

describe('network label', () => {
  it('shows the saved Wi-Fi name when online', () => {
    expect(networkLabel(true, null, ' Northline-Staff ')).toBe('Northline-Staff')
    expect(networkLabel(true, 'wifi', 'Northline-Staff')).toBe('Northline-Staff')
  })
  it('never shows the Wi-Fi name when the device is offline, on mobile data or on a cable', () => {
    expect(networkLabel(false, 'wifi', 'Northline-Staff')).toBe('Offline')
    expect(networkLabel(true, 'cellular', 'Northline-Staff')).toBe('Mobile data')
    expect(networkLabel(true, 'ethernet', 'Northline-Staff')).toBe('Ethernet')
  })
  it('falls back to the connection type, then to Online, when no name is saved', () => {
    expect(networkLabel(true, 'wifi', '')).toBe('Wi-Fi')
    expect(networkLabel(true, null, undefined)).toBe('Online')
  })
})
