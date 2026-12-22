/**
 * "הורדת אלבום הזיכרונות (PDF)": a real PDF file, built in the browser.
 * Hebrew is drawn on a canvas (the browser shapes RTL text correctly) and each A4 page goes into the PDF as an image,
 * so the file opens the same on iPhone Safari, Android and desktop without embedded fonts.
 */

export type AlbumBlock =
  | { kind: 'heading'; text: string; sub?: string }
  | { kind: 'pair'; date: string; before?: string; after?: string }
  | { kind: 'photo'; date: string; url: string; note?: string }
  | { kind: 'text'; date: string; text: string }

const W = 1240 // A4 at 150 dpi
const H = 1754
const M = 90
const INK = '#3B3834'
const BROWN = '#7A5F44'
const MUTED = '#68635B'
const FONT = 'Heebo, Arial, "Segoe UI", sans-serif'

async function loadImage(url: string): Promise<HTMLImageElement | null> {
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return null
    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('image'))
      img.src = objectUrl
    })
    return img
  } catch {
    return null
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (ctx.measureText(next).width > width && line) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
  }
  return lines
}

/** Draws the image to cover a box (crop, no distortion). */
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const r = Math.max(w / img.width, h / img.height)
  const sw = w / r
  const sh = h / r
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}

export async function buildStoryAlbum(title: string, blocks: AlbumBlock[]): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  try {
    await document.fonts?.ready
  } catch {
    /* fonts are optional */
  }
  const images = new Map<string, HTMLImageElement | null>()
  const urls = blocks.flatMap((b) => (b.kind === 'pair' ? [b.before, b.after] : b.kind === 'photo' ? [b.url] : [])).filter((u): u is string => Boolean(u))
  await Promise.all(urls.map(async (u) => images.set(u, await loadImage(u))))

  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const pages: HTMLCanvasElement[] = []
  let canvas!: HTMLCanvasElement
  let ctx!: CanvasRenderingContext2D
  let y = 0
  const newPage = () => {
    canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#F8F6F2'
    ctx.fillRect(0, 0, W, H)
    ctx.direction = 'rtl'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    pages.push(canvas)
    y = M
    // Running header on every page.
    ctx.fillStyle = BROWN
    ctx.font = `400 34px Georgia, serif`
    ctx.textAlign = 'center'
    ctx.direction = 'ltr'
    ctx.fillText('My Room Story', W / 2, y)
    ctx.direction = 'rtl'
    ctx.font = `500 30px ${FONT}`
    ctx.fillStyle = INK
    ctx.fillText(title, W / 2, y + 48)
    ctx.textAlign = 'right'
    ctx.strokeStyle = '#DAD4CB'
    ctx.beginPath()
    ctx.moveTo(M, y + 100)
    ctx.lineTo(W - M, y + 100)
    ctx.stroke()
    y += 130
  }
  const need = (h: number) => {
    if (y + h > H - M) newPage()
  }
  const dateLine = (iso: string) => {
    if (!iso) return
    ctx.fillStyle = MUTED
    ctx.font = `400 24px ${FONT}`
    ctx.fillText(new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' }), W - M, y)
    y += 38
  }
  newPage()
  if (blocks.length === 0) {
    ctx.fillStyle = MUTED
    ctx.font = `400 28px ${FONT}`
    ctx.textAlign = 'center'
    ctx.fillText('עדיין לא נשמרו זיכרונות בחדר הזה.', W / 2, y + 40)
    ctx.textAlign = 'right'
  }
  const innerW = W - 2 * M
  for (const block of blocks) {
    if (block.kind === 'heading') {
      need(110)
      ctx.fillStyle = BROWN
      ctx.font = `500 32px ${FONT}`
      ctx.fillText(block.text, W - M, y)
      y += 46
      if (block.sub) {
        ctx.fillStyle = MUTED
        ctx.font = `400 24px ${FONT}`
        ctx.fillText(block.sub, W - M, y)
        y += 40
      }
      y += 10
    } else if (block.kind === 'pair') {
      const gap = 24
      const tileW = (innerW - gap) / 2
      const tileH = tileW * 0.75
      need(tileH + 120)
      dateLine(block.date)
      ctx.fillStyle = BROWN
      ctx.font = `400 34px Georgia, serif`
      ctx.fillText('Room Reveal', W - M, y)
      y += 50
      // Before on the right, after on the left (as in the page).
      const sides: [string | undefined, string, number][] = [
        [block.before, 'לפני', W - M - tileW],
        [block.after, 'אחרי', M],
      ]
      for (const [url, label, x] of sides) {
        ctx.fillStyle = '#E9E4DE'
        ctx.fillRect(x, y, tileW, tileH)
        const img = url ? images.get(url) : null
        if (img) cover(ctx, img, x, y, tileW, tileH)
        ctx.fillStyle = INK
        ctx.font = `400 24px ${FONT}`
        ctx.textAlign = 'center'
        ctx.fillText(img ? label : `${label} (אין תמונה)`, x + tileW / 2, y + tileH + 10)
        ctx.textAlign = 'right'
      }
      y += tileH + 60
    } else if (block.kind === 'photo') {
      const img = images.get(block.url)
      const boxW = innerW
      const boxH = img ? Math.min(boxW * (img.height / img.width), 900) : 0
      need(boxH + 110)
      dateLine(block.date)
      if (img) {
        const w = Math.min(boxW, boxH * (img.width / img.height))
        ctx.drawImage(img, (W - w) / 2, y, w, boxH)
        y += boxH + 16
      }
      if (block.note) {
        ctx.fillStyle = INK
        ctx.font = `400 26px ${FONT}`
        for (const line of wrap(ctx, block.note, innerW)) {
          need(40)
          ctx.fillText(line, W - M, y)
          y += 38
        }
      }
      y += 24
    } else {
      ctx.font = `italic 400 27px ${FONT}`
      const lines = wrap(ctx, block.text, innerW)
      need(lines.length * 40 + 60)
      dateLine(block.date)
      ctx.fillStyle = INK
      ctx.font = `italic 400 27px ${FONT}`
      for (const line of lines) {
        need(40)
        ctx.fillText(line, W - M, y)
        y += 40
      }
      y += 24
    }
  }
  pages.forEach((page, index) => {
    if (index > 0) pdf.addPage()
    pdf.addImage(page.toDataURL('image/jpeg', 0.88), 'JPEG', 0, 0, 595.28, 841.89)
  })
  return pdf.output('blob')
}
