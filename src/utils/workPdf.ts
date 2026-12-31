/**
 * Professional work PDF: A4, RTL, drawn on canvas with Heebo so Hebrew is shaped correctly,
 * then each page is placed in the PDF. The downloaded file is a local application/pdf blob.
 */
import { IMAGE_DISCLAIMER, METER_NOTE, QUOTE_LETTER, WORK_DISCLAIMER, type WorkPlan, type WorkRow } from './workPlan'

const W = 1240
const H = 1754
const M = 72
const INK = '#3E342C'
const BROWN = '#6E5340'
const MUTED = '#6F675F'
const LINE = '#E4D9CC'
const CREAM = '#FBF8F3'
const PANEL = '#F6F0E7'
const HEAD = '#EFE6DA'
const FONT = 'Heebo, Arial, "Segoe UI", sans-serif'

async function loadImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null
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
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word
      if (ctx.measureText(next).width > width && line) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
  }
  return lines.length ? lines : ['']
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const r = Math.max(w / img.width, h / img.height)
  const sw = w / r
  const sh = h / r
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}

/** The designed-to-grow mark is stored on black; the PDF page is cream. */
function knockOutBlack(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (pixels.data[i] < 28 && pixels.data[i + 1] < 28 && pixels.data[i + 2] < 28) pixels.data[i + 3] = 0
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

function rightText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.direction = 'rtl'
  ctx.textAlign = 'right'
  ctx.fillText(text, x, y)
}

type Page = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }

