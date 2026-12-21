import { safeStorage } from './platform'

/**
 * Cash drawer. A drawer has no connection of its own: it plugs into the receipt printer, and
 * the printer opens it when it is sent the "kick" command. Each till has its own drawer, so
 * how to reach the printer is saved on the device, not on the restaurant.
 *
 * - `serial`: a USB or serial printer that shows up as a COM port (Web Serial — Chrome and Edge)
 * - `usb`: a USB printer driven directly (WebUSB — Chrome and Edge; on Windows the printer needs the WinUSB driver)
 * - `epson`: an Epson network printer with ePOS-Print switched on, reached at its IP address
 */
export interface DrawerConfig {
  kind: 'none' | 'serial' | 'usb' | 'epson'
  baud: number
  /** IP address or host name of the network printer */
  host: string
  /** open the drawer by itself whenever a cash payment is taken */
  auto: boolean
}

const KEY = 'nl-drawer'
const DEFAULT: DrawerConfig = { kind: 'none', baud: 9600, host: '', auto: true }

export function drawerConfig(): DrawerConfig {
  try {
    return { ...DEFAULT, ...(JSON.parse(safeStorage.get(KEY) ?? '{}') as Partial<DrawerConfig>) }
  } catch {
    return DEFAULT
  }
}
export const saveDrawerConfig = (c: DrawerConfig) => safeStorage.set(KEY, JSON.stringify(c))

/** ESC p 0 25 250 — pulse pin 2 of the drawer port. Understood by Epson, Star (ESC/POS mode), Bixolon, Citizen and most others. */
export const KICK = new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa])

// The parts of Web Serial and WebUSB used here (neither is in TypeScript's standard definitions).
interface SerialPortLike {
  open(o: { baudRate: number }): Promise<void>
  close(): Promise<void>
  writable: WritableStream<Uint8Array> | null
}
interface SerialLike {
  getPorts(): Promise<SerialPortLike[]>
  requestPort(): Promise<SerialPortLike>
}
interface UsbDeviceLike {
  opened: boolean
  configuration: { interfaces: { interfaceNumber: number; alternate: { interfaceClass: number; endpoints: { direction: 'in' | 'out'; endpointNumber: number }[] } }[] } | null
  open(): Promise<void>
  close(): Promise<void>
  selectConfiguration(n: number): Promise<void>
  claimInterface(n: number): Promise<void>
  releaseInterface(n: number): Promise<void>
  transferOut(endpoint: number, data: Uint8Array): Promise<unknown>
}
interface UsbLike {
  getDevices(): Promise<UsbDeviceLike[]>
  requestDevice(o: { filters: { classCode: number }[] }): Promise<UsbDeviceLike>
}
const serial = () => (navigator as unknown as { serial?: SerialLike }).serial
const usb = () => (navigator as unknown as { usb?: UsbLike }).usb

/** Which connections this browser can use at all. */
export const drawerSupport = () => ({ serial: !!serial(), usb: !!usb(), epson: true })

/**
 * Ask the person to pick the printer once. Must be called from a click: the browser shows its
 * own chooser and remembers the answer for this site.
 */
export async function pairDrawer(kind: DrawerConfig['kind']): Promise<void> {
  if (kind === 'serial') {
    if (!serial()) throw new Error('This browser cannot reach serial printers — use Chrome or Edge')
    await serial()!.requestPort()
  } else if (kind === 'usb') {
    if (!usb()) throw new Error('This browser cannot reach USB printers — use Chrome or Edge')
    await usb()!.requestDevice({ filters: [{ classCode: 7 }] })
  }
}

async function viaSerial(baud: number) {
  const port = (await serial()?.getPorts())?.[0]
  if (!port) throw new Error('No printer has been chosen on this device yet')
  await port.open({ baudRate: baud })
  try {
    const w = port.writable!.getWriter()
    await w.write(KICK)
    w.releaseLock()
  } finally {
    await port.close()
  }
}

async function viaUsb() {
  const dev = (await usb()?.getDevices())?.[0]
  if (!dev) throw new Error('No printer has been chosen on this device yet')
  await dev.open()
  try {
    if (!dev.configuration) await dev.selectConfiguration(1)
    const face = dev.configuration?.interfaces.find((i) => i.alternate.interfaceClass === 7) ?? dev.configuration?.interfaces[0]
    const out = face?.alternate.endpoints.find((e) => e.direction === 'out')
    if (!face || !out) throw new Error('This USB device does not look like a receipt printer')
    await dev.claimInterface(face.interfaceNumber)
    await dev.transferOut(out.endpointNumber, KICK)
    await dev.releaseInterface(face.interfaceNumber)
  } finally {
    await dev.close()
  }
}

/** The ePOS-Print message that fires the drawer pulse. */
export const EPOS_PULSE =
  '<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>' +
  '<epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print"><pulse drawer="drawer_1" time="pulse_100"/></epos-print>' +
  '</s:Body></s:Envelope>'

async function viaEpson(host: string) {
  const h = host.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  if (!h) throw new Error('Enter the address of the printer')
  // a page served over https may only call an https printer
  const res = await fetch(`${location.protocol === 'https:' ? 'https' : 'http'}://${h}/cgi-bin/epos/service.cgi?devid=local_printer&timeout=10000`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""' },
    body: EPOS_PULSE,
  }).catch(() => {
    throw new Error(`Cannot reach the printer at ${h}`)
  })
  if (!res.ok || /success="(false|0)"/.test(await res.text())) throw new Error('The printer refused the command')
}

/** Open the drawer. Rejects with a message to show when it could not be opened. */
export async function openDrawer(c: DrawerConfig = drawerConfig()): Promise<void> {
  if (c.kind === 'serial') return viaSerial(c.baud)
  if (c.kind === 'usb') return viaUsb()
  if (c.kind === 'epson') return viaEpson(c.host)
  throw new Error('No cash drawer is set up on this device')
}

const READER_KEY = 'nl-reader'
/** The card reader this till sends payments to (Stripe Terminal). */
export const readerId = () => safeStorage.get(READER_KEY) ?? ''
export const setReaderId = (id: string) => safeStorage.set(READER_KEY, id)
