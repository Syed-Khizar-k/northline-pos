import qrcode from 'qrcode-generator'

/** A QR code as an SVG picture. Error correction "M" survives a scuffed or slightly stained print. */
export function qrSvg(text: string, cell = 6): string {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  return qr.createSvgTag({ cellSize: cell, margin: cell * 2, scalable: true })
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export interface QrCard {
  title: string
  sub: string
  link: string
}

/**
 * Open a print-ready sheet of QR cards (one per table) in a new window and start printing.
 * Returns false when the browser blocked the window.
 */
export function printQrCards(restaurant: string, cards: QrCard[]): boolean {
  const w = window.open('', '_blank')
  if (!w) return false
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(restaurant)} — table QR codes</title><style>
    *{box-sizing:border-box}
    body{margin:0;padding:10mm;font-family:Inter,system-ui,-apple-system,'Segoe UI',sans-serif;color:#111}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}
    .card{break-inside:avoid;border:1px solid #bbb;border-radius:4mm;padding:6mm 5mm 5mm;text-align:center}
    .card svg{width:100%;max-width:52mm;height:auto;display:block;margin:2mm auto}
    .r{font-size:10pt;color:#555;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .t{font-size:20pt;font-weight:700;line-height:1.15;margin-top:1mm}
    .s{font-size:10pt;font-weight:600;margin-top:1mm}
    .h{font-size:8pt;color:#666;margin-top:1.5mm}
    @page{margin:8mm}
    @media print{body{padding:0}}
  </style></head><body><div class="grid">${cards
    .map((c) => `<div class="card"><div class="r">${esc(restaurant)}</div><div class="t">${esc(c.title)}</div>${qrSvg(c.link)}<div class="s">${esc(c.sub)}</div><div class="h">Point your phone's camera at the code</div></div>`)
    .join('')}</div></body></html>`
  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 300)
  return true
}
