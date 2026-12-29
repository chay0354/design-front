import type { Board, PaletteColour, Product } from './model.ts'

/** The collection palette has six colours, like every colour scale on the site. */
export const PALETTE_SIZE = 6
const hexOf = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** The main colour of a product photo: transparent and white background pixels are ignored. Null when nothing else is left. */
export function dominantColour(data: ArrayLike<number>): string | null {
  const buckets = new Map<string, [number, number, number, number]>()
  let used = 0
  for (let i = 0; i + 3 < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]]
    if (a < 128 || Math.min(r, g, b) > 238) continue
    used++
    const key = [r, g, b].map((v) => v >> 5).join()
    const cur = buckets.get(key) ?? [0, 0, 0, 0]
    buckets.set(key, [cur[0] + r, cur[1] + g, cur[2] + b, cur[3] + 1])
  }
  if (used < data.length / 4 / 50) return null
  const top = [...buckets.values()].sort((a, b) => b[3] - a[3])[0]
  return top ? hexOf(top[0] / top[3], top[1] / top[3], top[2] / top[3]) : null
}
export const colourDistance = (a: string, b: string) => {
  const [x, y] = [rgb(a), rgb(b)]
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}
/** Adds colours that are really different from what is already there, up to six. */
export function mergePalette(current: PaletteColour[], found: PaletteColour[]) {
  const out = [...current]
  for (const c of found) if (out.length < PALETTE_SIZE && !out.some((x) => colourDistance(x.hex, c.hex) < 28)) out.push(c)
  return out
}
/** The palette as shown: the main wall shade always leads, so it can never drift from the wall decision. */
export function boardPalette(b: Pick<Board, 'shades' | 'palette'>): PaletteColour[] {
  const shade = b.shades?.[0]
  const rest = (b.palette || []).filter((c) => !shade || c.hex.toUpperCase() !== shade.hex.toUpperCase())
  return (shade ? [{ hex: shade.hex, name: shade.name || shade.code || 'גוון הקיר', from: 'wall' }, ...rest] : rest).slice(0, PALETTE_SIZE)
}
/** Reads a photo's main colour in the browser. A shop that blocks reading gives null: nothing is guessed. */
export function samplePhoto(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onerror = () => resolve(null)
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 48
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(img, 0, 0, 48, 48)
        resolve(dominantColour(ctx.getImageData(0, 0, 48, 48).data))
      } catch {
        resolve(null)
      }
    }
    img.src = src
  })
}

/** Makes an alternative the main item in the same place; the previous main item stays as an alternative. */
export function swapMain(b: Board, mainId: string, altId: string): Partial<Board> {
  const wasOption = b.options.find((o) => o.id === altId)
  return {
    pieces: b.pieces.map((p) => (p.id === mainId ? { ...p, id: altId } : p)),
    options: wasOption ? b.options.map((o) => (o.id === altId ? { ...o, id: mainId, approved: false } : o)) : b.options,
    ...(b.plan ? { plan: b.plan.map((x) => (x.productId === mainId ? { ...x, productId: altId } : x.productId === altId ? { ...x, productId: mainId } : x)) } : {}),
  }
}

/** What the moodboard was approved on. When any of it changes the approval lapses; moving an item on the canvas does not count. */
export const moodboardKey = (b: Board) =>
  JSON.stringify([b.pieces.map((p) => p.id).sort(), boardPalette(b).map((c) => c.hex), (b.materials || []).map((m) => [m.name, m.image, m.productId]), b.wallLayout, b.cornice, b.name, b.style])
export const moodboardApproved = (b: Board) => !!b.moodboard && b.moodboard === moodboardKey(b)

/** Facts to show first for a kind of product; the rest stay under "more fields". */
export const FACTS_BY_CATEGORY: Record<string, string[]> = {
  מנורה: ['voltage', 'frequency', 'connector', 'colorTemp', 'israelFit', 'diameter', 'height', 'material'],
  שטיח: ['depth', 'diameter', 'material'],
  תמונות: ['height', 'pack', 'material'],
  'צבע קיר': ['code', 'coverage', 'source'],
  מיטה: ['height', 'depth', 'material'],
  מדף: ['height', 'depth', 'material'],
  וילון: ['height', 'material', 'transparency'],
  ריהוט: ['height', 'depth', 'material'],
  אביזרים: ['height', 'material', 'pack'],
}
/** The same field means a different thing for a different product. */
export const FACT_LABEL: Record<string, Record<string, string>> = {
  שטיח: { depth: 'אורך בס״מ' },
  וילון: { height: 'גובה הבד בס״מ' },
  תמונות: { pack: 'כמות תמונות בסט', height: 'גובה כולל מסגרת בס״מ' },
  מיטה: { depth: 'אורך חיצוני בס״מ' },
}

export interface SupplierRow { name: string; approved: number; waiting: number; noPrice: number; noLink: number; checked: string; sources: string[] }
/** Suppliers as the library really has them: counts, gaps and the oldest check. */
export function supplierRows(pool: Product[]): SupplierRow[] {
  const map = new Map<string, SupplierRow>()
  for (const p of pool) {
    if (p.status === 'rejected') continue
    const name = p.supplier.trim() || 'ספק לא רשום'
    const row = map.get(name) ?? { name, approved: 0, waiting: 0, noPrice: 0, noLink: 0, checked: '', sources: [] }
    if (p.status === 'approved') row.approved++
    else row.waiting++
    if (!p.price.trim()) row.noPrice++
    if (!/^https?:/i.test(p.url)) row.noLink++
    const at = p.facts?.checkedAt || ''
    if (at && (!row.checked || at < row.checked)) row.checked = at
    const source = p.facts?.source?.trim()
    if (source && !row.sources.includes(source)) row.sources.push(source)
    map.set(name, row)
  }
  return [...map.values()].sort((a, b) => b.approved + b.waiting - (a.approved + a.waiting))
}
