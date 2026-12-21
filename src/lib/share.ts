/** Address guests open to book a table. Follows wherever this app is served from. */
export const bookingLink = (code: string) => `${location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/book/${code}`

const base = () => `${location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}`
/** Address a table's printed QR code opens. */
export const tableLink = (qr: string) => `${base()}/t/${qr}`
/** Address of the public menu: anyone can look, and order takeout when the restaurant allows it. */
export const menuLink = (code: string) => `${base()}/m/${code}`
/** True when this app is opened on an address only this computer or network can reach. */
export const isLocalAddress = () => /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname)

/** Copy to the clipboard. Resolves false where the browser does not allow it (plain http on a network address). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
