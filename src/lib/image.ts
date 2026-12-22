/**
 * A photo chosen from the device, shrunk in the browser before it is sent: phone pictures are
 * several megabytes, a menu needs about 60 KB. Returns a JPEG data URL, or null if the file is
 * not a picture the browser can read.
 */
export async function shrinkPhoto(file: File, maxSide = 900, maxBytes = 350_000): Promise<string | null> {
  if (!file.type.startsWith('image/')) return null
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('unreadable'))
      i.src = url
    })
    if (!img.naturalWidth || !img.naturalHeight) return null
    let side = maxSide
    for (let attempt = 0; attempt < 4; attempt++) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      // a white ground, so a transparent PNG does not turn black as a JPEG
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.84, 0.72, 0.6]) {
        const data = canvas.toDataURL('image/jpeg', quality)
        // base64 is 4 characters for every 3 bytes
        if (data.length * 0.75 <= maxBytes) return data
      }
      side = Math.round(side * 0.75)
    }
    return null
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}