export async function buildWorkPdf(plan: WorkPlan): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  try {
    await document.fonts?.load('400 24px Heebo')
    await document.fonts?.load('500 24px Heebo')
    await document.fonts?.load('600 24px Heebo')
    await document.fonts?.ready
  } catch {
    /* Heebo is loaded by the site stylesheet; drawing still proceeds. */
  }

  const [logoImg, hero] = await Promise.all([loadImage('/assets/logo-designed-to-grow.png'), loadImage(plan.hero)])
  const logo = logoImg ? knockOutBlack(logoImg) : null
  const pages: Page[] = []
  let page!: Page
  let y = 0

  const footer = () => {
    const { ctx } = page
    ctx.strokeStyle = LINE
    ctx.beginPath()
    ctx.moveTo(M, H - 58)
    ctx.lineTo(W - M, H - 58)
    ctx.stroke()
    ctx.fillStyle = MUTED
    ctx.font = `400 18px ${FONT}`
    ctx.direction = 'ltr'
    ctx.textAlign = 'left'
    ctx.fillText('petite-dreams.com', M, H - 42)
    ctx.direction = 'rtl'
    ctx.textAlign = 'right'
    ctx.fillText(`Petite Dreams · ${pages.length}`, W - M, H - 42)
  }

  const newPage = (continued: boolean) => {
    if (pages.length) footer()
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = CREAM
    ctx.fillRect(0, 0, W, H)
    ctx.direction = 'rtl'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    page = { canvas, ctx }
    pages.push(page)
    y = 48
    if (logo) {
      const lw = 210
      const lh = (logo.height / logo.width) * lw
      ctx.drawImage(logo, M, 42, lw, lh)
    }
    ctx.fillStyle = BROWN
    ctx.font = `500 18px ${FONT}`
    rightText(ctx, 'הנחיות יישום לבעל המקצוע', W - M, 52)
    ctx.fillStyle = MUTED
    ctx.font = `400 18px ${FONT}`
    rightText(ctx, plan.producedAt.toLocaleDateString('he-IL'), W - M, 78)
    y = 128
    ctx.strokeStyle = LINE
    ctx.beginPath()
    ctx.moveTo(M, y)
    ctx.lineTo(W - M, y)
    ctx.stroke()
    y += 22
    if (continued) {
      ctx.fillStyle = BROWN
      ctx.font = `500 26px ${FONT}`
      ctx.direction = 'ltr'
      ctx.textAlign = 'left'
      ctx.fillText(plan.collectionEn || plan.collectionHe, M, y)
      ctx.fillStyle = INK
      ctx.font = `600 28px ${FONT}`
      rightText(ctx, 'המשך רשימת העבודות', W - M, y)
      y += 48
    }
  }

  const need = (h: number) => {
    if (y + h > H - 78) newPage(true)
  }

  newPage(false)
  const { ctx } = page
  ctx.fillStyle = BROWN
  ctx.font = `500 34px Georgia, "Times New Roman", serif`
  ctx.direction = 'ltr'
  ctx.textAlign = 'left'
  ctx.fillText(plan.collectionEn || '', M, y)
  ctx.fillStyle = INK
  ctx.font = `600 40px ${FONT}`
  rightText(ctx, 'בקשה להצעת מחיר', W - M, y - 4)
  y += 48
  ctx.fillStyle = MUTED
  ctx.font = `400 22px ${FONT}`
  rightText(ctx, [plan.roomTitle, plan.collectionHe].filter(Boolean).join(' | '), W - M, y)
  y += 30
  if (plan.versionLabel) {
    ctx.fillStyle = MUTED
    ctx.font = `400 18px ${FONT}`
    rightText(ctx, plan.versionLabel, W - M, y)
    y += 28
  }
  ctx.fillStyle = BROWN
  ctx.font = `500 20px ${FONT}`
  rightText(ctx, 'הנחיות ליישום חבילת העיצוב', W - M, y)
  y += 36
  ctx.fillStyle = INK
  ctx.font = `400 22px ${FONT}`
  for (const line of wrap(ctx, QUOTE_LETTER, W - 2 * M)) {
    rightText(ctx, line, W - M, y)
    y += 32
  }
  y += 18

  const panelW = 360
  const gap = 22
  const imageW = W - 2 * M - panelW - gap
  const blockH = 430
  const panelX = M
  const imageX = M + panelW + gap
  ctx.fillStyle = PANEL
  ctx.fillRect(panelX, y, panelW, blockH)
  ctx.fillStyle = MUTED
  ctx.font = `400 18px ${FONT}`
  rightText(ctx, 'טיפול בקירות', panelX + panelW - 22, y + 18)
  ctx.fillStyle = INK
  ctx.font = `600 26px ${FONT}`
  rightText(ctx, 'גוון הקיר המרכזי', panelX + panelW - 22, y + 46)
  const swatch = plan.shadeHex && /^#[0-9a-f]{6}$/i.test(plan.shadeHex) ? plan.shadeHex : '#E7DDD2'
  ctx.fillStyle = swatch
  ctx.fillRect(panelX + 22, y + 92, panelW - 44, 118)
  ctx.fillStyle = INK
  ctx.font = `600 26px ${FONT}`
  rightText(ctx, plan.shadeName || 'גוון הקיר טרם הוזן', panelX + panelW - 22, y + 226)
  ctx.fillStyle = MUTED
  ctx.font = `400 20px ${FONT}`
  rightText(ctx, plan.shadeCode ? `קוד נירלט: ${plan.shadeCode}` : 'קוד נירלט: טרם הוזן', panelX + panelW - 22, y + 262)
  rightText(ctx, 'גוון להזמנה. יש לאמת את קוד הצבע והמראה', panelX + panelW - 22, y + 294)
  rightText(ctx, 'בשטח לפני ביצוע.', panelX + panelW - 22, y + 320)
  ctx.font = `500 18px ${FONT}`
  rightText(ctx, 'פלטת הקולקציה', panelX + panelW - 22, y + 352)
  const dots = plan.palette.filter((color) => /^#[0-9a-f]{6}$/i.test(color.hex)).slice(0, 6)
  dots.forEach((color, index) => {
    ctx.beginPath()
    ctx.fillStyle = color.hex
    ctx.arc(panelX + panelW - 36 - index * 42, y + 400, 14, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#E1D5C8'
    ctx.stroke()
  })

  ctx.fillStyle = '#E7E1D8'
  ctx.fillRect(imageX, y, imageW, blockH)
  if (hero) cover(ctx, hero, imageX, y, imageW, blockH)
  y += blockH + 12
  ctx.fillStyle = MUTED
  ctx.font = `400 18px ${FONT}`
  for (const line of wrap(ctx, IMAGE_DISCLAIMER, W - 2 * M)) {
    rightText(ctx, line, W - M, y)
    y += 26
  }
  y += 18
  ctx.fillStyle = INK
  ctx.font = `600 30px ${FONT}`
  rightText(ctx, 'העבודות המבוקשות', W - M, y)
  y += 40
  ctx.fillStyle = MUTED
  ctx.font = `400 18px ${FONT}`
  rightText(ctx, 'המפרט מבוסס על הפריטים והטיפולים בחבילה שנרכשה. שינויים בכמויות או בפריטים יתואמו ישירות עם בעל המקצוע.', W - M, y)
  y += 34

  const cols = [
    { title: 'סוג העבודה', w: 170 },
    { title: 'פירוט העבודה', w: 470 },
    { title: 'כמות בחבילה', w: 230 },
    { title: 'בסיס לתמחור', w: 226 },
  ]
  const tableW = cols.reduce((sum, col) => sum + col.w, 0)
  const tableRight = W - M

  const drawHeader = () => {
    page.ctx.fillStyle = HEAD
    page.ctx.fillRect(tableRight - tableW, y, tableW, 46)
    page.ctx.fillStyle = BROWN
    page.ctx.font = `600 18px ${FONT}`
    let x = tableRight
    for (const col of cols) {
      rightText(page.ctx, col.title, x - 12, y + 12)
      x -= col.w
    }
    y += 46
  }

  const rowHeight = (row: WorkRow) => {
    page.ctx.font = `400 18px ${FONT}`
    const detail = wrap(page.ctx, row.detail, cols[1].w - 24)
    const qty = wrap(page.ctx, row.quantity, cols[2].w - 24)
    return Math.max(64, 20 + Math.max(detail.length, qty.length, 1) * 26)
  }

  drawHeader()
  if (!plan.rows.length) {
    page.ctx.fillStyle = MUTED
    page.ctx.font = `400 20px ${FONT}`
    rightText(page.ctx, 'לא נמצאו עבודות יישום ברשימת החבילה השמורה.', W - M, y + 16)
    y += 56
  }
  for (const row of plan.rows) {
    const h = rowHeight(row)
    if (y + h > H - 78) {
      newPage(true)
      drawHeader()
    }
    page.ctx.strokeStyle = LINE
    page.ctx.beginPath()
    page.ctx.moveTo(tableRight - tableW, y + h)
    page.ctx.lineTo(tableRight, y + h)
    page.ctx.stroke()
    const cells = [row.type, row.detail, row.quantity, row.basis]
    let x = tableRight
    cells.forEach((cell, index) => {
      page.ctx.fillStyle = index === 0 ? INK : MUTED
      page.ctx.font = `${index === 0 ? 600 : 400} 18px ${FONT}`
      const lines = wrap(page.ctx, cell, cols[index].w - 24)
      lines.forEach((line, lineIndex) => rightText(page.ctx, line, x - 12, y + 12 + lineIndex * 26))
      x -= cols[index].w
    })
    y += h
  }

  if (plan.meterPricing) {
    y += 18
    page.ctx.font = `400 18px ${FONT}`
    const lines = wrap(page.ctx, METER_NOTE, W - 2 * M - 36)
    const boxH = 28 + lines.length * 26
    need(boxH + 8)
    page.ctx.fillStyle = PANEL
    page.ctx.fillRect(M, y, W - 2 * M, boxH)
    page.ctx.fillStyle = INK
    page.ctx.font = `500 18px ${FONT}`
    lines.forEach((line, index) => rightText(page.ctx, line, W - M - 18, y + 14 + index * 26))
    y += boxH
  }

  y += 16
  page.ctx.font = `400 18px ${FONT}`
  const disc = wrap(page.ctx, WORK_DISCLAIMER, W - 2 * M - 36)
  const discH = 52 + disc.length * 26
  need(discH)
  page.ctx.strokeStyle = LINE
  page.ctx.strokeRect(M, y, W - 2 * M, discH)
  page.ctx.fillStyle = INK
  page.ctx.font = `600 18px ${FONT}`
  rightText(page.ctx, 'דיוק הצעה והתחייבות', W - M - 18, y + 12)
  page.ctx.fillStyle = MUTED
  page.ctx.font = `400 18px ${FONT}`
  disc.forEach((line, index) => rightText(page.ctx, line, W - M - 18, y + 42 + index * 26))

  footer()
  const total = pages.length
  pages.forEach((item, index) => {
    item.ctx.fillStyle = CREAM
    item.ctx.fillRect(W - M - 280, H - 50, 280, 28)
    item.ctx.fillStyle = MUTED
    item.ctx.font = `400 18px ${FONT}`
    item.ctx.direction = 'rtl'
    item.ctx.textAlign = 'right'
    item.ctx.fillText(`Petite Dreams · ${index + 1} / ${total}`, W - M, H - 42)
  })

  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  pages.forEach((item, index) => {
    if (index > 0) pdf.addPage()
    pdf.addImage(item.canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 595.28, 841.89)
  })
  const blob = pdf.output('blob')
  return blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' })
}
